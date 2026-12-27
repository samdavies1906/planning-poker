import { useState } from "react";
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

export function RoleBadge({ roles, role, large }: { roles: Role[]; role: RoleId; large?: boolean }) {
  const index = roles.findIndex((r) => r.id === role);
  return (
    <span
      className={`rounded font-medium ${large ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-xs"} ${roleColor(index)}`}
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

/** The host's bar for adding and removing the room's roles. */
export function RolesEditor({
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
    <div data-ui="roles-editor" className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
      <span className="text-zinc-500">Roles:</span>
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
              className="rounded px-1 opacity-60 hover:opacity-100"
            >
              ×
            </button>
          )}
        </span>
      ))}
      {roles.length < MAX_ROLES && (
        <form
          className="flex items-center gap-1"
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
