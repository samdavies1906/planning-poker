import "server-only";
import { createHash } from "node:crypto";
import { DECKS, type DeckId } from "./decks";
import { DEFAULT_ROLES, MAX_ROLE_LABEL, MAX_ROLES, type Role } from "./roles";
import { ROOM_TTL_SECONDS, roomKey, store } from "./store";

const roleId = (label: string) => label.trim().toLowerCase();

export interface RoomMeta {
  deck: DeckId;
  story: string;
  round: number;
  revealed: boolean;
  createdAt: number;
  /** Secret player id of the host. Never sent to clients. */
  hostPid: string;
  /** Missing in rooms created before roles were configurable. */
  roles?: Role[];
}

const rolesOf = (meta: RoomMeta) => meta.roles ?? DEFAULT_ROLES;

/** A player's role, falling back to the first role if theirs was removed. */
function resolveRole(roles: Role[], role: string | undefined) {
  return roles.some((r) => r.id === role) ? (role as string) : roles[0].id;
}

interface Participant {
  /** Secret player id (from the player's localStorage). Never sent to clients. */
  pid: string;
  name: string;
  /** A Role id. */
  role: string;
  spectator: boolean;
  vote: string | null;
  voteRound: number;
  lastSeen: number;
  joinedAt: number;
}

/** What clients see. Votes are hidden until the round is revealed. */
export interface PublicRoom {
  id: string;
  deck: DeckId;
  cards: readonly string[];
  story: string;
  round: number;
  revealed: boolean;
  roles: Role[];
  /** Public id of the host. */
  hostId: string;
  /** Public id of the player making the request, if they are in the room. */
  me: string | null;
  /** True when the host has gone away and anyone may take over. */
  hostAway: boolean;
  /** True when the host has removed the requesting player from this room. */
  kicked: boolean;
  participants: {
    id: string;
    name: string;
    /** A Role id; always one of the room's current roles. */
    role: string;
    spectator: boolean;
    online: boolean;
    voted: boolean;
    vote: string | null;
  }[];
}

/**
 * Presence. Polling is what keeps a player "here": a poll records the time in
 * the room's `s:<pid>` field, but at most once per TOUCH_AFTER_MS so that most
 * polls cost a single Redis read. Keep ONLINE_WINDOW_MS comfortably above
 * TOUCH_AFTER_MS plus the slowest client poll interval (hidden tabs).
 *
 * Presence lives in its own field, not in the participant JSON, so a poll's
 * write can never overwrite a vote cast at the same moment.
 */
const TOUCH_AFTER_MS = 20_000;
/** A player who hasn't polled for this long is shown as away. */
const ONLINE_WINDOW_MS = 45_000;
/** A player who hasn't polled for this long is dropped from the room. */
const DROP_AFTER_MS = 10 * 60_000;

