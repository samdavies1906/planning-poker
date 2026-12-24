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
    <div data-ui="seat" className="group relative flex w-20 flex-col items-center gap-1.5">
      {onKick && <KickButton name={player.name} onKick={onKick} />}
      <div
        data-ui="card"
        data-state={faceUp ? "up" : player.voted ? "down" : revealed ? "none" : "empty"}
        data-value={faceUp ? (player.vote ?? undefined) : undefined}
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

/** A spectator: a little ghost floating beside the table. */
export function SpectatorGhost({
  player,
  index,
  isMe,
  isHost,
  onKick,
}: {
  player: Participant;
  index: number;
  isMe: boolean;
  isHost: boolean;
  onKick?: () => void;
}) {
  return (
    <div data-ui="ghost" className="group relative flex w-16 flex-col items-center gap-1">
      {onKick && <KickButton name={player.name} onKick={onKick} />}
      <svg
        viewBox="0 0 40 46"
        aria-hidden
        className={`h-11 w-10 animate-ghost-float drop-shadow-sm motion-reduce:animate-none ${
          player.online ? "" : "opacity-40"
        }`}
        // Stagger the ghosts so they don't bob in unison
        style={{ animationDelay: `${(index * -0.7) % 3.4}s` }}
      >
        <path
          d="M20 2C10.6 2 4 9.2 4 18.5V44l5.3-4.2 5.4 4.2 5.3-4.2 5.3 4.2 5.4-4.2L36 44V18.5C36 9.2 29.4 2 20 2Z"
          className="fill-white stroke-zinc-300 dark:fill-zinc-200 dark:stroke-zinc-400"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <ellipse cx="14.5" cy="19" rx="2.6" ry="3.4" className="fill-zinc-800" />
        <ellipse cx="25.5" cy="19" rx="2.6" ry="3.4" className="fill-zinc-800" />
        <ellipse cx="20" cy="27" rx="2.2" ry="1.6" className="fill-zinc-800/70" />
      </svg>
      <span
        className={`max-w-full truncate text-xs ${isMe ? "font-semibold" : ""} ${
          player.online ? "text-zinc-500" : "text-zinc-400"
        }`}
        title={`${player.name} (spectating)${isHost ? ", host" : ""}${player.online ? "" : ", away"}`}
      >
        {isHost && "👑 "}
        {player.name}
      </span>
    </div>
  );
}

/** The host's × for removing a player; shown on hover (always on touch screens). */
function KickButton({ name, onKick }: { name: string; onKick: () => void }) {
  return (
    <button
      onClick={onKick}
      aria-label={`Remove ${name}`}
      title={`Remove ${name}`}
      className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-300 bg-white text-sm text-zinc-500 shadow-sm transition hover:border-red-400 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:border-zinc-700 dark:bg-zinc-900"
    >
      ×
    </button>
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
    <section data-ui="hand" className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-[var(--background)]/90 px-4 pt-4 pb-6 backdrop-blur dark:border-zinc-800">
      <p className="mb-3 text-center text-sm text-zinc-500">
        {disabled ? "Start a new round to vote again" : "Pick your card"}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {cards.map((card) => {
          const isSelected = selected === card;
          return (
            <button
              key={card}
              data-ui="hand-card"
              data-value={card}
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
