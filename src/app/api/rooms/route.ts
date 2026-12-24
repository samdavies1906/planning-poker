import { isDeckId } from "@/lib/decks";
import { createRoom } from "@/lib/room";
import { jsonError, noStore, playerId, readBody } from "../request";

export async function POST(request: Request) {
  const body = await readBody(request);
  const pid = playerId(body?.pid);
  if (!pid) return jsonError("Invalid request", 400);
  const deck = isDeckId(body?.deck) ? body.deck : "fibonacci";
  // Whoever creates the room is its host
  const id = await createRoom(deck, pid);
  return Response.json({ id }, { status: 201, headers: noStore });
}