export const ROOM_ID_RE = /^[a-z0-9]{6,12}$/;
export const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Player ids act as credentials (whoever holds the host's id is the host), so
 * clients only ever see a one-way hash of them.
 */
export function publicId(pid: string) {
  return createHash("sha256").update(pid).digest("hex").slice(0, 16);
}

export function newRoomId() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function createRoom(deck: DeckId, hostPid: string): Promise<string> {
  const id = newRoomId();
  const meta: RoomMeta = {
    deck,
    story: "",
    round: 1,
    revealed: false,
    createdAt: Date.now(),
    hostPid,
  };
  await putMeta(id, meta);
  return id;
}

async function getMeta(id: string): Promise<RoomMeta | null> {
  const raw = await store.hget(roomKey(id), "meta");
  return raw ? (JSON.parse(raw) as RoomMeta) : null;
}

async function putMeta(id: string, meta: RoomMeta) {
  await store.hset(roomKey(id), "meta", JSON.stringify(meta));
  await store.expire(roomKey(id), ROOM_TTL_SECONDS);
}

async function getParticipant(id: string, pid: string): Promise<Participant | null> {
  const raw = await store.hget(roomKey(id), `p:${pid}`);
  return raw ? (JSON.parse(raw) as Participant) : null;
}

async function putParticipant(id: string, p: Participant) {
  await store.hset(roomKey(id), `p:${p.pid}`, JSON.stringify(p));
}

const seenField = (pid: string) => `s:${pid}`;

/** When a player was last seen: the newer of their last poll and last action. */
function lastSeen(p: Participant, seen: string | null | undefined) {
  return Math.max(p.lastSeen, Number(seen ?? 0));
}

const isOnline = (seenAt: number | null, now: number) =>
  seenAt !== null && now - seenAt < ONLINE_WINDOW_MS;

export async function getRoom(id: string, viewerPid?: string): Promise<PublicRoom | null> {
  const all = await store.hgetall(roomKey(id));
  if (!all?.meta) return null;
  const meta = JSON.parse(all.meta) as RoomMeta;
  const roles = rolesOf(meta);
  const now = Date.now();

  const raw = Object.entries(all)
    .filter(([field]) => field.startsWith("p:"))
    .map(([, value]) => {
      const p = JSON.parse(value) as Participant;
      return { ...p, seenAt: lastSeen(p, all[seenField(p.pid)]) };
    });
  const host = raw.find((p) => p.pid === meta.hostPid) ?? null;
  const viewer = raw.find((p) => p.pid === viewerPid) ?? null;

  // Polling doubles as the viewer's heartbeat, written only occasionally
  if (viewer && now - viewer.seenAt > TOUCH_AFTER_MS) {
    await store.hset(roomKey(id), seenField(viewer.pid), String(now));
    viewer.seenAt = now;
  }

  const participants = raw
    .filter((p) => now - p.seenAt < DROP_AFTER_MS)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => {
      const currentVote = p.voteRound === meta.round ? p.vote : null;
      return {
        id: publicId(p.pid),
        name: p.name,
        role: resolveRole(roles, p.role),
        spectator: p.spectator,
        online: isOnline(p.seenAt, now),
        voted: currentVote !== null,
        // Votes stay secret until reveal, except your own
        vote: meta.revealed || p.pid === viewerPid ? currentVote : null,
      };
    });


  return {
    id,
    deck: meta.deck,
    cards: DECKS[meta.deck].cards,
    story: meta.story,
    round: meta.round,
    revealed: meta.revealed,
    roles,
    hostId: publicId(meta.hostPid),
    me: viewer ? publicId(viewer.pid) : null,
    hostAway: !isOnline(host?.seenAt ?? null, now),
    kicked: viewerPid !== undefined && `k:${viewerPid}` in all,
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

export type Action =
  | { type: "join"; pid: string; name: string; role: string; spectator?: boolean }
  | { type: "heartbeat"; pid: string }
  | { type: "vote"; pid: string; value: string | null }
  | { type: "reveal"; pid: string }
  | { type: "reset"; pid: string }
  | { type: "claim-host"; pid: string }
  | { type: "kick"; pid: string; target: string }
  | { type: "add-role"; pid: string; label: string }
  | { type: "remove-role"; pid: string; role: string }
  | { type: "story"; pid: string; story: string }
  | { type: "leave"; pid: string };

function requireHost(meta: RoomMeta, pid: string) {
  if (meta.hostPid !== pid) throw new RoomError("Only the host can do that", 403);
}

export async function applyAction(id: string, action: Action): Promise<void> {
  const meta = await getMeta(id);
  if (!meta) throw new RoomError("Room not found", 404);
  const now = Date.now();

  switch (action.type) {
    case "join": {
      const name = action.name.trim().slice(0, 32);
      if (!name) throw new RoomError("Name is required");
      // Joining again after a kick is fine; clear the "you were removed" notice
      await store.hdel(roomKey(id), `k:${action.pid}`);
      const existing = await getParticipant(id, action.pid);
      await putParticipant(id, {
        pid: action.pid,
        name,
        role: resolveRole(rolesOf(meta), action.role),
        spectator: Boolean(action.spectator),
        vote: action.spectator ? null : (existing?.vote ?? null),
        voteRound: existing?.voteRound ?? 0,
        lastSeen: now,
        joinedAt: existing?.joinedAt ?? now,
      });
      await store.expire(roomKey(id), ROOM_TTL_SECONDS);
      return;
    }
    case "heartbeat": {
      // Kept for older clients; polling now does this
      const p = await getParticipant(id, action.pid);
      if (!p) throw new RoomError("Not in room", 409);
      await store.hset(roomKey(id), seenField(action.pid), String(now));
      return;
    }
    case "vote": {
      const p = await getParticipant(id, action.pid);
      if (!p) throw new RoomError("Not in room", 409);
      if (p.spectator) throw new RoomError("Spectators can't vote");
      if (meta.revealed) throw new RoomError("Votes are revealed; wait for the next round");
      if (action.value !== null && !(DECKS[meta.deck].cards as readonly string[]).includes(action.value)) {
        throw new RoomError("Invalid card");
      }
      await putParticipant(id, { ...p, vote: action.value, voteRound: meta.round, lastSeen: now });
      return;
    }
    case "reveal":
      requireHost(meta, action.pid);
      await putMeta(id, { ...meta, revealed: true });
      return;
    case "reset":
      requireHost(meta, action.pid);
      await putMeta(id, { ...meta, revealed: false, round: meta.round + 1 });
      return;
    case "claim-host": {
      // Only possible when the host has gone away, so nobody is left stuck
      const host = await getParticipant(id, meta.hostPid);
      const hostSeen = host ? lastSeen(host, await store.hget(roomKey(id), seenField(meta.hostPid))) : null;
      if (isOnline(hostSeen, now)) throw new RoomError("The host is still here", 409);
      const p = await getParticipant(id, action.pid);
      if (!p) throw new RoomError("Not in room", 409);
      await putMeta(id, { ...meta, hostPid: action.pid });
      return;
    }
    case "kick": {
      requireHost(meta, action.pid);
      // Clients only know public ids, so find the player behind it
      const all = (await store.hgetall(roomKey(id))) ?? {};
      const field = Object.keys(all).find(
        (f) => f.startsWith("p:") && publicId(f.slice(2)) === action.target,
      );
      if (!field) throw new RoomError("That player isn't in the room", 409);
      const targetPid = field.slice(2);
      if (targetPid === meta.hostPid) throw new RoomError("You can't remove yourself");
      await store.hdel(roomKey(id), field);
      await store.hdel(roomKey(id), seenField(targetPid));
      // Leave a notice so their browser shows "you were removed" instead of
      // silently rejoining. They can still rejoin by choice.
      await store.hset(roomKey(id), `k:${targetPid}`, String(Date.now()));
      return;
    }
    case "add-role": {
      requireHost(meta, action.pid);
      const roles = rolesOf(meta);
      const label = action.label.trim().replace(/\s+/g, " ").slice(0, MAX_ROLE_LABEL);
      if (!label) throw new RoomError("Role name is required");
      if (roles.length >= MAX_ROLES) throw new RoomError(`A room can have at most ${MAX_ROLES} roles`);
      const existing = roles.find((r) => r.id === roleId(label));
      if (existing) throw new RoomError(`There's already a ${existing.label} role`);
      await putMeta(id, { ...meta, roles: [...roles, { id: roleId(label), label }] });
      return;
    }
    case "remove-role": {
      requireHost(meta, action.pid);
      const roles = rolesOf(meta);
      if (!roles.some((r) => r.id === action.role)) throw new RoomError("No such role", 409);
      if (roles.length === 1) throw new RoomError("A room needs at least one role");
      // Players who had this role fall back to the first remaining one
      await putMeta(id, { ...meta, roles: roles.filter((r) => r.id !== action.role) });
      return;
    }
    case "story":
      await putMeta(id, { ...meta, story: action.story.slice(0, 200) });
      return;
    case "leave":
      await store.hdel(roomKey(id), `p:${action.pid}`);
      await store.hdel(roomKey(id), seenField(action.pid));
      return;
  }
}
