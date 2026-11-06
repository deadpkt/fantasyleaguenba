import { useMemo, useState } from "react";
import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";

const GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C"];
const gradeColor = (g: string) => (g.startsWith("A") ? "--gold" : g.startsWith("B") ? "--blue" : "--red");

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
    return [...grouped]
      .map(([team, ps]) => ({ team, picks: ps.sort((a, b) => a.n - b.n), total: ps.reduce((n, p) => n + p.projected, 0) }))
      .sort((a, b) => b.total - a.total)
      .map((r, i) => ({ ...r, rank: i + 1, grade: GRADES[Math.min(i, GRADES.length - 1)] }));
  }, [data.current_draft]);
  const leagueAvg = rows.reduce((n, r) => n + r.total, 0) / Math.max(rows.length, 1);

  if (!rows.length) {
    return (
      <>
        <PageHeader title={`Draft Grades · ${data.current.label}`} />
        <p className="text-sm text-muted-foreground">შეფასებები დრაფტის შემდეგ გამოჩნდება.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Draft Grades · ${data.current.label}`}
        description="დააჭირე გუნდს და ნახე მთელი დრაფტი. შეფასება ეფუძნება ESPN-ის სეზონის პროგნოზს. მწვანე ისარი: მოთამაშე თავის პიკზე უკეთესია (Steal), წითელი: ადრე აიყვანეს (Reach)."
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
                className="group flex w-full items-center gap-3 p-4 text-left sm:p-5"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : r.team)}
              >
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl font-semibold" style={{ background: `hsl(var(${gradeColor(r.grade)}) / 0.14)`, color: `hsl(var(${gradeColor(r.grade)}))` }}>
                  {r.grade}
                </span>
                <TeamAvatar name={r.team} size={30} badge={false} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{clean(r.team)}</div>
                  <div className="text-xs text-muted-foreground tabular">
                    #{r.rank} ლიგაში · {fmt(Math.round(r.total))} ქულა სეზონზე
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
              <div className={cn("grid transition-[grid-template-rows,opacity] duration-500 ease-out", expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-4 border-t border-white/10 px-4 py-4 sm:px-5">
                    <dl className="grid grid-cols-3">
                      <div>
                        <div className={cn("font-semibold tabular", diff >= 0 ? "text-win" : "text-loss")}>
                          {diff >= 0 ? "+" : ""}
                          {fmt(Math.round(diff))}
                        </div>
                        <div className="text-[10px] text-muted-foreground">ლიგის საშუალოსთან</div>
                      </div>
                      <div className="border-l border-white/[0.08] pl-3">
                        <div className="truncate font-semibold">{steal && steal.value >= 4 ? steal.player.split(" ").slice(-1)[0] : "-"}</div>
                        <div className="text-[10px] text-muted-foreground">საუკეთესო Steal</div>
                      </div>
                      <div className="border-l border-white/[0.08] pl-3">
                        <div className="truncate font-semibold">{reach && reach.value <= -4 ? reach.player.split(" ").slice(-1)[0] : "-"}</div>
                        <div className="text-[10px] text-muted-foreground">ყველაზე დიდი Reach</div>
                      </div>
                    </dl>

                    <div className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
                      {r.picks.map((p, i) => (
                        <div
                          key={p.pid}
                          className={cn("flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-sm", expanded && "pick-row")}
                          style={{ animationDelay: `${120 + i * 35}ms` }}
                        >
                          <span className="w-12 shrink-0 font-mono text-[10px] text-muted-foreground">
                            R{p.round} · #{p.n}
                          </span>
                          <PlayerPhoto pid={p.pid} className="h-8 w-8 shrink-0 rounded-full bg-muted object-cover" />
                          <Link to={`/player/${p.pid}`} className="min-w-0 flex-1 truncate hover:underline">
                            {p.player}
                          </Link>
                          <span className="text-xs text-muted-foreground tabular">{p.projected > 0 ? fmt(p.projected) : "გუნდში აღარაა"}</span>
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
