import Link from "next/link";
import { SettingsButton } from "../../settings";
import { useState } from "react";
import { MAX_NAME_LENGTH, MAX_STORY_LENGTH } from "@/lib/limits";
import type { Role, RoleId } from "@/lib/roles";
import { RoleSelect, RolesButton } from "./roles-ui";

export function Header(props: {
  roomId: string;
  closesAt: number;
  name: string;
  roles: Role[];
  role: RoleId;
  spectator: boolean;
  isHost: boolean;
  onNameChange: (name: string) => void;
  onRoleChange: (role: RoleId) => void;
  onToggleSpectator: () => void;
  onLeave: () => void;
  /** Host only: manage the room's roles */
  onAddRole?: (label: string) => Promise<boolean>;
  onRemoveRole?: (role: RoleId) => void;
}) {
  const [copied, setCopied] = useState(false);
  // null = not editing the name
  const [editingName, setEditingName] = useState<string | null>(null);

  async function copy() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <header data-ui="header" className="flex flex-wrap items-center justify-between gap-3">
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
        <span className="text-sm text-zinc-500" title="Rooms close 6 hours after they're created">
          Closes at{" "}
          {new Date(props.closesAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </span>
      </div>
      {/* ml-auto keeps your controls on the right when they wrap onto a second line */}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-3 text-sm text-zinc-500">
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
              maxLength={MAX_NAME_LENGTH}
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
        <RoleSelect roles={props.roles} value={props.role} onChange={props.onRoleChange} />
        {props.isHost && props.onAddRole && props.onRemoveRole && (
          <RolesButton roles={props.roles} onAdd={props.onAddRole} onRemove={props.onRemoveRole} />
        )}
        <button onClick={props.onToggleSpectator} className="underline hover:text-zinc-800 dark:hover:text-zinc-200">
          {props.spectator ? "Join as voter" : "Switch to spectator"}
        </button>
        <SettingsButton />
      </div>
    </header>
  );
}

/** The shared "what are we estimating" field. Saves on blur or Enter. */
export function StoryInput({ story, onSave }: { story: string; onSave: (story: string) => void }) {
  // null = not editing, so we show (and follow) the shared story
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      value={draft ?? story}
      placeholder="What are we estimating? (optional)"
      maxLength={MAX_STORY_LENGTH}
      onFocus={() => setDraft(story)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== story) onSave(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      data-ui="story"
      className="mt-6 w-full rounded-lg border border-transparent bg-transparent px-3 py-2 text-center text-lg font-medium hover:border-zinc-200 focus:border-zinc-300 focus:outline-none dark:hover:border-zinc-800 dark:focus:border-zinc-700"
    />
  );
}
