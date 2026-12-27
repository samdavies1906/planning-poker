import { cardValue } from "@/lib/decks";
import type { Role } from "@/lib/roles";
import { RoleBadge } from "./roles-ui";
import type { Participant } from "./use-room";

function summarize(votes: string[]) {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v, (counts.get(v) ?? 0) + 1);
  const distribution = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const numeric = votes.map(cardValue).filter((n): n is number => n !== null);
  const average = numeric.length ? numeric.reduce((a, b) => a + b, 0) / numeric.length : null;
  return { distribution, average, consensus: counts.size === 1 };
}

const fmt = (n: number | null) => (n === null ? "—" : String(Number(n.toFixed(1))));

/** After a reveal: each role's average and spread, plus the total of the averages. */
export function Results({ voters, roles }: { voters: Participant[]; roles: Role[] }) {
  const byRole = roles
    .map((role) => {
      const votes = voters.flatMap((p) => (p.role === role.id && p.vote !== null ? [p.vote] : []));
      return { role, votes, ...summarize(votes) };
    })
    .filter((r) => r.votes.length > 0);
  if (byRole.length === 0) return null;

  // Total effort = sum of each role's average (e.g. Dev + QA). Non-numeric
  // decks like T-shirt sizes have no average, and so no total.
  const total = byRole.some((r) => r.average === null)
    ? null
    : byRole.reduce((sum, r) => sum + (r.average ?? 0), 0);

  // With more than two roles, each role gets one compact row so the panel stays short
  // enough to sit beside the table; one or two roles get the roomier blocks.
  const compact = byRole.length > 2;

  return (
    <div
      data-ui="panel"
      className={`w-full max-w-xl rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${compact ? "p-4" : "p-5"}`}
    >
      <div
        className={`flex items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 ${compact ? "mb-2 pb-2" : "mb-5 pb-4"}`}
      >
        <div className="shrink-0">
          <p className="text-sm text-zinc-500">Total points</p>
          <p data-ui="total" className="text-4xl font-bold">{fmt(total)}</p>
        </div>
        {compact ? (
          <p className="text-right text-sm text-zinc-500">Sum of {byRole.length} role averages</p>
        ) : (
          <p className="text-right text-sm text-zinc-500">
            {byRole.map((r) => `${r.role.label} ${fmt(r.average)}`).join(" + ")}
          </p>
        )}
      </div>
      {compact ? (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {byRole.map((r) => (
            <li key={r.role.id} className="flex items-center gap-3 py-1 text-sm">
              <span className="flex w-36 shrink-0 items-center gap-1">
                <RoleBadge roles={roles} role={r.role.id} />
                {r.consensus && r.votes.length > 1 && <span title="Consensus">🎉</span>}
              </span>
              <span className="min-w-0 flex-1 truncate text-zinc-500" title="Votes: card × count">
                {r.distribution.map(([card, count]) => `${card}×${count}`).join("  ")}
              </span>
              <span className="shrink-0 text-right">
                <span className="text-lg font-bold">{fmt(r.average)}</span>{" "}
                <span className="text-xs text-zinc-500">
                  {r.votes.length} vote{r.votes.length === 1 ? "" : "s"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {byRole.map((r) => {
            const max = r.distribution[0][1];
            return (
              <section key={r.role.id}>
                <div className="mb-3 flex items-center justify-between">
                  <RoleBadge roles={roles} role={r.role.id} large />
                  {r.consensus && r.votes.length > 1 && (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">🎉 Consensus</span>
                  )}
                </div>
                <p className="mb-3">
                  <span className="text-2xl font-bold">{fmt(r.average)}</span>{" "}
                  <span className="text-sm text-zinc-500">
                    avg of {r.votes.length} vote{r.votes.length === 1 ? "" : "s"}
                  </span>
                </p>
                <ul className="space-y-1.5">
                  {r.distribution.map(([card, count]) => (
                    <li key={card} className="flex items-center gap-2 text-sm">
                      <span className="w-7 text-right font-semibold">{card}</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <span
                          data-ui="bar"
                          className="block h-full rounded-full bg-indigo-500"
                          style={{ width: `${(count / max) * 100}%` }}
                        />
                      </span>
                      <span className="w-4 text-zinc-500">{count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
