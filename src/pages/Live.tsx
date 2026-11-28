import "./live.css";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowUpRight, BarChart3, CalendarDays, RefreshCw, Swords } from "lucide-react";
import type { DayPlayer, DayTeam, LiveData, LivePlayer, LiveTeam, StatLine } from "@/types";
import { useApi } from "@/lib/useApi";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { winProb } from "@/lib/season";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";
import { normalizeLive } from "@/lib/normalize";
import { DayPicker, useDay } from "@/components/league/DayResults";

type BoxView = "today" | "week" | "day";
type ScoreMode = "box" | "breakdown";
type BoxRow = { name: string; pid: number; slot: string; pro: string; opp: string | null; status: string; tip: string | null; injury: string | null; score: number; line: StatLine | null };
const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const time = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" }) : "";
const STAT_COLS: [keyof StatLine, string][] = [["MIN", "MIN"], ["PTS", "PTS"], ["REB", "REB"], ["AST", "AST"], ["STL", "STL"], ["BLK", "BLK"], ["3PM", "3PM"], ["TO", "TO"]];

function teamRows(team: LiveTeam, view: BoxView): BoxRow[] {
  return [...team.starters, ...team.bench].map((p: LivePlayer) => ({
    name: p.name, pid: p.pid, slot: p.slot, pro: p.pro, opp: p.opp, status: p.status, tip: p.tip, injury: p.injury,
    score: view === "week" ? p.points : p.today, line: view === "week" ? p.week_line : p.today_line,
  }));
}
function dayRows(team: DayTeam): BoxRow[] {
  return team.players.map((p: DayPlayer) => ({ name: p.name, pid: p.pid, slot: p.slot, pro: p.pro ?? "", opp: p.opp, status: p.status, tip: p.tip, injury: p.injury, score: p.points, line: p.line }));
}
function statusText(row: BoxRow, view: BoxView) {
  if (row.injury) return row.injury === "DAY_TO_DAY" ? "DTD" : row.injury.replace(/_/g, " ");
  if (row.status === "live") return "LIVE";
  if (row.status === "final") return "დასრულდა";
  if (row.status === "upcoming") return row.tip ? time(row.tip) : "მალე";
  return view === "week" ? "კვირის ჯამი" : "—";
}

