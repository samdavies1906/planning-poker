"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { getPlayerId, getSavedName, getSavedRole, saveIdentity } from "@/lib/identity";
import { MAX_NAME_LENGTH } from "@/lib/limits";
import { DEFAULT_ROLES, type Role, type RoleId } from "@/lib/roles";
import { Hand, PlayerCard, SpectatorGhost } from "./cards";
import { Header, StoryInput } from "./header";
import { Results } from "./results";
import { RolePicker, RolesEditor } from "./roles-ui";
import { type Identity, type Participant, useRoom } from "./use-room";

// localStorage never changes under us, so there is nothing to subscribe to
const noSubscribe = () => () => {};

export default function RoomView() {
  const { id } = useParams<{ id: string }>();
  // Read identity from localStorage on the client only (null during prerender)
  const pid = useSyncExternalStore(noSubscribe, getPlayerId, () => null);
  const savedName = useSyncExternalStore(noSubscribe, getSavedName, () => "");
  const savedRole = useSyncExternalStore(noSubscribe, getSavedRole, () => DEFAULT_ROLES[0].id);
  const [chosen, setChosen] = useState<Identity | null>(null);
  const joinedAs = chosen ?? (savedName ? { name: savedName, role: savedRole, spectator: false } : null);

  const { room, status, actionError, paused, send, join, vote, rejoin, resume } = useRoom(
    id,
    pid,
    joinedAs,
  );

  /** Joins, or updates our name, role or spectator setting. */
  const joinAs = (identity: Identity) => {
    saveIdentity(identity.name, identity.role);
    setChosen(identity);
    void join(identity);
  };

  if (status === "not-found") {
    return (
      <CenteredMessage title="Room not found">
        This room doesn&apos;t exist or has closed. Rooms close 6 hours after they&apos;re
        created.{" "}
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
            onClick={() => void rejoin()}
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
        onJoin={joinAs}
      />
    );
  }

  const me = room.participants.find((p) => p.id === room.me);
  const isHost = room.me === room.hostId;
  const host = room.participants.find((p) => p.id === room.hostId);
  const voters = room.participants.filter((p) => !p.spectator);
  const spectators = room.participants.filter((p) => p.spectator);
  const votedCount = voters.filter((p) => p.voted).length;
  const kick = (p: Participant) => {
    if (window.confirm(`Remove ${p.name} from the room? They can rejoin with the room link.`)) {
      void send({ type: "kick", target: p.id });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      {paused && <PausedBanner onResume={resume} />}

      <Header
        roomId={room.id}
        closesAt={room.closesAt}
        name={joinedAs.name}
        roles={room.roles}
        // The server's view wins: it falls back if our role was removed
        role={me?.role ?? joinedAs.role}
        spectator={joinedAs.spectator}
        isHost={isHost}
        onNameChange={(name) => joinAs({ ...joinedAs, name })}
        onRoleChange={(role) => joinAs({ ...joinedAs, role })}
        onToggleSpectator={() => joinAs({ ...joinedAs, spectator: !joinedAs.spectator })}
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

      {/* After a reveal, wide screens put the results (and any spectators) beside the table so
          the round fits on one screen without scrolling; narrow screens keep one column */}
      <section
        className={
          room.revealed
            ? "my-4 flex flex-1 flex-col items-center justify-center gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:content-center lg:items-center lg:gap-x-10"
            : "my-8 flex flex-1 flex-col items-center justify-center gap-8"
        }
      >
        <div className={`flex flex-col items-center lg:col-start-1 lg:row-span-2 lg:row-start-1 ${room.revealed ? "gap-6" : "gap-8"}`}>
          <div
            data-ui="table"
            // Lets themes that size their own cards shrink them after a reveal too (themes.css)
            data-revealed={room.revealed || undefined}
            className={`flex flex-wrap justify-center ${room.revealed ? "gap-4" : "gap-6"}`}
          >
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
              <button
                data-ui="primary"
                onClick={() => void send({ type: room.revealed ? "reset" : "reveal" })}
                disabled={!room.revealed && votedCount === 0}
                className="rounded-full bg-indigo-600 px-6 py-2.5 font-medium text-white shadow transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {room.revealed ? "Start new round" : "Reveal cards"}
              </button>
            ) : (
              <p data-ui="pill" className="rounded-full border border-zinc-200 px-5 py-2 text-sm text-zinc-500 dark:border-zinc-800">
                Waiting for {host?.name ?? "the host"} to{" "}
                {room.revealed ? "start the next round" : "reveal"}
              </p>
            )}
            <p className="text-sm text-zinc-500">
              {room.revealed ? `Round ${room.round} results` : `${votedCount} of ${voters.length} voted`}
            </p>
            {actionError && <p className="text-sm text-red-500">{actionError}</p>}
          </div>
        </div>

        {room.revealed && (
          <div className="flex w-full justify-center lg:col-start-2 lg:row-start-1">
            <Results voters={voters} roles={room.roles} />
          </div>
        )}

        {spectators.length > 0 && (
          <div className="flex flex-col items-center gap-2 lg:col-start-2">
            <p className="text-xs font-medium tracking-wide text-zinc-400 uppercase">Watching</p>
            <div className="flex flex-wrap justify-center gap-5">
              {spectators.map((p, i) => (
                <SpectatorGhost
                  key={p.id}
                  player={p}
                  index={i}
                  isMe={p.id === room.me}
                  isHost={p.id === room.hostId}
                  onKick={isHost && p.id !== room.me ? () => kick(p) : undefined}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Hidden after a reveal: it can't be used then, and your card is face up on the table */}
      {!joinedAs.spectator && !room.revealed && (
        <Hand
          cards={room.cards}
          selected={me?.vote ?? null}
          onPick={(value) => void vote(value)}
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

function PausedBanner({ onResume }: { onResume: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-center gap-3 rounded-xl bg-amber-100 px-4 py-2 text-sm text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
      Paused because nothing has happened for a while.
      <button
        onClick={onResume}
        className="rounded-md bg-amber-600 px-3 py-1 font-medium text-white hover:bg-amber-500"
      >
        Resume
      </button>
    </div>
  );
}

function JoinForm({
  roles,
  defaultRole,
  onJoin,
}: {
  roles: Role[];
  defaultRole: RoleId;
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
      data-ui="panel"
      className="m-auto w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h1 className="mb-4 text-xl font-semibold">Join room</h1>
      <label htmlFor="name" className="mb-1 block text-sm text-zinc-500">
        Your name
      </label>
      <input
        id="name"
        autoFocus
        maxLength={MAX_NAME_LENGTH}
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
        data-ui="primary"
        disabled={!name.trim()}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
      >
        Join
      </button>
    </form>
  );
}
