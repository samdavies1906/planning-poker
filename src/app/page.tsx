"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DECKS, type DeckId } from "@/lib/decks";
import { getPlayerId } from "@/lib/identity";
import { SettingsButton } from "./settings";

export default function Home() {
  const router = useRouter();
  const [deck, setDeck] = useState<DeckId>("fibonacci");
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deck, pid: getPlayerId() }),
      });
      if (!res.ok) throw new Error();
      const { id } = (await res.json()) as { id: string };
      router.push(`/room/${id}`);
    } catch {
      setError("Couldn't create a room. Please try again.");
      setCreating(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    // Accept either a bare code or a pasted room link
    const id = code.trim().split("/").filter(Boolean).pop()?.toLowerCase();
    if (id) router.push(`/room/${id}`);
  }

  return (
    <main className="relative flex flex-1 items-center justify-center px-4 py-16">
      <div className="absolute top-4 right-4">
        <SettingsButton />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-10 text-center">
          <div className="mb-4 flex justify-center gap-1" aria-hidden>
            {["3", "5", "8"].map((c, i) => (
              <span
                key={c}
                data-ui="mini-card"
                className="flex h-14 w-10 items-center justify-center rounded-lg border-2 border-indigo-500 bg-white text-lg font-bold text-indigo-600 shadow-sm dark:bg-zinc-900"
                style={{ transform: `rotate(${(i - 1) * 10}deg) translateY(${i === 1 ? -4 : 0}px)` }}
              >
                {c}
              </span>
            ))}
          </div>
          <h1 data-ui="title" className="text-3xl font-bold tracking-tight">Planning Poker</h1>
          <p className="mt-2 text-zinc-500">Estimate together. No sign-up needed.</p>
        </div>

        <section data-ui="panel" className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 font-semibold">Start a new room</h2>
          <label className="mb-1 block text-sm text-zinc-500" htmlFor="deck">
            Card deck
          </label>
          <select
            id="deck"
            value={deck}
            onChange={(e) => setDeck(e.target.value as DeckId)}
            className="mb-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            {Object.entries(DECKS).map(([id, d]) => (
              <option key={id} value={id}>
                {d.label}
              </option>
            ))}
          </select>
          <p className="mb-4 truncate text-xs text-zinc-400">{DECKS[deck].cards.join(" · ")}</p>
          <button
            onClick={create}
            data-ui="primary"
            disabled={creating}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {creating ? "Creating…" : "Create room"}
          </button>
          {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
        </section>

        <form
          onSubmit={join}
          data-ui="panel"
          className="mt-4 flex gap-2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Room code or link"
            aria-label="Room code or link"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          />
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-4 py-2 font-medium transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Join
          </button>
        </form>
      </div>
    </main>
  );
}
