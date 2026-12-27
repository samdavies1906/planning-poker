"use client";

import { useSyncExternalStore } from "react";
import { Dialog } from "./dialog";
import {
  APPEARANCE_KEY,
  applyTheme,
  THEME_KEY,
  THEMES,
  themeById,
  type Appearance,
  type Theme,
} from "@/lib/themes";

const CHANGE = "pp:settings-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function useSetting(key: string, fallback: string) {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? fallback, () => fallback);
}

function choose(theme: Theme, appearance: Appearance) {
  localStorage.setItem(THEME_KEY, theme.id);
  localStorage.setItem(APPEARANCE_KEY, appearance);
  applyTheme(theme, appearance);
  window.dispatchEvent(new Event(CHANGE));
}

/** The ⚙ button and the settings dialog it opens. Settings are saved in this browser. */
export function SettingsButton() {
  return (
    <Dialog
      title="Settings"
      width="w-[min(44rem,calc(100vw-2rem))]"
      trigger={{
        content: "⚙",
        label: "Settings",
        title: "Settings",
        className:
          "flex h-8 w-8 items-center justify-center rounded-md border border-zinc-300 text-base text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800",
      }}
    >
      <SettingsPanel />
    </Dialog>
  );
}

function SettingsPanel() {
  const theme = themeById(useSetting(THEME_KEY, "original"));
  const appearance = useSetting(APPEARANCE_KEY, "system") as Appearance;
  const groups = [...new Set(THEMES.map((t) => t.group))];

  return (
    <>
      {groups.map((group) => (
        <section key={group} className="mb-5">
          <h3 className="mb-2 text-sm font-medium text-zinc-500">{group}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEMES.filter((t) => t.group === group).map((t) => (
              <ThemeTile key={t.id} theme={t} selected={t.id === theme.id} onPick={() => choose(t, appearance)} />
            ))}
          </div>
        </section>
      ))}

      <section className="mb-4">
        <h3 className="mb-2 text-sm font-medium text-zinc-500">Light or dark</h3>
        {theme.scheme === "auto" ? (
          <div role="radiogroup" aria-label="Light or dark" className="inline-flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-700">
            {(["system", "light", "dark"] as const).map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={appearance === a}
                onClick={() => choose(theme, a)}
                className={`rounded-md px-3 py-1 text-sm font-medium capitalize transition ${
                  appearance === a
                    ? "bg-indigo-600 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {a === "system" ? "Match system" : a}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">
            {theme.name} is always {theme.scheme}. Original and Glacier come in light and dark.
          </p>
        )}
      </section>

      <p className="text-xs text-zinc-400">Saved in this browser, so each person can pick their own look.</p>
    </>
  );
}

/** A small preview of a theme: its background with two cards and a bar in its colours. */
function ThemeTile({ theme, selected, onPick }: { theme: Theme; selected: boolean; onPick: () => void }) {
  const [bg, main, second] = theme.swatch;
  return (
    <button
      onClick={onPick}
      aria-pressed={selected}
      className={`flex flex-col gap-2 rounded-xl border-2 p-2 text-left transition ${
        selected
          ? "border-indigo-600 dark:border-indigo-400"
          : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
      }`}
    >
      <span
        aria-hidden
        className="flex h-14 items-center justify-center gap-1.5 rounded-lg border border-black/10"
        style={{ background: bg }}
      >
        <span className="h-9 w-6 rounded" style={{ background: main }} />
        <span className="h-9 w-6 rounded" style={{ background: second }} />
        <span className="h-9 w-6 rounded border-2" style={{ borderColor: main }} />
      </span>
      <span>
        <span className="block text-sm font-medium">
          {theme.name}
          {selected && <span className="ml-1 text-indigo-600 dark:text-indigo-400">✓</span>}
        </span>
        <span className="block text-xs text-zinc-500">{theme.blurb}</span>
      </span>
    </button>
  );
}
