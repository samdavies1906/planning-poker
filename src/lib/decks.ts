export const DECKS = {
  fibonacci: {
    label: "Fibonacci",
    cards: ["0", "1", "2", "3", "5", "8", "13", "21", "34", "?", "☕"],
  },
  modified: {
    label: "Modified Fibonacci",
    cards: ["0", "½", "1", "2", "3", "5", "8", "13", "20", "40", "100", "?", "☕"],
  },
  tshirt: {
    label: "T-shirt sizes",
    cards: ["XS", "S", "M", "L", "XL", "XXL", "?", "☕"],
  },
  powers: {
    label: "Powers of 2",
    cards: ["0", "1", "2", "4", "8", "16", "32", "64", "?", "☕"],
  },
} as const;

export type DeckId = keyof typeof DECKS;

export function isDeckId(value: unknown): value is DeckId {
  return typeof value === "string" && value in DECKS;
}

/** Numeric value of a card, or null for non-numeric cards like "?" or "XL". */
export function cardValue(card: string): number | null {
  if (card === "½") return 0.5;
  const n = Number(card);
  return Number.isFinite(n) && card.trim() !== "" ? n : null;
}
