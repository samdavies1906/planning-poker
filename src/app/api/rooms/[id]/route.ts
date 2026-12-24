import { type Action, applyAction, getRoom, ROOM_ID_RE, RoomError } from "@/lib/room";
import { PLAYER_ID_HEADER } from "@/lib/api";
import { jsonError, noStore, playerId, readBody } from "../../request";

type Ctx = { params: Promise<{ id: string }> };

/** Polled by every open room tab. */
export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!ROOM_ID_RE.test(id)) return jsonError("Room not found", 404);
  const room = await getRoom(id, playerId(request.headers.get(PLAYER_ID_HEADER)));
  if (!room) return jsonError("Room not found", 404);
  return Response.json(room, { headers: noStore });
}

function parseAction(body: Record<string, unknown> | null): Action | null {
  const pid = playerId(body?.pid);
  if (!body || !pid) return null;
  const str = (value: unknown) => (typeof value === "string" ? value : null);

  switch (body.type) {
    case "join": {
      const name = str(body.name);
      return name === null
        ? null
        : { type: "join", pid, name, role: str(body.role) ?? "", spectator: body.spectator === true };
    }
    case "vote":
      return typeof body.value === "string" || body.value === null
        ? { type: "vote", pid, value: body.value }
        : null;
    case "reveal":
    case "reset":
    case "leave":
      return { type: body.type, pid };
    case "kick": {
      const target = str(body.target);
      return target === null ? null : { type: "kick", pid, target };
    }
    case "add-role": {
      const label = str(body.label);
      return label === null ? null : { type: "add-role", pid, label };
    }
    case "remove-role": {
      const role = str(body.role);
      return role === null ? null : { type: "remove-role", pid, role };
    }
    case "story": {
      const story = str(body.story);
      return story === null ? null : { type: "story", pid, story };
    }
    default:
      return null;
  }
}

/** Player actions. Replies with the updated room, as a poll would. */
export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!ROOM_ID_RE.test(id)) return jsonError("Room not found", 404);
  const action = parseAction(await readBody(request));
  if (!action) return jsonError("Invalid request", 400);

  try {
    await applyAction(id, action);
  } catch (err) {
    if (err instanceof RoomError) return jsonError(err.message, err.status);
    throw err;
  }
  return Response.json(await getRoom(id, action.pid), { headers: noStore });
}
