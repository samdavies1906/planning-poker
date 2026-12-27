"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DECKS, type DeckId } from "@/lib/decks";
import { getPlayerId } from "@/lib/identity";
import { SettingsButton } from "./settings";

export function HomeStart() {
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
    <section className="relative flex min-h-svh items-center justify-center px-4 py-16">
      <div className="absolute top-4 right-4 flex gap-2">
        <a
          href="https://github.com/samdavies1906/planning-poker"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Source code on GitHub"
          title="Source code on GitHub"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-300 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
          </svg>
        </a>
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
          <p className="mt-2 text-zinc-500">Free planning poker with roles. No sign-up needed.</p>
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
    </section>
  );
}
