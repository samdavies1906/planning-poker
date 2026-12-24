import type { Role } from "@/lib/roles";
import { RoleBadge } from "./roles-ui";
import type { Participant } from "./use-room";

/** A player's seat at the table: their card (face down until reveal), name and role. */
export function PlayerCard({
  player,
  revealed,
  isMe,
  isHost,
  roles,
  onKick,
}: {
  player: Participant;
  revealed: boolean;
  isMe: boolean;
  isHost: boolean;
  roles: Role[];
  onKick?: () => void;
}) {
  const faceUp = revealed && player.vote !== null;
  return (
    <div className="group relative flex w-20 flex-col items-center gap-1.5">
      {onKick && (
        <button
          onClick={onKick}
          aria-label={`Remove ${player.name}`}
          title={`Remove ${player.name}`}
          className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-300 bg-white text-sm text-zinc-500 shadow-sm transition hover:border-red-400 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:border-zinc-700 dark:bg-zinc-900"
        >
          ×
        </button>
      )}
      <div
        className={[
          "flex h-28 w-20 items-center justify-center rounded-xl border-2 text-2xl font-bold transition-all duration-300",
          faceUp
            ? "border-indigo-500 bg-white text-indigo-600 dark:bg-zinc-900"
            : player.voted
              ? "border-indigo-600 bg-indigo-600 bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,rgba(255,255,255,.12)_6px,rgba(255,255,255,.12)_12px)]"
              : "border-dashed border-zinc-300 dark:border-zinc-700",
        ].join(" ")}
      >
        {faceUp ? player.vote : revealed ? <span className="text-sm font-normal text-zinc-400">—</span> : null}
      </div>
      <span
        className={`max-w-full truncate text-sm ${isMe ? "font-semibold" : ""} ${player.online ? "" : "text-zinc-400"}`}
        title={`${player.name}${isHost ? " (host)" : ""}${player.online ? "" : " (away)"}`}
      >
        {isHost && "👑 "}
        {player.name}
        {!player.online && " 💤"}
      </span>
      <RoleBadge roles={roles} role={player.role} />
    </div>
  );
}

/** The card hand at the bottom of the screen. Clicking your picked card un-votes. */
export function Hand({
  cards,
  selected,
  disabled,
  onPick,
}: {
  cards: readonly string[];
  selected: string | null;
  disabled: boolean;
  onPick: (value: string | null) => void;
}) {
  return (
    <section className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-[var(--background)]/90 px-4 pt-4 pb-6 backdrop-blur dark:border-zinc-800">
      <p className="mb-3 text-center text-sm text-zinc-500">
        {disabled ? "Start a new round to vote again" : "Pick your card"}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {cards.map((card) => {
          const isSelected = selected === card;
          return (
            <button
              key={card}
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onPick(isSelected ? null : card)}
              className={[
                "flex h-20 w-14 items-center justify-center rounded-lg border-2 text-lg font-bold transition-all",
                isSelected
                  ? "-translate-y-2 border-indigo-600 bg-indigo-600 text-white shadow-lg"
                  : "border-indigo-300 text-indigo-600 hover:-translate-y-1 hover:border-indigo-500 dark:border-indigo-800 dark:text-indigo-400",
                disabled ? "cursor-not-allowed opacity-50 hover:translate-y-0" : "",
              ].join(" ")}
            >
              {card}
            </button>
          );
        })}
      </div>
    </section>
  );
}
