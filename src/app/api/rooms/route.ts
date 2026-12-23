import { isDeckId } from "@/lib/decks";
import { createRoom, PLAYER_ID_RE } from "@/lib/room";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { deck?: unknown; pid?: unknown };
  if (typeof body.pid !== "string" || !PLAYER_ID_RE.test(body.pid)) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const deck = isDeckId(body.deck) ? body.deck : "fibonacci";
  // Whoever creates the room is its host
  const id = await createRoom(deck, body.pid);
  return Response.json({ id }, { status: 201 });
}
