"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cardValue } from "@/lib/decks";
import { getPlayerId, getSavedName, getSavedRole, saveIdentity } from "@/lib/identity";
import type { PublicRoom } from "@/lib/room";
import { MAX_ROLE_LABEL, MAX_ROLES, type Role } from "@/lib/roles";

// Polling is the app's main cost (each poll is a function call and a Redis
// read), so it adapts: quick while the room is busy, slower when idle, and
// slow in background tabs. Polls also keep you marked as present, so the
// hidden interval must stay well under the server's 45 s "away" window.
const ACTIVE_POLL_MS = 2_000;
const IDLE_POLL_MS = 6_000;
const HIDDEN_POLL_MS = 15_000;
/** The room counts as idle after this long without any change. */
const IDLE_AFTER_MS = 60_000;

type Status = "loading" | "ready" | "not-found" | "kicked" | "error";
/** role is a Role id */
type Identity = { name: string; role: string; spectator: boolean };
type Participant = PublicRoom["participants"][number];

// Badge colours, assigned to roles by position
const ROLE_COLORS = [
  "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  "bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300",
  "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
  "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300",
];

function RoleBadge({ roles, role, large }: { roles: Role[]; role: string; large?: boolean }) {
  const index = roles.findIndex((r) => r.id === role);
  return (
    <span
      className={`rounded font-medium ${large ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-xs"} ${
        ROLE_COLORS[Math.max(index, 0) % ROLE_COLORS.length]
      }`}
    >
      {roles[index]?.label ?? role}
    </span>
  );
}

// localStorage never changes under us, so there is nothing to subscribe to
const noSubscribe = () => () => {};

