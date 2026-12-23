import { Suspense } from "react";
import RoomView from "./room-view";

export default function RoomPage() {
  return (
    <Suspense fallback={<p className="m-auto text-zinc-500">Loading room…</p>}>
      <RoomView />
    </Suspense>
  );
}
