import { useMemo, useState } from "react";
import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";

const gradeColor = (g: string) => (g === "—" ? "--muted-foreground" : g.startsWith("A") ? "--gold" : g.startsWith("B") ? "--blue" : "--red");
const gradeFor = (delta: number) => delta >= 0.1 ? "A+" : delta >= 0.06 ? "A" : delta >= 0.03 ? "A-" : delta >= 0.01 ? "B+" : delta >= -0.01 ? "B" : delta >= -0.04 ? "B-" : delta >= -0.08 ? "C+" : "C";

/** value: + = მოთამაშე დრაფტის ადგილზე უკეთესია (Steal), − = ადრე აიყვანეს (Reach) */
function Value({ v }: { v: number }) {
  if (Math.abs(v) < 4) return <span className="w-12 text-right text-[11px] text-muted-foreground tabular">≈</span>;
  return (
    <span className={cn("inline-flex w-12 items-center justify-end gap-0.5 text-[11px] font-semibold tabular", v > 0 ? "text-win" : "text-loss")}>
      {v > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {v > 0 ? `+${v}` : v}
    </span>
  );
}

export default function DraftGrades() {
  const data = useData();
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const picks = data.current_draft ?? [];
    // პროგნოზის მიხედვით რეიტინგი ყველა დრაფტირებულ მოთამაშეში
    const byProj = [...picks].sort((a, b) => b.projected - a.projected);
    const projRank = new Map(byProj.map((p, i) => [p.pid, i + 1]));
    const grouped = new Map<string, (typeof picks[number] & { value: number })[]>();
    for (const p of picks) {
      const value = p.projected > 0 ? p.n - (projRank.get(p.pid) ?? p.n) : 0;
      grouped.set(p.team, [...(grouped.get(p.team) ?? []), { ...p, value }]);
    }
    const teams = [...grouped]
      .map(([team, ps]) => ({ team, picks: ps.sort((a, b) => a.n - b.n), total: ps.reduce((n, p) => n + p.projected, 0) }))
      .sort((a, b) => b.total - a.total);
    const average = teams.reduce((n, r) => n + r.total, 0) / Math.max(teams.length, 1);
    return teams.map((r, i) => ({ ...r, rank: i + 1, grade: r.total > 0 ? gradeFor((r.total - average) / Math.max(average, 1)) : "—" }));
  }, [data.current_draft]);
  const leagueAvg = rows.reduce((n, r) => n + r.total, 0) / Math.max(rows.length, 1);

  if (!rows.length) {
    return (
      <>
        <PageHeader title={`დრაფტი · ${data.current.label}`} />
        <p className="text-sm text-muted-foreground">შეფასებები დრაფტის შემდეგ გამოჩნდება.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`დრაფტი · ${data.current.label}`}
        description="გუნდის შეფასება სეზონის პროგნოზს ეყრდნობა. გახსენი ბარათი, რომ პიკები და მათი ღირებულება ნახო."
      />
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {rows.map((r, idx) => {
          const expanded = open === r.team;
          const diff = r.total - leagueAvg;
          const steal = [...r.picks].sort((a, b) => b.value - a.value)[0];
          const reach = [...r.picks].sort((a, b) => a.value - b.value)[0];
          return (
            <article
              key={r.team}
              className={cn("pass-in overflow-hidden rounded-2xl border bg-card transition-colors", expanded ? "border-white/25" : "border-white/[0.08] hover:border-white/20", expanded && "md:col-span-2")}
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <button
                type="button"
                className="group flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-white/[0.02] sm:p-5"
                aria-expanded={expanded}
                aria-controls={`draft-picks-${r.rank}`}
                onClick={() => setOpen(expanded ? null : r.team)}
              >
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl font-semibold" style={{ background: `hsl(var(${gradeColor(r.grade)}) / 0.14)`, color: `hsl(var(${gradeColor(r.grade)}))` }}>
                  {r.grade}
                </span>
                <TeamAvatar name={r.team} size={30} badge={false} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{clean(r.team)}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular">
                    <span>#{r.rank}</span><span aria-hidden="true">·</span><span>{fmt(Math.round(r.total))} პროგნოზი</span>
                  </div>
                </div>
                <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-500 ease-out", expanded && "rotate-180")} />
              </button>

              {/* პირველი 3 პიკი — ყოველთვის ჩანს */}
              <div className="flex gap-2 px-4 pb-4 sm:px-5">
                {r.picks.slice(0, 3).map((p) => (
                  <div key={p.pid} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.06] p-1.5">
                    <PlayerPhoto pid={p.pid} className="h-8 w-8 shrink-0 rounded-full bg-muted object-cover" />
                    <div className="min-w-0 text-xs">
                      <div className="truncate font-medium">{p.player.split(" ").slice(-1)[0]}</div>
                      <div className="text-muted-foreground">#{p.n}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* რბილად იხსნება */}
              <div id={`draft-picks-${r.rank}`} className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out", expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-4 border-t border-white/[0.07] bg-black/[0.08] px-4 py-4 sm:px-5">
                    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                        <div className={cn("text-lg font-semibold tabular", diff >= 0 ? "text-win" : "text-loss")}>
                          {diff >= 0 ? "+" : ""}
                          {fmt(Math.round(diff))}
                        </div>
                        <div className="text-[10px] text-muted-foreground">ლიგის საშუალოსთან სხვაობა</div>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                        <div className="truncate font-semibold">{steal && steal.value >= 4 ? steal.player.split(" ").slice(-1)[0] : "-"}</div>
                        <div className="text-[10px] text-muted-foreground">საუკეთესო პიკი <span className="text-win">(+)</span></div>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                        <div className="truncate font-semibold">{reach && reach.value <= -4 ? reach.player.split(" ").slice(-1)[0] : "-"}</div>
                        <div className="text-[10px] text-muted-foreground">ადრე არჩეული <span className="text-loss">(−)</span></div>
                      </div>
                    </dl>

                    <div className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
                      {r.picks.map((p, i) => (
                        <div
                          key={p.pid}
                          className={cn("flex min-w-0 items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 text-sm transition-colors hover:border-white/[0.06] hover:bg-white/[0.025]", expanded && "pick-row")}
                          style={{ animationDelay: `${120 + i * 35}ms` }}
                        >
                          <span className="w-12 shrink-0 font-mono text-[10px] text-muted-foreground">
                            R{p.round} · #{p.n}
                          </span>
                          <PlayerPhoto pid={p.pid} className="h-8 w-8 shrink-0 rounded-full bg-muted object-cover" />
                          <Link to={`/player/${p.pid}`} className="min-w-0 flex-1 truncate hover:underline">
                            {p.player}
                          </Link>
                          <span className="text-xs text-muted-foreground tabular">{p.projected > 0 ? fmt(p.projected) : "პროგნ. —"}</span>
                          <Value v={p.value} />
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">შეფასება იცვლება ESPN-ის პროგნოზის და რეალური შედეგების განახლებისას.</p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
