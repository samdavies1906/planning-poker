/** A Role's id: its label, lower-cased. */
export type RoleId = string;

/**
 * A role players can pick, defined per room by the host. Because the id is the
 * lower-cased label, the same role name matches across rooms, which lets a
 * player's saved role carry over.
 */
export interface Role {
  id: RoleId;
  label: string;
}

export const DEFAULT_ROLES: Role[] = [
  { id: "dev", label: "Dev" },
  { id: "qa", label: "QA" },
];

export const roleIdFor = (label: string): RoleId => label.trim().toLowerCase();
