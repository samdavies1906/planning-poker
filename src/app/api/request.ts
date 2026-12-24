import "server-only";
import { PLAYER_ID_RE } from "@/lib/room";

/** Responses are per-player and change constantly, so never cache them. */
export const noStore = { "Cache-Control": "no-store" };

export const jsonError = (error: string, status: number) =>
  Response.json({ error }, { status, headers: noStore });

/** Every legitimate request body is tiny; refuse anything bigger. */
const MAX_BODY_BYTES = 4096;

/** The request's JSON object body, or null if it's missing, too big or not an object. */
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return null;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const body: unknown = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A player id from a request body or header, if it looks valid. */
export const playerId = (value: unknown) =>
  typeof value === "string" && PLAYER_ID_RE.test(value) ? value : undefined;