export default function RoomView() {
  const { id } = useParams<{ id: string }>();
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [session, setSession] = useState(0);
  // Read identity from localStorage on the client only (null during prerender)
  const pid = useSyncExternalStore(noSubscribe, getPlayerId, () => null);
  const savedName = useSyncExternalStore(noSubscribe, getSavedName, () => "");
  const savedRole = useSyncExternalStore(noSubscribe, getSavedRole, () => "dev");
  const [chosen, setJoinedAs] = useState<Identity | null>(null);
  const joinedAs = chosen ?? (savedName ? { name: savedName, role: savedRole, spectator: false } : null);
  const [actionError, setActionError] = useState<string | null>(null);
  const joinedRef = useRef(joinedAs);
  /** When the room last changed, or we last did something in it. */
  const lastActivityRef = useRef(0);
  useEffect(() => {
    joinedRef.current = joinedAs;
  });

  const send = useCallback(
    async (body: Record<string, unknown>) => {
      if (!pid) return;
      lastActivityRef.current = Date.now();
      const res = await fetch(`/api/rooms/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pid, ...body }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setActionError(null);
        setRoom(data as PublicRoom);
      } else if (res.status === 404) {
        setStatus("not-found");
      } else {
        setActionError((data as { error?: string } | null)?.error ?? "Something went wrong");
      }
      return res;
    },
    [id, pid],
  );

  // Joining happens in event handlers, plus automatically from the poll loop
  // below whenever we know who we are but aren't in the room yet.
  const join = (identity: Identity) => {
    saveIdentity(identity.name, identity.role);
    setJoinedAs(identity);
    void send({ type: "join", ...identity });
  };

  // Poll room state
  useEffect(() => {
    if (!pid) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let lastSnapshot = "";
    let inFlight = false;

    function nextDelay() {
      if (document.hidden) return HIDDEN_POLL_MS;
      return Date.now() - lastActivityRef.current < IDLE_AFTER_MS ? ACTIVE_POLL_MS : IDLE_POLL_MS;
    }

    async function poll() {
      if (inFlight) return; // the running poll will schedule the next one
      inFlight = true;
      clearTimeout(timer);
      try {
        const res = await fetch(`/api/rooms/${id}?pid=${pid}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) {
          setStatus("not-found");
          return; // stop polling
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as PublicRoom;
        if (cancelled) return;
        if (data.kicked) {
          setStatus("kicked");
          return; // stop polling
        }
        const snapshot = JSON.stringify(data);
        if (snapshot !== lastSnapshot) {
          lastSnapshot = snapshot;
          lastActivityRef.current = Date.now();
          setRoom(data);
        }
        setStatus("ready");
        // Auto-join with a saved name, or re-join if we were dropped
        // (e.g. a laptop slept for a while)
        const me = joinedRef.current;
        if (me && data.me === null) {
          void send({ type: "join", ...me });
        }
      } catch {
        if (!cancelled) setStatus((s) => (s === "loading" ? "error" : s));
      }
      inFlight = false;
      if (!cancelled) timer = setTimeout(poll, nextDelay());
    }

    // Catch up straight away when the tab comes back into view
    const onVisible = () => {
      if (!document.hidden && !cancelled) void poll();
    };
    document.addEventListener("visibilitychange", onVisible);

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // `session` restarts polling after rejoining from the "removed" screen
  }, [id, pid, send, session]);

  if (status === "not-found") {
    return (
      <CenteredMessage title="Room not found">
        This room doesn&apos;t exist or has expired.{" "}
        <Link href="/" className="text-indigo-600 underline">
          Start a new one
        </Link>
        .
      </CenteredMessage>
    );
  }
  if (status === "kicked") {
    return (
      <CenteredMessage title="You were removed">
        The host removed you from this room.
        <span className="mt-4 flex justify-center gap-3">
          <button
            onClick={async () => {
              if (!joinedAs) return;
              setStatus("loading");
              // Rejoin first, so the restarted poll doesn't see the old removal notice
              await send({ type: "join", ...joinedAs });
              setSession((n) => n + 1);
            }}
            className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500"
          >
            Rejoin
          </button>
          <Link
            href="/"
            className="rounded-lg border border-zinc-300 px-4 py-2 font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Back to home
          </Link>
        </span>
      </CenteredMessage>
    );
  }
  if (status === "error") {
    return <CenteredMessage title="Can't reach the server">Check your connection and refresh.</CenteredMessage>;
  }
  if (!room || !pid) {
    return <p className="m-auto text-zinc-500">Loading room…</p>;
  }
  if (!joinedAs) {
    return (
      <JoinForm
        roles={room.roles}
        defaultRole={room.roles.some((r) => r.id === savedRole) ? savedRole : room.roles[0].id}
        onJoin={join}
      />
    );
  }

  const me = room.participants.find((p) => p.id === room.me);
  const isHost = room.me !== null && room.me === room.hostId;
  const host = room.participants.find((p) => p.id === room.hostId);
  const voters = room.participants.filter((p) => !p.spectator);
  const kick = (p: Participant) => {
    if (window.confirm(`Remove ${p.name} from the room? They can rejoin with the room link.`)) {
      void send({ type: "kick", target: p.id });
    }
  };
  const votedCount = voters.filter((p) => p.voted).length;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      <Header
        roomId={room.id}
        name={joinedAs.name}
        roles={room.roles}
        // The server's view wins: it falls back if our role was removed
        role={me?.role ?? joinedAs.role}
        spectator={joinedAs.spectator}
        isHost={isHost}
        onNameChange={(name) => join({ ...joinedAs, name })}
        onRoleChange={(role) => join({ ...joinedAs, role })}
        onToggleSpectator={() => join({ ...joinedAs, spectator: !joinedAs.spectator })}
        onLeave={() => void send({ type: "leave" })}
      />

      {isHost && (
        <RolesEditor
          roles={room.roles}
          onAdd={(label) => send({ type: "add-role", label })}
          onRemove={(role) => void send({ type: "remove-role", role })}
        />
      )}

      <StoryInput story={room.story} onSave={(story) => void send({ type: "story", story })} />

      <section className="my-8 flex flex-1 flex-col items-center justify-center gap-8">
        <div className="flex flex-wrap justify-center gap-6">
          {voters.length === 0 && <p className="text-zinc-500">Waiting for players…</p>}
          {voters.map((p) => (
            <PlayerCard
              key={p.id}
              player={p}
              revealed={room.revealed}
              isMe={p.id === room.me}
              isHost={p.id === room.hostId}
              roles={room.roles}
              onKick={isHost && p.id !== room.me ? () => kick(p) : undefined}
            />
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          {isHost ? (
            room.revealed ? (
              <button
                onClick={() => void send({ type: "reset" })}
                className="rounded-full bg-indigo-600 px-6 py-2.5 font-medium text-white shadow transition hover:bg-indigo-500"
              >
                Start new round
              </button>
            ) : (
              <button
                onClick={() => void send({ type: "reveal" })}
                disabled={votedCount === 0}
                className="rounded-full bg-indigo-600 px-6 py-2.5 font-medium text-white shadow transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Reveal cards
              </button>
            )
          ) : (
            <p className="rounded-full border border-zinc-200 px-5 py-2 text-sm text-zinc-500 dark:border-zinc-800">
              {room.revealed
                ? `Waiting for ${host?.name ?? "the host"} to start the next round`
                : `Waiting for ${host?.name ?? "the host"} to reveal`}
            </p>
          )}
          <p className="text-sm text-zinc-500">
            {room.revealed
              ? `Round ${room.round} results`
              : `${votedCount} of ${voters.length} voted`}
          </p>
          {!isHost && room.hostAway && (
            <p className="text-sm text-zinc-500">
              The host seems to be away.{" "}
              <button
                onClick={() => void send({ type: "claim-host" })}
                className="font-medium text-indigo-600 underline"
              >
                Become host
              </button>
            </p>
          )}
          {actionError && <p className="text-sm text-red-500">{actionError}</p>}
        </div>

        {room.revealed && <Results voters={voters} roles={room.roles} />}

        {room.participants.some((p) => p.spectator) && (
          <p className="text-sm text-zinc-500">
            Watching:{" "}
            {room.participants
              .filter((p) => p.spectator)
              .map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ", "}
                  {p.name}
                  {isHost && p.id !== room.me && (
                    <button
                      onClick={() => kick(p)}
                      aria-label={`Remove ${p.name}`}
                      title={`Remove ${p.name}`}
                      className="ml-1 text-zinc-400 hover:text-red-500"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
          </p>
        )}
      </section>

      {!joinedAs.spectator && (
        <Hand
          cards={room.cards}
          selected={me?.vote ?? null}
          disabled={room.revealed}
          onPick={(value) => void send({ type: "vote", value })}
        />
      )}
    </div>
  );
}

function CenteredMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="m-auto max-w-sm px-4 text-center">
      <h1 className="mb-2 text-xl font-semibold">{title}</h1>
      <p className="text-zinc-500">{children}</p>
    </div>
  );
}

function RolePicker({
  roles,
  value,
  onChange,
}: {
  roles: Role[];
  value: string;
  onChange: (role: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Your role"
      className="inline-flex flex-wrap rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-700"
    >
      {roles.map((role) => (
        <button
          key={role.id}
          type="button"
          role="radio"
          aria-checked={value === role.id}
          onClick={() => onChange(role.id)}
          className={`rounded-md px-3 py-1 text-sm font-medium transition ${
            value === role.id
              ? "bg-indigo-600 text-white"
              : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
        >
          {role.label}
        </button>
      ))}
    </div>
  );
}

function RolesEditor({
  roles,
  onAdd,
  onRemove,
}: {
  roles: Role[];
  onAdd: (label: string) => Promise<Response | undefined>;
  onRemove: (role: string) => void;
}) {
  const [label, setLabel] = useState("");
  const full = roles.length >= MAX_ROLES;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
      <span className="text-zinc-500">Roles:</span>
      {roles.map((role, i) => (
        <span
          key={role.id}
          className={`flex items-center gap-1 rounded py-0.5 pr-1 pl-2 font-medium ${ROLE_COLORS[i % ROLE_COLORS.length]}`}
        >
          {role.label}
          {roles.length > 1 && (
            <button
              onClick={() => {
                if (window.confirm(`Remove the ${role.label} role? Anyone with it moves to ${roles.find((r) => r.id !== role.id)?.label}.`)) {
                  onRemove(role.id);
                }
              }}
              aria-label={`Remove ${role.label} role`}
              title={`Remove ${role.label} role`}
              className="rounded px-1 opacity-60 hover:opacity-100"
            >
              ×
            </button>
          )}
        </span>
      ))}
      {!full && (
        <form
          className="flex items-center gap-1"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!label.trim()) return;
            const res = await onAdd(label.trim());
            if (res?.ok) setLabel("");
          }}
        >
          <input
            value={label}
            maxLength={MAX_ROLE_LABEL}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="New role, e.g. Design"
            aria-label="New role name"
            className="w-44 rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={!label.trim()}
            className="rounded-md border border-zinc-300 px-2 py-0.5 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Add
          </button>
        </form>
      )}
    </div>
  );
}

function JoinForm({
  roles,
  defaultRole,
  onJoin,
}: {
  roles: Role[];
  defaultRole: string;
  onJoin: (identity: Identity) => void;
}) {
  const [name, setName] = useState("");
  const [picked, setRole] = useState(defaultRole);
  // The host may remove the picked role while this form is open
  const role = roles.some((r) => r.id === picked) ? picked : roles[0].id;
  const [spectator, setSpectator] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onJoin({ name: name.trim(), role, spectator });
      }}
      className="m-auto w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h1 className="mb-4 text-xl font-semibold">Join room</h1>
      <label htmlFor="name" className="mb-1 block text-sm text-zinc-500">
        Your name
      </label>
      <input
        id="name"
        autoFocus
        maxLength={32}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="mb-4 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
      />
      <p className="mb-1 text-sm text-zinc-500">Your role</p>
      <div className="mb-4">
        <RolePicker roles={roles} value={role} onChange={setRole} />
      </div>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={spectator} onChange={(e) => setSpectator(e.target.checked)} />
        Join as spectator (watch without voting)
      </label>
      <button
        type="submit"
        disabled={!name.trim()}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
      >
        Join
      </button>
    </form>
  );
}

function Header(props: {
  roomId: string;
  name: string;
  roles: Role[];
  role: string;
  spectator: boolean;
  isHost: boolean;
  onNameChange: (name: string) => void;
  onRoleChange: (role: string) => void;
  onToggleSpectator: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState<string | null>(null);
  async function copy() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Link href="/" onClick={props.onLeave} className="font-bold tracking-tight">
          Planning Poker
        </Link>
        <span className="rounded-md bg-zinc-100 px-2 py-1 font-mono text-sm dark:bg-zinc-800">
          {props.roomId}
        </span>
        <button
          onClick={copy}
          className="rounded-md border border-zinc-300 px-2.5 py-1 text-sm transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {copied ? "Copied!" : "Copy invite link"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-500">
        {editingName === null ? (
          <span className="flex items-center gap-1.5">
            {props.isHost && "👑"}
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{props.name}</span>
            {props.isHost && " (host)"}
            {props.spectator && " (spectating)"}
            <button
              onClick={() => setEditingName(props.name)}
              aria-label="Change name"
              title="Change name"
              className="rounded px-1 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              ✎
            </button>
          </span>
        ) : (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const name = editingName.trim();
              if (name && name !== props.name) props.onNameChange(name);
              setEditingName(null);
            }}
          >
            <input
              autoFocus
              maxLength={32}
              value={editingName}
              aria-label="Your name"
              onChange={(e) => setEditingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingName(null);
              }}
              className="w-36 rounded-md border border-zinc-300 bg-white px-2 py-1 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <button type="submit" className="rounded-md bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-500">
              Save
            </button>
            <button type="button" onClick={() => setEditingName(null)} className="underline">
              Cancel
            </button>
          </form>
        )}
        <RolePicker roles={props.roles} value={props.role} onChange={props.onRoleChange} />
        <button onClick={props.onToggleSpectator} className="underline hover:text-zinc-800 dark:hover:text-zinc-200">
          {props.spectator ? "Join as voter" : "Switch to spectator"}
        </button>
      </div>
    </header>
  );
}

function StoryInput({ story, onSave }: { story: string; onSave: (story: string) => void }) {
  // null = not editing, so we show (and follow) the shared story
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      value={draft ?? story}
      placeholder="What are we estimating? (optional)"
      maxLength={200}
      onFocus={() => setDraft(story)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== story) onSave(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="mt-6 w-full rounded-lg border border-transparent bg-transparent px-3 py-2 text-center text-lg font-medium hover:border-zinc-200 focus:border-zinc-300 focus:outline-none dark:hover:border-zinc-800 dark:focus:border-zinc-700"
    />
  );
}

function PlayerCard({
  player,
  revealed,
  isMe,
  isHost,
  roles,
  onKick,
}: {
  player: Participant;
  revealed: boolean;
  isMe: boolean;
  isHost: boolean;
  roles: Role[];
  onKick?: () => void;
}) {
  const faceUp = revealed && player.vote !== null;
  return (
    <div className="group relative flex w-20 flex-col items-center gap-1.5">
      {onKick && (
        <button
          onClick={onKick}
          aria-label={`Remove ${player.name}`}
          title={`Remove ${player.name}`}
          className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-300 bg-white text-sm text-zinc-500 shadow-sm transition hover:border-red-400 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:border-zinc-700 dark:bg-zinc-900"
        >
          ×
        </button>
      )}
      <div
        className={[
          "flex h-28 w-20 items-center justify-center rounded-xl border-2 text-2xl font-bold transition-all duration-300",
          faceUp
            ? "border-indigo-500 bg-white text-indigo-600 dark:bg-zinc-900"
            : player.voted
              ? "border-indigo-600 bg-indigo-600 bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,rgba(255,255,255,.12)_6px,rgba(255,255,255,.12)_12px)]"
              : "border-dashed border-zinc-300 dark:border-zinc-700",
        ].join(" ")}
      >
        {faceUp ? player.vote : revealed ? <span className="text-sm font-normal text-zinc-400">—</span> : null}
      </div>
      <span
        className={`max-w-full truncate text-sm ${isMe ? "font-semibold" : ""} ${player.online ? "" : "text-zinc-400"}`}
        title={`${player.name}${isHost ? " (host)" : ""}${player.online ? "" : " (away)"}`}
      >
        {isHost && "👑 "}
        {player.name}
        {!player.online && " 💤"}
      </span>
      <RoleBadge roles={roles} role={player.role} />
    </div>
  );
}

function Hand({
  cards,
  selected,
  disabled,
  onPick,
}: {
  cards: readonly string[];
  selected: string | null;
  disabled: boolean;
  onPick: (value: string | null) => void;
}) {
  return (
    <section className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-[var(--background)]/90 px-4 pt-4 pb-6 backdrop-blur dark:border-zinc-800">
      <p className="mb-3 text-center text-sm text-zinc-500">
        {disabled ? "Start a new round to vote again" : "Pick your card"}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {cards.map((card) => {
          const isSelected = selected === card;
          return (
            <button
              key={card}
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onPick(isSelected ? null : card)}
              className={[
                "flex h-20 w-14 items-center justify-center rounded-lg border-2 text-lg font-bold transition-all",
                isSelected
                  ? "-translate-y-2 border-indigo-600 bg-indigo-600 text-white shadow-lg"
                  : "border-indigo-300 text-indigo-600 hover:-translate-y-1 hover:border-indigo-500 dark:border-indigo-800 dark:text-indigo-400",
                disabled ? "cursor-not-allowed opacity-50 hover:translate-y-0" : "",
              ].join(" ")}
            >
              {card}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function summarize(votes: string[]) {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v, (counts.get(v) ?? 0) + 1);
  const distribution = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const numeric = votes.map(cardValue).filter((n): n is number => n !== null);
  const average = numeric.length ? numeric.reduce((a, b) => a + b, 0) / numeric.length : null;
  return { distribution, average, consensus: counts.size === 1 };
}

const fmt = (n: number | null) => (n === null ? "—" : String(Number(n.toFixed(1))));

function Results({ voters, roles }: { voters: Participant[]; roles: Role[] }) {
  const byRole = roles
    .map((role) => {
      const votes = voters
        .filter((p) => p.role === role.id && p.vote !== null)
        .map((p) => p.vote as string);
      return { role, votes, ...summarize(votes) };
    })
    .filter((r) => r.votes.length > 0);
  if (byRole.length === 0) return null;

  // Total effort = sum of each role's average (e.g. Dev + QA)
  const averages = byRole.map((r) => r.average);
  const total = averages.every((a) => a !== null)
    ? averages.reduce<number>((sum, a) => sum + (a ?? 0), 0)
    : null;

  return (
    <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-5 flex items-end justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <p className="text-sm text-zinc-500">Total points</p>
          <p className="text-4xl font-bold">{fmt(total)}</p>
        </div>
        <p className="text-right text-sm text-zinc-500">
          {byRole.map((r) => `${r.role.label} ${fmt(r.average)}`).join(" + ")}
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {byRole.map((r) => {
          const max = r.distribution[0][1];
          return (
            <section key={r.role.id}>
              <div className="mb-3 flex items-center justify-between">
                <RoleBadge roles={roles} role={r.role.id} large />
                {r.consensus && r.votes.length > 1 && (
                  <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">🎉 Consensus</span>
                )}
              </div>
              <p className="mb-3">
                <span className="text-2xl font-bold">{fmt(r.average)}</span>{" "}
                <span className="text-sm text-zinc-500">
                  avg of {r.votes.length} vote{r.votes.length === 1 ? "" : "s"}
                </span>
              </p>
              <ul className="space-y-1.5">
                {r.distribution.map(([card, count]) => (
                  <li key={card} className="flex items-center gap-2 text-sm">
                    <span className="w-7 text-right font-semibold">{card}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <span
                        className="block h-full rounded-full bg-indigo-500"
                        style={{ width: `${(count / max) * 100}%` }}
                      />
                    </span>
                    <span className="w-4 text-zinc-500">{count}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
