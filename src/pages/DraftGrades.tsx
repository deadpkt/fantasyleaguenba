import { useMemo, useState } from "react";
import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import type { CurrentDraftPick } from "@/types";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { Link, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import PlayerTile, { Face } from "@/components/league/PlayerTile";
import { useFans } from "@/lib/logos";
import { nbaCode, nbaSurface } from "@/lib/nba";
import "./season.css";

const gradeFor = (delta: number) => delta >= 0.1 ? "A+" : delta >= 0.06 ? "A" : delta >= 0.03 ? "A-" : delta >= 0.01 ? "B+" : delta >= -0.01 ? "B" : delta >= -0.04 ? "B-" : delta >= -0.08 ? "C+" : "C";

/** value: + = მოთამაშე დრაფტის ადგილზე უკეთესია (Steal), − = ადრე აიყვანეს (Reach) */
function Value({ v }: { v: number }) {
  if (Math.abs(v) < 4) return <span className="w-12 text-right text-sm text-muted-foreground tabular">≈</span>;
  return (
    <span className={cn("inline-flex w-12 items-center justify-end gap-1 text-sm font-semibold tabular", v > 0 ? "text-win" : "text-loss")}>
      {v > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {v > 0 ? `+${v}` : v}
    </span>
  );
}

type Pick = CurrentDraftPick & { value: number };
type TeamDraft = { team: string; picks: Pick[]; total: number; rank: number; grade: string };
const lastName = (n: string) => n.split(" ").slice(1).join(" ") || n;

/** დრაფტის დაფა: სვეტი = გუნდი, რიგი = რაუნდი */
function Board({ teams, proOf }: { teams: TeamDraft[]; proOf: (pid: number) => string | null }) {
  const order = [...teams].sort((a, b) => (a.picks[0]?.n ?? 0) - (b.picks[0]?.n ?? 0));
  const rounds = [...new Set(teams.flatMap((t) => t.picks.map((p) => p.round)))].sort((a, b) => a - b);
  return (
    <div className="board" role="region" aria-label="დრაფტის დაფა" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th aria-label="რაუნდი" />
            {order.map((t) => <th key={t.team}><span><TeamAvatar name={t.team} size={30} badge={false} /><span className="truncate">{clean(t.team)}</span></span></th>)}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round}>
              <th className="score">{round}</th>
              {order.map((t) => (
                <td key={t.team}>
                  {t.picks.filter((p) => p.round === round).map((p) => {
                    const pro = proOf(p.pid);
                    return (
                      <Link key={p.pid} to={`/player/${p.pid}`} className="board-pick" style={{ background: nbaSurface(pro ? nbaCode(pro) : null, 62) }} title={p.player}>
                        <span className="board-text"><small className="tabular">#{p.n}</small><b>{lastName(p.player)}</b></span>
                        <PlayerPhoto pid={p.pid} className="board-photo" />
                      </Link>
                    );
                  })}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TABS = [["grades", "შეფასებები"], ["board", "დაფა"]] as const;

export default function DraftGrades() {
  const data = useData();
  const [open, setOpen] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "board" ? "board" : "grades";
  const fan = useFans();
  const pros = useMemo(() => new Map([...data.managers.flatMap((m) => m.roster), ...(data.waivers ?? [])].map((p) => [p.pid, p.pro] as const)), [data.managers, data.waivers]);
  const proOf = (pid: number) => pros.get(pid) ?? null;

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

  const everyPick = rows.flatMap((r) => r.picks);
  const steals = [...everyPick].sort((a, b) => b.value - a.value).filter((p) => p.value >= 4).slice(0, 6);
  const reaches = [...everyPick].sort((a, b) => a.value - b.value).filter((p) => p.value <= -4).slice(0, 6);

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
        description="გუნდის შეფასება სეზონის პროგნოზს ეყრდნობა. გახსენი გუნდი, რომ ყველა პიკი ნახო."
      />
      <div role="tablist" className="studio-tabs mb-6 flex gap-1">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === "grades" ? {} : { tab: id }, { replace: true })} className={cn("text-sm", tab !== id && "text-muted-foreground hover:text-foreground")}>{label}</button>
        ))}
      </div>

      {tab === "board" ? <Board teams={rows} proOf={proOf} /> : (
        <>
          <div className="grid grid-cols-1 items-start gap-x-4 gap-y-5 md:grid-cols-2">
            {rows.map((r) => {
              const expanded = open === r.team;
              const diff = Math.round(r.total - leagueAvg);
              return (
                <article key={r.team} className={cn("dr-card bg-card", expanded && "md:col-span-2")}>
                  <button type="button" aria-expanded={expanded} aria-controls={`draft-picks-${r.rank}`} onClick={() => setOpen(expanded ? null : r.team)} style={{ background: nbaSurface(fan(r.team), 72) }}>
                    <span className="dr-info">
                      <span className="flex min-w-0 items-center gap-2.5"><TeamAvatar name={r.team} size={36} badge={false} /><span className="truncate font-semibold">{clean(r.team)}</span></span>
                      <span className="score dr-grade">{r.grade}</span>
                      <span className="text-xs text-white/85 tabular">#{r.rank}, პროგნოზი {fmt(Math.round(r.total))}</span>
                    </span>
                    <span className="dr-photos" aria-hidden>{r.picks.slice(0, 3).map((p) => <PlayerPhoto key={p.pid} pid={p.pid} />)}</span>
                  </button>
                  <div className="dr-foot">
                    <span className="min-w-0 flex-1 truncate">{r.picks.slice(0, 3).map((p) => lastName(p.player)).join(", ")}</span>
                    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">{expanded ? "დაკეცვა" : "ყველა პიკი"}<ChevronDown className={cn("h-4 w-4 transition-transform duration-300", expanded && "rotate-180")} /></span>
                  </div>
                  <div id={`draft-picks-${r.rank}`} className={cn("grid transition-[grid-template-rows] duration-300 ease-out", expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                    <div className="min-h-0 overflow-hidden" style={{ visibility: expanded ? "visible" : "hidden" }}>
                      <div className="border-t border-border p-4 sm:p-5">
                        <p className="mb-3 text-sm text-muted-foreground">ლიგის საშუალოსთან: <b className={diff >= 0 ? "text-win" : "text-loss"}>{diff > 0 ? "+" : ""}{fmt(diff)}</b> საპროგნოზო ქულა</p>
                        <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                          {r.picks.map((p) => (
                            <Link key={p.pid} to={`/player/${p.pid}`} className="dr-pick">
                              <span className="score w-9 shrink-0 text-muted-foreground">#{p.n}</span>
                              <Face pid={p.pid} pro={proOf(p.pid)} size={38} />
                              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.player}</span><span className="block text-xs text-muted-foreground tabular">რაუნდი {p.round}{p.projected > 0 && `, პროგნოზი ${fmt(p.projected)}`}</span></span>
                              <Value v={p.value} />
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {([["საუკეთესო პიკები", "პროგნოზით გაცილებით მაღლა დგანან, ვიდრე აირჩიეს.", steals], ["ნაადრევი პიკები", "უფრო ადრე აირჩიეს, ვიდრე პროგნოზით ეკუთვნოდათ.", reaches]] as const).map(([title, sub, list]) => list.length > 0 && (
            <section key={title} className="mt-12">
              <h2 className="text-xl font-bold tracking-tight">{title}</h2>
              <p className="mb-5 mt-1 text-sm text-muted-foreground">{sub}</p>
              <div className="tile-row">
                {list.map((p) => <PlayerTile key={p.pid} pid={p.pid} name={p.player} pro={proOf(p.pid)} owner={p.team} value={`${p.value > 0 ? "+" : ""}${p.value}`} label="ადგილი" note={`პიკი #${p.n}, რაუნდი ${p.round}`} />)}
              </div>
            </section>
          ))}
          <p className="mt-6 text-xs text-muted-foreground">შეფასება იცვლება ESPN-ის პროგნოზის განახლებისას.</p>
        </>
      )}
    </>
  );
}