function BoxTable({ rows, view }: { rows: BoxRow[]; view: BoxView }) {
  const sorted = [...rows].sort((a, b) => Number(b.status === "live") - Number(a.status === "live") || b.score - a.score);
  return <div className="live-table-scroll"><table className="live-box-table">
    <thead><tr><th className="player-cell">PLAYER</th><th>SLOT</th><th>OPP</th><th>STATUS</th>{STAT_COLS.map(([, label]) => <th key={label}>{label}</th>)}<th className="fpts-cell">FPTS</th></tr></thead>
    <tbody>{sorted.map((p) => <tr key={`${p.pid}-${p.slot}`} className={cn((p.slot === "BE" || p.slot === "IR") && "bench-row", p.status === "live" && "playing-row")}>
      <td className="player-cell"><Link className="live-box-player" to={`/player/${p.pid}`}><PlayerPhoto pid={p.pid} className="h-12 w-12 shrink-0 rounded-full bg-muted object-cover" /><span className="min-w-0"><b className="block truncate">{p.name}</b><small>{p.pro}{p.opp ? ` · vs ${p.opp}` : ""}</small></span></Link></td>
      <td data-label="SLOT"><span className="live-slot">{p.slot}</span></td><td data-label="OPP">{p.opp ?? "—"}</td><td data-label="STATUS"><span className={cn("live-status", p.status === "live" && "status-live", p.status === "final" && "status-final", p.injury && "status-out")}>{statusText(p, view)}</span></td>
      {STAT_COLS.map(([key, label]) => <td key={key} data-label={label} className="tabular">{p.line ? pts(p.line[key]) : "—"}</td>)}
      <td data-label="FPTS" className="fpts-cell tabular">{pts(p.score)}</td>
    </tr>)}</tbody>
  </table>{rows.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">ამ მონაკვეთში მოთამაშეების მონაცემები არ არის.</p>}</div>;
}

function TeamBox({ team, opponent, rows, view, score, side, onSwitch }: { team: LiveTeam; opponent: LiveTeam; rows: BoxRow[]; view: BoxView; score?: number; side: 0 | 1; onSwitch: () => void }) {
  const total = score ?? (view === "week" ? team.score : view === "today" ? team.today : rows.reduce((n, p) => n + p.score, 0));
  const liveCount = rows.filter((p) => p.status === "live").length;
  return <section className={cn("live-team-box", side === 0 ? "team-away" : "team-home")}>
    <div className="live-team-box-head">
      <TeamAvatar name={team.name} size={32} badge={false} />
      <span className="min-w-0 flex-1"><b className="block truncate">{clean(team.name)}</b><small>{liveCount ? `${liveCount} მოთამაშე LIVE` : `${rows.length} მოთამაშე`}</small></span>
      <strong className="tabular">{pts(total)}</strong>
      <Button type="button" variant="outline" size="sm" className="live-opponent-switch" onClick={onSwitch} title={`${clean(opponent.name)}-ის სტატისტიკის ნახვა`}><ArrowLeftRight className="h-3.5 w-3.5" /><TeamAvatar name={opponent.name} size={21} badge={false} /><span>{clean(opponent.name)}</span></Button>
    </div>
    <BoxTable rows={rows} view={view} />
  </section>;
}

function Breakdown({ away, home, view, awayRows, homeRows }: { away: LiveTeam; home: LiveTeam; view: BoxView; awayRows: BoxRow[]; homeRows: BoxRow[] }) {
  const stats: [keyof StatLine, string][] = [["PTS", "ქულები"], ["REB", "მოხსნები"], ["AST", "ასისტები"], ["STL", "ჩაჭრები"], ["BLK", "ბლოკები"], ["3PM", "სამქულიანები"], ["TO", "დაკარგვები"]];
  const total = (rows: BoxRow[], key: keyof StatLine) => rows.filter((r) => r.slot !== "BE" && r.slot !== "IR").reduce((n, r) => n + (r.line?.[key] ?? 0), 0);
  return <div className="live-breakdown">
    <div className="live-breakdown-teams"><span>{clean(away.name)}</span><span>Team stats · {view === "week" ? "კვირა" : "დღეს"}</span><span>{clean(home.name)}</span></div>
    {stats.map(([key, label]) => { const a = total(awayRows, key), h = total(homeRows, key), max = Math.max(a, h, 1); return <div className="live-breakdown-row" key={key}>
      <strong className="tabular">{pts(a)}</strong><div className="live-breakdown-stat"><span>{label}</span><div><i style={{ width: `${a / max * 50}%` }} /><i style={{ width: `${h / max * 50}%` }} /></div></div><strong className="tabular">{pts(h)}</strong>
    </div>; })}
  </div>;
}

export default function Live() {
  const { state, reload } = useApi<LiveData>("/api/live", 30_000);
  const data = state.status === "ready" ? normalizeLive(state.data) : null;
  const matchups = data?.matchups ?? [];
  const [selected, setSelected] = useState(0);
  const [view, setView] = useState<BoxView>("today");
  const [mode, setMode] = useState<ScoreMode>("box");
  const [activeTeam, setActiveTeam] = useState<0 | 1>(0);
  const [dayOverride, setDayOverride] = useState<number | null>(null);
  useEffect(() => { if (selected >= matchups.length) setSelected(0); }, [selected, matchups.length]);
  const matchup = matchups[selected];
  const currentSp = dayOverride ?? data?.days?.find((d) => d.today)?.sp ?? data?.today ?? null;
  const { data: dayData, loading: dayLoading, error: dayError } = useDay(view === "day" ? currentSp : null);
  const dayMatch = useMemo(() => {
    if (!dayData || !matchup) return null;
    return dayData.matchups.find(({ away, home }) => [away.tid, home.tid].some((tid) => tid != null && (tid === matchup.away.tid || tid === matchup.home.tid))) ?? null;
  }, [dayData, matchup]);

  const activePlayers = matchups.reduce((n, m) => n + [...m.away.starters, ...m.home.starters].filter((p) => p.status === "live").length, 0);
  const selectedLivePlayers = matchup ? [...matchup.away.starters, ...matchup.home.starters].filter((p) => p.status === "live").length : 0;
  const awayWin = matchup ? matchup.away.win ?? winProb(matchup.away, matchup.home) : 0.5;
  const homeWin = 1 - awayWin;
  const awayRows = view === "day" && dayMatch ? dayRows(dayMatch.away) : matchup ? teamRows(matchup.away, view === "week" ? "week" : "today") : [];
  const homeRows = view === "day" && dayMatch ? dayRows(dayMatch.home) : matchup ? teamRows(matchup.home, view === "week" ? "week" : "today") : [];
  const playerStatus = (team: LiveTeam) => {
    const active = team.starters;
    const live = active.filter((p) => p.status === "live").length;
    const upcoming = active.filter((p) => p.status === "upcoming").length;
    const injured = active.filter((p) => Boolean(p.injury)).length;
    const parts = [live > 0 && `${live} LIVE`, upcoming > 0 && `${upcoming} შემდეგი`, injured > 0 && `${injured} ტრავმა`].filter(Boolean);
    return parts.length ? parts.join(" · ") : "ახლა არავინ თამაშობს";
  };

  return <div className="live-page pb-8">
    <PageHeader title="Live" description={data ? `კვირა ${data.period} · ${matchups.length} matchup · ${activePlayers} მოთამაშე თამაშობს` : "Fantasy მატჩების live ანგარიში და box score"}>
      <div className="flex items-center gap-3">{data && <Updated at={data.updated} />}<Button variant="outline" size="icon" onClick={reload} className="h-8 w-8 rounded-full bg-transparent" aria-label="განახლება"><RefreshCw className="h-3.5 w-3.5" /></Button></div>
    </PageHeader>
    {state.status === "loading" && <div className="grid gap-4"><Skeleton className="h-32" /><Skeleton className="h-72" /></div>}
    {state.status === "error" && <p className="text-sm text-loss">ვერ ჩაიტვირთა: {state.message}</p>}
    {data && <>
      {!data.drafted && <p className="mb-4 rounded-lg border border-dashed border-white/15 p-3 text-sm text-muted-foreground">დრაფტი ჯერ არ ჩატარებულა. matchup-ები დრაფტის შემდეგ გამოჩნდება.</p>}
      <Card className="live-scoreboard" aria-label="კვირის matchup-ები">
        <CardHeader className="live-scoreboard-top flex-row space-y-0"><div className="live-scoreboard-heading"><span className="live-scoreboard-icon"><CalendarDays className="h-4 w-4" /></span><span><CardTitle className="live-scoreboard-title">კვირის მატჩები</CardTitle><span className="live-scoreboard-subtitle">კვირა {data.period} <i /> აირჩიე დაპირისპირება</span></span></div><Badge variant="secondary" className="live-section-count">{matchups.length} მატჩი</Badge></CardHeader>
        <CardContent className="live-matchup-rail p-2.5" role="tablist" aria-label="აირჩიე matchup">
          {matchups.map((m, i) => <button key={`${m.away.tid}-${m.home.tid}-${i}`} type="button" role="tab" aria-selected={selected === i} onClick={() => { setSelected(i); setActiveTeam(0); }} className={cn("live-rail-matchup", selected === i && "is-selected")}>
            {[m.away, m.home].map((t, j) => <span key={`${t.name}-${j}`} className={cn("live-rail-team", t.score > (j === 0 ? m.home.score : m.away.score) && "is-leading")}><TeamAvatar name={t.name} size={24} badge={false} /><b className="truncate">{clean(t.name)}</b><strong className="tabular">{pts(t.score)}</strong></span>)}
          </button>)}
        </CardContent>
      </Card>
      {matchup && <>
        <Card className="live-matchup-summary">
          <CardHeader className="live-summary-top flex-row space-y-0"><CardTitle><Swords className="h-3.5 w-3.5" /> MATCHUP {selected + 1} · WEEK {data.period}</CardTitle><Badge variant={selectedLivePlayers > 0 ? "loss" : "secondary"} className="live-summary-state"><i />{selectedLivePlayers > 0 ? "LIVE SCORING" : "FANTASY BOX SCORE"}</Badge></CardHeader>
          <CardContent className="live-summary-content p-0">
          <div className="live-summary-score">
            <div className="live-summary-team"><TeamAvatar name={matchup.away.name} size={56} badge={false} /><span><b>{clean(matchup.away.name)}</b><small>{matchup.away.games_left ?? 0} თამაში დარჩა</small><small className="live-summary-status">{playerStatus(matchup.away)}</small></span></div>
            <div className="live-summary-number"><strong>{pts(matchup.away.score)}</strong><span>—</span><strong>{pts(matchup.home.score)}</strong></div>
            <div className="live-summary-team is-home"><TeamAvatar name={matchup.home.name} size={56} badge={false} /><span><b>{clean(matchup.home.name)}</b><small>{matchup.home.games_left ?? 0} თამაში დარჩა</small><small className="live-summary-status">{playerStatus(matchup.home)}</small></span></div>
          </div>
          <div className="live-winbar"><div className="live-win-track" role="img" aria-label={`${clean(matchup.away.name)} ${Math.round(awayWin * 100)} პროცენტი, ${clean(matchup.home.name)} ${Math.round(homeWin * 100)} პროცენტი`}><span style={{ width: `${Math.round(awayWin * 100)}%` }} /><i style={{ width: `${Math.round(homeWin * 100)}%` }} /></div><div className="live-winlabels"><b>{Math.round(awayWin * 100)}% შანსი</b><span>მოგების პროგნოზი</span><b>{Math.round(homeWin * 100)}% შანსი</b></div><p className="live-prob-note">მიმდინარე ქულა · დარჩენილი მოთამაშეები · კვირის პროგნოზი</p></div>
          <div className="live-summary-proj"><span><small>კვირის პროგნოზი</small><b>{matchup.away.projected == null ? "—" : pts(matchup.away.projected)} <i>vs</i> {matchup.home.projected == null ? "—" : pts(matchup.home.projected)}</b></span><span><small>დღეს მოპოვებული</small><b>{pts(matchup.away.today)} <i>vs</i> {pts(matchup.home.today)}</b></span><span><small>სულ დარჩენილი თამაში</small><b>{(matchup.away.games_left ?? 0) + (matchup.home.games_left ?? 0)}</b></span></div>
          </CardContent>
        </Card>
        <Card className="live-boxscore-panel">
          <CardHeader className="live-boxscore-toolbar flex-row space-y-0 p-0">
            <div className="live-boxscore-title"><BarChart3 className="h-4 w-4" /><span><b>Box Score</b><small>მოთამაშეების დეტალური სტატისტიკა</small></span></div>
            <Tabs className="live-mode-control" value={mode} onValueChange={(value) => setMode(value as ScoreMode)}><TabsList className="live-mode-tabs"><TabsTrigger value="box">Box Score</TabsTrigger><TabsTrigger value="breakdown">Scoring Breakdown</TabsTrigger></TabsList></Tabs>
          </CardHeader>
          <CardContent className="p-0">
          <div className="live-boxscore-controls">
            <Tabs className="live-view-control" value={view} onValueChange={(value) => setView(value as BoxView)}><TabsList className="live-view-tabs"><TabsTrigger value="today">დღეს</TabsTrigger><TabsTrigger value="week">კვირის ჯამი</TabsTrigger><TabsTrigger value="day"><CalendarDays className="h-3.5 w-3.5" /> დღე</TabsTrigger></TabsList></Tabs>
          </div>
          {view === "day" && dayData && <div className="live-day-picker"><DayPicker data={dayData} onChange={setDayOverride} /></div>}
          {view === "day" && dayLoading && !dayData && <Skeleton className="mx-4 h-14" />}
          {view === "day" && dayError && !dayData && <p className="px-5 py-4 text-sm text-loss">დღის მონაცემები ვერ ჩაიტვირთა: {dayError}</p>}
          {view === "day" && dayData && !dayMatch ? <p className="px-5 py-4 text-sm text-muted-foreground">არჩეულ გუნდებს ამ დღეს matchup არ ჰქონიათ.</p> : view === "day" && !dayData ? <Skeleton className="m-4 h-48" /> : mode === "box" ? <TeamBox team={activeTeam === 0 ? matchup.away : matchup.home} opponent={activeTeam === 0 ? matchup.home : matchup.away} rows={activeTeam === 0 ? awayRows : homeRows} view={view} score={view === "day" && dayMatch ? (activeTeam === 0 ? dayMatch.away.total : dayMatch.home.total) : undefined} side={activeTeam} onSwitch={() => setActiveTeam(activeTeam === 0 ? 1 : 0)} /> : <Breakdown away={matchup.away} home={matchup.home} view={view} awayRows={awayRows} homeRows={homeRows} />}
          </CardContent>
        </Card>
      </>}
      <Link to="/stats" className="live-bottom-link">სრული ლიგის სტატისტიკა <ArrowUpRight className="h-4 w-4" /></Link>
    </>}
  </div>;
}
