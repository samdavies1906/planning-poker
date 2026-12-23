/**
 * A role players can pick, defined per room by the host. The id is the
 * lower-cased label, so the same role name matches across rooms (which lets
 * a player's saved role carry over).
 */
export interface Role {
  id: string;
  label: string;
}

export const DEFAULT_ROLES: Role[] = [
  { id: "dev", label: "Dev" },
  { id: "qa", label: "QA" },
];
export const MAX_ROLES = 8;
export const MAX_ROLE_LABEL = 20;
