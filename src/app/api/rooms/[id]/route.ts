import {
  type Action,
  applyAction,
  getRoom,
  PLAYER_ID_RE,
  ROOM_ID_RE,
  RoomError,
} from "@/lib/room";

type Ctx = { params: Promise<{ id: string }> };

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!ROOM_ID_RE.test(id)) return Response.json({ error: "Room not found" }, { status: 404 });
  const pid = new URL(request.url).searchParams.get("pid") ?? undefined;
  const room = await getRoom(id, pid);
  if (!room) return Response.json({ error: "Room not found" }, { status: 404, headers: noStore });
  return Response.json(room, { headers: noStore });
}

function parseAction(body: Record<string, unknown> | null): Action | null {
  if (!body) return null;
  // Every action is made by a player, identified by their secret id
  const pid = typeof body.pid === "string" && PLAYER_ID_RE.test(body.pid) ? body.pid : null;
  if (!pid) return null;
  switch (body.type) {
    case "join":
      return typeof body.name === "string"
        ? {
            type: "join",
            pid,
            name: body.name,
            role: typeof body.role === "string" ? body.role : "",
            spectator: body.spectator === true,
          }
        : null;
    case "heartbeat":
    case "leave":
    case "reveal":
    case "reset":
    case "claim-host":
      return { type: body.type, pid };
    case "add-role":
      return typeof body.label === "string" ? { type: "add-role", pid, label: body.label } : null;
    case "remove-role":
      return typeof body.role === "string" ? { type: "remove-role", pid, role: body.role } : null;
    case "kick":
      return typeof body.target === "string" ? { type: "kick", pid, target: body.target } : null;
    case "vote":
      return typeof body.value === "string" || body.value === null
        ? { type: "vote", pid, value: body.value }
        : null;
    case "story":
      return typeof body.story === "string" ? { type: "story", pid, story: body.story } : null;
    default:
      return null;
  }
}

export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!ROOM_ID_RE.test(id)) return Response.json({ error: "Room not found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = parseAction(body);
  if (!action) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    await applyAction(id, action);
  } catch (err) {
    if (err instanceof RoomError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
  return Response.json(await getRoom(id, action.pid), { headers: noStore });
}
