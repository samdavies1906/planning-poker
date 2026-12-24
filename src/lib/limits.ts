/** Limits shared by the server (enforced) and the UI (input maxLength). */
export const MAX_NAME_LENGTH = 32;
export const MAX_STORY_LENGTH = 200;
export const MAX_ROLE_LABEL = 20;
export const MAX_ROLES = 8;
/** Players (including spectators) seen in the last 10 minutes. */
export const MAX_PLAYERS = 50;

/**
 * Normalises user-typed text: strips invisible and control characters (such as
 * zero-width spaces or right-to-left overrides that could disguise a name),
 * collapses whitespace and caps the length.
 */
export function cleanText(text: string, maxLength: number) {
  return text
    .normalize("NFKC")
    .replace(/\p{C}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
