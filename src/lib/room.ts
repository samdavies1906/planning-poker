import "server-only";
import { createHash } from "node:crypto";
import { DECKS, type DeckId } from "./decks";
import {
  cleanText,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MAX_ROLE_LABEL,
  MAX_ROLES,
  MAX_STORY_LENGTH,
} from "./limits";
import { DEFAULT_ROLES, type Role, type RoleId, roleIdFor } from "./roles";
import { ROOM_LIFETIME_SECONDS, roomKey, store } from "./store";

/*
 * A room is one Redis hash. Its fields:
 *
 *   meta       JSON RoomMeta: deck, round, revealed, host and roles. Only the
 *              host changes it (apart from room creation).
 *   story      What's being estimated. Its own field, so a story edit can never
 *              overwrite a reveal or role change made at the same moment.
 *   p:<pid>    JSON Participant. Each player writes only their own field, so
 *              concurrent votes never clobber each other.
 *   s:<pid>    When the player last polled (see presence below).
 *   k:<pid>    "You were removed" notice left by a kick.
 *
 * Resetting a round bumps meta.round; votes cast in an older round are simply
 * ignored, so a reset doesn't need to touch every player.
 *
 * The hash expires ROOM_LIFETIME_SECONDS after the room was created. Activity
 * never extends that: writes only re-apply the original deadline (see
 * keepDeadline), and reads also treat an overdue room as gone.
 */
const FIELD = {
  meta: "meta",
  story: "story",
  player: (pid: string) => `p:${pid}`,
  seen: (pid: string) => `s:${pid}`,
  kicked: (pid: string) => `k:${pid}`,
};
const PLAYER_PREFIX = "p:";
const KICKED_PREFIX = "k:";

/**
 * Presence. Polling is what keeps a player "here": a poll records the time in
 * the player's `s:` field, but at most once per TOUCH_AFTER_MS so most polls
 * cost a single Redis read. ONLINE_WINDOW_MS must stay comfortably above
 * TOUCH_AFTER_MS plus the slowest client poll interval (hidden tabs).
 */
const TOUCH_AFTER_MS = 20_000;
/** A player who hasn't polled for this long is shown as away. */
const ONLINE_WINDOW_MS = 45_000;
/** A player who hasn't polled for this long is removed from the room. */
const DROP_AFTER_MS = 10 * 60_000;

export const ROOM_ID_RE = /^[a-z0-9]{6,12}$/;
export const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

interface RoomMeta {
  deck: DeckId;
  round: number;
  revealed: boolean;
  /** Secret player id of the host (the room's creator). Never sent to clients. */
  hostPid: string;
  /** When the room was created (ms). Missing in rooms made before rooms closed after 6 hours. */
  createdAt?: number;
  /** Unset until the host first edits roles; see rolesOf. */
  roles?: Role[];
  /** Rooms created before the story got its own field kept it here. */
  story?: string;
}

interface Participant {
  /** Secret player id (from the player's localStorage). Never sent to clients. */
  pid: string;
  name: string;
  role: RoleId;
  spectator: boolean;
  vote: string | null;
  voteRound: number;
  /** When the player last joined or voted; polls update the `s:` field instead. */
  lastSeen: number;
  joinedAt: number;
}

/** What clients see. Votes are hidden until the round is revealed. */
export interface PublicRoom {
  id: string;
  cards: readonly string[];
  story: string;
  round: number;
  revealed: boolean;
  roles: Role[];
  /** When the room closes (ms since the epoch). */
  closesAt: number;
  /** Public id of the host. */
  hostId: string;
  /** Public id of the player making the request, if they are in the room. */
  me: string | null;
  /** True when the host has removed the requesting player from this room. */
  kicked: boolean;
  participants: {
    id: string;
    name: string;
    /** Always one of the room's current roles. */
    role: RoleId;
    spectator: boolean;
    online: boolean;
    voted: boolean;
    vote: string | null;
  }[];
}

/**
 * Player ids act as credentials (whoever holds the host's id is the host), so
 * clients only ever see a one-way hash of them.
 */
function publicId(pid: string) {
  return createHash("sha256").update(pid).digest("hex").slice(0, 16);
}

function newRoomId() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

const rolesOf = (meta: RoomMeta) => meta.roles ?? DEFAULT_ROLES;

/** A player's role, falling back to the first role if theirs was removed. */
function resolveRole(roles: Role[], role: RoleId | undefined): RoleId {
  return roles.find((r) => r.id === role)?.id ?? roles[0].id;
}

type Hash = Record<string, string>;

const LIFETIME_MS = ROOM_LIFETIME_SECONDS * 1000;
const closesAt = (meta: RoomMeta) => (meta.createdAt ?? Date.now()) + LIFETIME_MS;

