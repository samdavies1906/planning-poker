import { useCallback, useEffect, useRef, useState } from "react";
import { PLAYER_ID_HEADER } from "@/lib/api";
import type { PublicRoom } from "@/lib/room";
import type { RoleId } from "@/lib/roles";

export type Participant = PublicRoom["participants"][number];
export type Identity = { name: string; role: RoleId; spectator: boolean };
export type Status = "loading" | "ready" | "not-found" | "kicked" | "error";

/*
 * Polling is the app's main cost (each poll is a function call and a Redis
 * read), so it adapts: quick while the room is busy, slower when idle, slow in
 * background tabs, and it pauses entirely in tabs that look forgotten. Polls
 * also keep you marked as present, so the hidden interval must stay well under
 * the server's 45 s "away" window.
 */
const ACTIVE_POLL_MS = 2_000;
const IDLE_POLL_MS = 6_000;
const HIDDEN_POLL_MS = 15_000;
/** The room counts as idle after this long without any change. */
const IDLE_AFTER_MS = 60_000;
/** Stop polling a tab that's been hidden this long... */
const PAUSE_HIDDEN_AFTER_MS = 10 * 60_000;
/** ...or visible but with nothing happening for this long. */
const PAUSE_IDLE_AFTER_MS = 15 * 60_000;

/**
 * Keeps a room in sync with the server: polls it, sends actions, rejoins
 * automatically when `identity` is known but we aren't in the room (first
 * visit with a saved name, or after being dropped), and pauses when the tab
 * looks forgotten.
 */
export function useRoom(id: string, pid: string | null, identity: Identity | null) {
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [actionError, setActionError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  // Bumping this restarts the poll loop (after rejoining from the "removed" screen)
  const [session, setSession] = useState(0);

  const identityRef = useRef(identity);
  useEffect(() => {
    identityRef.current = identity;
  });
  /** When the room last changed, or we last did something in it. */
  const lastActivityRef = useRef(0);
  /** Counts actions sent, so polls that started before one can be ignored. */
  const actionCountRef = useRef(0);
  /** The join request in flight, if any; other actions wait for it. */
  const joiningRef = useRef<Promise<boolean> | null>(null);
  const resumeRef = useRef(() => {});

  /** Sends an action. Resolves to whether the server accepted it. */
  const send = useCallback(
    async (body: { type: string } & Record<string, unknown>): Promise<boolean> => {
      if (!pid) return false;
      // The room shows as soon as you join, so you can act before the join has
      // reached the server; make sure it gets there first
      if (body.type !== "join" && joiningRef.current) await joiningRef.current;
      lastActivityRef.current = Date.now();
      actionCountRef.current++;
      const res = await fetch(`/api/rooms/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pid, ...body }),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (res?.ok) {
        setActionError(null);
        setRoom(data as PublicRoom);
      } else if (res?.status === 404) {
        setStatus("not-found");
      } else {
        setActionError((data as { error?: string } | null)?.error ?? "Something went wrong");
      }
      return Boolean(res?.ok);
    },
    [id, pid],
  );

  const join = useCallback(
    async (who: Identity) => {
      const request = send({ type: "join", ...who });
      joiningRef.current = request;
      try {
        return await request;
      } finally {
        if (joiningRef.current === request) joiningRef.current = null;
      }
    },
    [send],
  );

  /** Votes, showing the picked card straight away. */
  const vote = useCallback(
    async (value: string | null) => {
      // Right after joining, wait for the join's reply so it can't undo the highlight
      if (joiningRef.current) await joiningRef.current;
      setRoom((r) =>
        r && {
          ...r,
          participants: r.participants.map((p) =>
            p.id === r.me ? { ...p, vote: value, voted: value !== null } : p,
          ),
        },
      );
      return send({ type: "vote", value });
    },
    [send],
  );

  /** Rejoins after being removed by the host. */
  const rejoin = useCallback(async () => {
    if (!identityRef.current) return;
    setStatus("loading");
    // Rejoin first, so the restarted poll doesn't see the old removal notice
    await join(identityRef.current);
    setSession((n) => n + 1);
  }, [join]);

  const resume = useCallback(() => resumeRef.current(), []);

  useEffect(() => {
    if (!pid) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    /** Set for good once the room is gone, we were removed, or on unmount. */
    let stopped = false;
    let isPaused = false;
    let hiddenSince = document.hidden ? Date.now() : 0;
    let lastSnapshot = "";

    const stop = () => {
      stopped = true;
      clearTimeout(timer);
    };

    function schedule() {
      const now = Date.now();
      const idleFor = now - lastActivityRef.current;
      if (
        (document.hidden && now - hiddenSince > PAUSE_HIDDEN_AFTER_MS) ||
        (!document.hidden && idleFor > PAUSE_IDLE_AFTER_MS)
      ) {
        isPaused = true;
        setPaused(true);
        return;
      }
      const delay = document.hidden
        ? HIDDEN_POLL_MS
        : idleFor < IDLE_AFTER_MS
          ? ACTIVE_POLL_MS
          : IDLE_POLL_MS;
      timer = setTimeout(poll, delay);
    }

    async function poll() {
      if (inFlight || stopped || isPaused) return;
      inFlight = true;
      clearTimeout(timer);
      const actionsBefore = actionCountRef.current;
      try {
        const res = await fetch(`/api/rooms/${id}`, {
          cache: "no-store",
          headers: { [PLAYER_ID_HEADER]: pid as string },
        });
        if (stopped) return;
        if (res.status === 404) {
          setStatus("not-found");
          return stop();
        }
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as PublicRoom;
        if (stopped) return;
        if (data.kicked) {
          setStatus("kicked");
          return stop();
        }
        setStatus("ready");
        // An action sent while this poll was in flight already returned newer state
        if (actionCountRef.current === actionsBefore) {
          const snapshot = JSON.stringify(data);
          if (snapshot !== lastSnapshot) {
            lastSnapshot = snapshot;
            lastActivityRef.current = Date.now();
            setRoom(data);
          }
        }
        const me = identityRef.current;
        if (me && data.me === null && !joiningRef.current) void join(me);
      } catch {
        if (!stopped) setStatus((s) => (s === "loading" ? "error" : s));
      } finally {
        inFlight = false;
      }
      if (!stopped) schedule();
    }

    resumeRef.current = () => {
      if (!isPaused || stopped) return;
      isPaused = false;
      setPaused(false);
      lastActivityRef.current = Date.now();
      void poll();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenSince = Date.now();
      } else if (isPaused) {
        resumeRef.current();
      } else {
        void poll(); // catch up straight away
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    lastActivityRef.current = Date.now();
    void poll();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [id, pid, join, session]);

  return { room, status, actionError, paused, send, join, vote, rejoin, resume };
}
