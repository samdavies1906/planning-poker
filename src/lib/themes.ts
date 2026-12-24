/**
 * The looks people can pick in Settings. Each one (bar Original) is a block of CSS in
 * src/app/themes.css keyed on <html data-theme="…">. The choice is saved in localStorage
 * and applied before the first paint by themeBootScript, so the page never flashes the
 * default look.
 */

/** "auto" follows the system, or the person's light/dark choice; otherwise it's fixed. */
export type Scheme = "auto" | "light" | "dark";
export type Appearance = "system" | "light" | "dark";

export interface Theme {
  id: string;
  name: string;
  group: "Colours" | "Themed designs";
  scheme: Scheme;
  blurb: string;
  /** Background, main and second colour, for the preview tile. */
  swatch: [string, string, string];
}

export const THEMES: Theme[] = [
  { id: "original", name: "Original", group: "Colours", scheme: "auto", blurb: "Indigo, light or dark", swatch: ["#ffffff", "#4f46e5", "#c7d2fe"] },
  { id: "aurora", name: "Aurora", group: "Colours", scheme: "dark", blurb: "Teal and violet glow on navy", swatch: ["#0a0f1f", "#13c4b0", "#8b5cf6"] },
  { id: "sunset", name: "Sunset", group: "Colours", scheme: "light", blurb: "Coral and peach on cream", swatch: ["#fff7f0", "#ff8a5b", "#f0437a"] },
  { id: "matcha", name: "Matcha", group: "Colours", scheme: "light", blurb: "Sage green and warm stone", swatch: ["#f6f5ef", "#4a7136", "#c4dbb3"] },
  { id: "glacier", name: "Glacier", group: "Colours", scheme: "auto", blurb: "Steel blue, light or dark", swatch: ["#f4f7fa", "#2f689b", "#93c0df"] },
  { id: "synthwave", name: "Synthwave", group: "Colours", scheme: "dark", blurb: "Pink and cyan neon", swatch: ["#0d0221", "#ff2fa8", "#22e4ff"] },

  { id: "felt", name: "Poker table", group: "Themed designs", scheme: "dark", blurb: "Felt, playing cards and chips", swatch: ["#125630", "#a8111d", "#e2b64a"] },
  { id: "terminal", name: "Terminal", group: "Themed designs", scheme: "dark", blurb: "Green phosphor and scanlines", swatch: ["#030803", "#39ff6a", "#1f8f3d"] },
  { id: "arcade", name: "Arcade", group: "Themed designs", scheme: "light", blurb: "Chunky 8-bit blocks", swatch: ["#fff3cf", "#ff3e8a", "#20c4e8"] },
  { id: "blueprint", name: "Blueprint", group: "Themed designs", scheme: "dark", blurb: "Linework on a blue grid", swatch: ["#0f3c72", "#eaf3ff", "#6f9bd4"] },
  { id: "notebook", name: "Notebook", group: "Themed designs", scheme: "light", blurb: "Lined paper and sticky notes", swatch: ["#fdfbf3", "#ffeb6e", "#23408e"] },
];

export const THEME_KEY = "pp:theme";
export const APPEARANCE_KEY = "pp:appearance";

export function themeById(id: string | null): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Sets the attributes the CSS keys on. Original has no data-theme; "system" has no data-scheme. */
export function applyTheme(theme: Theme, appearance: Appearance) {
  const root = document.documentElement;
  if (theme.id === "original") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme.id);
  const scheme = theme.scheme === "auto" ? appearance : theme.scheme;
  if (scheme === "light" || scheme === "dark") root.setAttribute("data-scheme", scheme);
  else root.removeAttribute("data-scheme");
}

/** The same as applyTheme, inlined into <head> so it runs before the page paints. */
export const themeBootScript = `(function(){try{var m=${JSON.stringify(
  Object.fromEntries(THEMES.map((t) => [t.id, t.scheme])),
)},d=document.documentElement,t=localStorage.getItem(${JSON.stringify(THEME_KEY)}),a=localStorage.getItem(${JSON.stringify(
  APPEARANCE_KEY,
)});if(!Object.prototype.hasOwnProperty.call(m,t))t="original";if(t!=="original")d.setAttribute("data-theme",t);var s=m[t]==="auto"?a:m[t];if(s==="light"||s==="dark")d.setAttribute("data-scheme",s)}catch(e){}})()`;