/**
 * Re-applies the room's original expiry. HSET doesn't touch a key's expiry, so
 * this only matters if the room expired between an action's read and write,
 * which would otherwise leave a stray key with no expiry at all.
 */
async function keepDeadline(key: string, meta: RoomMeta) {
  await store.expire(key, Math.max(1, Math.ceil((closesAt(meta) - Date.now()) / 1000)));
}

/** The room's meta, or null if the room doesn't exist or has closed. */
async function openMeta(key: string, all: Hash | null): Promise<RoomMeta | null> {
  if (!all?.meta) return null;
  const meta = JSON.parse(all.meta) as RoomMeta;
  if (meta.createdAt === undefined) {
    // A room from before rooms closed after 6 hours: start its clock now
    meta.createdAt = Date.now();
    await store.hset(key, FIELD.meta, JSON.stringify(meta));
    await keepDeadline(key, meta);
  }
  return Date.now() < closesAt(meta) ? meta : null;
}

/** Every player in the room's hash, with when they were last seen. */
function playersIn(all: Hash) {
  return Object.entries(all)
    .filter(([field]) => field.startsWith(PLAYER_PREFIX))
    .map(([, value]) => {
      const p = JSON.parse(value) as Participant;
      return { ...p, seenAt: Math.max(p.lastSeen, Number(all[FIELD.seen(p.pid)] ?? 0)) };
    });
}

/** Fields of players gone longer than DROP_AFTER_MS, and of old kick notices. */
function staleFields(all: Hash, players: ReturnType<typeof playersIn>, now: number) {
  const stale = players
    .filter((p) => now - p.seenAt >= DROP_AFTER_MS)
    .flatMap((p) => [FIELD.player(p.pid), FIELD.seen(p.pid)]);
  for (const [field, kickedAt] of Object.entries(all)) {
    if (field.startsWith(KICKED_PREFIX) && now - Number(kickedAt) >= DROP_AFTER_MS) stale.push(field);
  }
  return stale;
}

export async function createRoom(deck: DeckId, hostPid: string): Promise<string> {
  const meta: RoomMeta = { deck, round: 1, revealed: false, hostPid, createdAt: Date.now() };
  // HSETNX so that the (very unlikely) reuse of a live room's code can't
  // overwrite that room
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newRoomId();
    if (await store.hsetnx(roomKey(id), FIELD.meta, JSON.stringify(meta))) {
      await store.expire(roomKey(id), ROOM_LIFETIME_SECONDS);
      return id;
    }
  }
  throw new Error("Couldn't find a free room code");
}

export async function getRoom(id: string, viewerPid?: string): Promise<PublicRoom | null> {
  const key = roomKey(id);
  const all = await store.hgetall(key);
  const meta = await openMeta(key, all);
  if (!all || !meta) return null;
  const roles = rolesOf(meta);
  const now = Date.now();

  const players = playersIn(all);
  const viewer = players.find((p) => p.pid === viewerPid);

  // Polling doubles as the viewer's heartbeat, written only occasionally
  if (viewer && now - viewer.seenAt > TOUCH_AFTER_MS) {
    await store.hset(key, FIELD.seen(viewer.pid), String(now));
    viewer.seenAt = now;
  }
  // Clean up players who left long ago, so the hash can't grow without limit
  await store.hdel(key, ...staleFields(all, players, now));

  const participants = players
    .filter((p) => now - p.seenAt < DROP_AFTER_MS)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => {
      const currentVote = p.voteRound === meta.round ? p.vote : null;
      return {
        id: publicId(p.pid),
        name: p.name,
        role: resolveRole(roles, p.role),
        spectator: p.spectator,
        online: now - p.seenAt < ONLINE_WINDOW_MS,
        voted: currentVote !== null,
        // Votes stay secret until reveal, except your own
        vote: meta.revealed || p.pid === viewerPid ? currentVote : null,
      };
    });

  return {
    id,
    cards: DECKS[meta.deck].cards,
    story: all.story ?? meta.story ?? "",
    round: meta.round,
    revealed: meta.revealed,
    roles,
    closesAt: closesAt(meta),
    hostId: publicId(meta.hostPid),
    me: viewer ? publicId(viewer.pid) : null,
    kicked: viewerPid !== undefined && FIELD.kicked(viewerPid) in all,
    participants,
  };
}

export class RoomError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Every action is made by a player, identified by their secret id. */
export type Action = { pid: string } & (
  | { type: "join"; name: string; role: RoleId; spectator?: boolean }
  | { type: "vote"; value: string | null }
  | { type: "reveal" }
  | { type: "reset" }
  | { type: "kick"; target: string }
  | { type: "add-role"; label: string }
  | { type: "remove-role"; role: RoleId }
  | { type: "story"; story: string }
  | { type: "leave" }
);

