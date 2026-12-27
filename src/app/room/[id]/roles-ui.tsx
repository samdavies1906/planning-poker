import { useRef, useState } from "react";
import { MAX_ROLE_LABEL, MAX_ROLES } from "@/lib/limits";
import type { Role, RoleId } from "@/lib/roles";

// Badge colours, assigned to roles by their position in the room's list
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

const roleColor = (index: number) => ROLE_COLORS[Math.max(index, 0) % ROLE_COLORS.length];

export function RoleBadge({
  roles,
  role,
  large,
  className = "max-w-full",
}: {
  roles: Role[];
  role: RoleId;
  large?: boolean;
  /** Width limit; the default keeps the badge inside its container */
  className?: string;
}) {
  const index = roles.findIndex((r) => r.id === role);
  return (
    // Long custom role names are cut short rather than wrapping; the full name shows on hover
    <span
      data-ui="role-badge"
      title={roles[index]?.label ?? role}
      className={`${className} truncate rounded font-medium ${large ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-xs"} ${roleColor(index)}`}
    >
      {roles[index]?.label ?? role}
    </span>
  );
}

export function RolePicker({
  roles,
  value,
  onChange,
}: {
  roles: Role[];
  value: RoleId;
  onChange: (role: RoleId) => void;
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

/**
 * The header's role chooser: a dropdown, so the header stays one line however many roles the
 * room has. (The join form, which has room to spare, uses RolePicker instead.)
 */
export function RoleSelect({
  roles,
  value,
  onChange,
}: {
  roles: Role[];
  value: RoleId;
  onChange: (role: RoleId) => void;
}) {
  return (
    <label className="flex items-center gap-1.5">
      Role
      <select
        data-ui="role-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-32 truncate rounded-md border border-zinc-300 bg-transparent py-1 pr-7 pl-2 text-[var(--foreground)] dark:border-zinc-700 [&>option]:bg-[var(--background)]"
      >
        {roles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * The host's "Roles" button and the dialog it opens for adding and removing the room's roles.
 * A dialog rather than a bar, so adding roles never pushes the room down the page.
 */
export function RolesButton({
  roles,
  onAdd,
  onRemove,
}: {
  roles: Role[];
  onAdd: (label: string) => Promise<boolean>;
  onRemove: (role: RoleId) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        title="Add or remove the room's roles"
        data-ui="roles-button"
        className="rounded-md border border-zinc-300 px-2.5 py-1 text-[var(--foreground)] transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        Roles ({roles.length})
      </button>
      <dialog
        ref={dialog}
        data-ui="panel"
        aria-labelledby="roles-title"
        // A click on the dialog itself, not its contents, is a click on the backdrop
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-zinc-200 bg-white p-0 text-[var(--foreground)] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="roles-title" className="text-lg font-semibold">
              Roles
            </h2>
            <button
              onClick={() => dialog.current?.close()}
              aria-label="Close roles"
              className="rounded-md px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              ✕
            </button>
          </div>
          <p className="mb-4 text-sm text-pretty text-zinc-500">
            Each player votes as one role, and results are averaged per role. Up to {MAX_ROLES} roles.
          </p>
          <RolesEditor roles={roles} onAdd={onAdd} onRemove={onRemove} />
        </div>
      </dialog>
    </>
  );
}

/** The roles list with remove buttons, and the form for adding one. */
function RolesEditor({
  roles,
  onAdd,
  onRemove,
}: {
  roles: Role[];
  onAdd: (label: string) => Promise<boolean>;
  onRemove: (role: RoleId) => void;
}) {
  const [label, setLabel] = useState("");
  return (
    <>
      <div data-ui="roles-editor" className="mb-4 flex flex-wrap gap-2 text-sm">
        {roles.map((role, i) => (
          <span
            key={role.id}
            className={`flex items-center gap-1 rounded py-0.5 pr-1 pl-2 font-medium ${roleColor(i)}`}
          >
            {role.label}
            {roles.length > 1 && (
              <button
                onClick={() => {
                  const fallback = roles.find((r) => r.id !== role.id)?.label;
                  if (window.confirm(`Remove the ${role.label} role? Anyone with it moves to ${fallback}.`)) {
                    onRemove(role.id);
                  }
                }}
                aria-label={`Remove ${role.label} role`}
                title={`Remove ${role.label} role`}
                className="rounded px-1 text-base leading-none opacity-75 hover:opacity-100"
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {roles.length < MAX_ROLES ? (
        <form
          className="flex items-center gap-2 text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (label.trim() && (await onAdd(label.trim()))) setLabel("");
          }}
        >
          <input
            value={label}
            maxLength={MAX_ROLE_LABEL}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="New role, e.g. Design"
            aria-label="New role name"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={!label.trim()}
            className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Add
          </button>
        </form>
      ) : (
        <p className="text-sm text-zinc-500">This room has the most roles it can have. Remove one to add another.</p>
      )}
    </>
  );
}