export async function applyAction(id: string, action: Action): Promise<void> {
  const key = roomKey(id);
  // One read gives everything an action needs
  const all = await store.hgetall(key);
  const meta = await openMeta(key, all);
  if (!all || !meta) throw new RoomError("Room not found", 404);
  const mine = all[FIELD.player(action.pid)];
  const participant = mine ? (JSON.parse(mine) as Participant) : null;
  const now = Date.now();

  const requireHost = () => {
    if (meta.hostPid !== action.pid) throw new RoomError("Only the host can do that", 403);
  };
  const requireParticipant = () => {
    if (!participant) throw new RoomError("Not in room", 409);
    return participant;
  };
  const putMeta = async (changes: Partial<RoomMeta>) => {
    await store.hset(key, FIELD.meta, JSON.stringify({ ...meta, ...changes }));
    await keepDeadline(key, meta);
  };

  switch (action.type) {
    case "join": {
      const name = cleanText(action.name, MAX_NAME_LENGTH);
      if (!name) throw new RoomError("Name is required");
      if (!participant) {
        const present = playersIn(all).filter((p) => now - p.seenAt < DROP_AFTER_MS);
        if (present.length >= MAX_PLAYERS) {
          throw new RoomError(`This room is full (${MAX_PLAYERS} players)`, 429);
        }
      }
      const updated: Participant = {
        pid: action.pid,
        name,
        role: resolveRole(rolesOf(meta), action.role),
        spectator: Boolean(action.spectator),
        vote: action.spectator ? null : (participant?.vote ?? null),
        voteRound: participant?.voteRound ?? 0,
        lastSeen: now,
        joinedAt: participant?.joinedAt ?? now,
      };
      await store.hset(key, FIELD.player(action.pid), JSON.stringify(updated));
      // Joining again after a kick is fine; clear the "you were removed" notice
      if (FIELD.kicked(action.pid) in all) await store.hdel(key, FIELD.kicked(action.pid));
      await keepDeadline(key, meta);
      return;
    }
    case "vote": {
      const p = requireParticipant();
      if (p.spectator) throw new RoomError("Spectators can't vote");
      if (meta.revealed) throw new RoomError("Votes are revealed; wait for the next round");
      if (action.value !== null && !DECKS[meta.deck].cards.some((c) => c === action.value)) {
        throw new RoomError("Invalid card");
      }
      const updated: Participant = { ...p, vote: action.value, voteRound: meta.round, lastSeen: now };
      await store.hset(key, FIELD.player(p.pid), JSON.stringify(updated));
      return;
    }
    case "reveal":
      requireHost();
      return putMeta({ revealed: true });
    case "reset":
      requireHost();
      return putMeta({ revealed: false, round: meta.round + 1 });
    case "kick": {
      requireHost();
      // Clients only know public ids, so find the player behind this one
      const target = playersIn(all).find((p) => publicId(p.pid) === action.target);
      if (!target) throw new RoomError("That player isn't in the room", 409);
      if (target.pid === meta.hostPid) throw new RoomError("You can't remove yourself");
      await store.hdel(key, FIELD.player(target.pid), FIELD.seen(target.pid));
      // Leave a notice so their browser shows "you were removed" instead of
      // silently rejoining. They can still rejoin by choice.
      await store.hset(key, FIELD.kicked(target.pid), String(now));
      return;
    }
    case "add-role": {
      requireHost();
      const roles = rolesOf(meta);
      const label = cleanText(action.label, MAX_ROLE_LABEL);
      if (!label) throw new RoomError("Role name is required");
      if (roles.length >= MAX_ROLES) throw new RoomError(`A room can have at most ${MAX_ROLES} roles`);
      const existing = roles.find((r) => r.id === roleIdFor(label));
      if (existing) throw new RoomError(`There's already a ${existing.label} role`);
      return putMeta({ roles: [...roles, { id: roleIdFor(label), label }] });
    }
    case "remove-role": {
      requireHost();
      const roles = rolesOf(meta);
      if (!roles.some((r) => r.id === action.role)) throw new RoomError("No such role", 409);
      if (roles.length === 1) throw new RoomError("A room needs at least one role");
      // Players who had this role fall back to the first remaining one
      return putMeta({ roles: roles.filter((r) => r.id !== action.role) });
    }
    case "story":
      requireParticipant();
      await store.hset(key, FIELD.story, cleanText(action.story, MAX_STORY_LENGTH));
      await keepDeadline(key, meta);
      return;
    case "leave":
      await store.hdel(key, FIELD.player(action.pid), FIELD.seen(action.pid));
      return;
  }
}
