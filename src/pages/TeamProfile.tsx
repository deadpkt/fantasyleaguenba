import { useEffect, useState, type ReactNode } from "react";
import "./player.css";
import { Link, Navigate, useParams } from "react-router-dom";
import { Activity, ArrowLeftRight, Award, BarChart3, CalendarRange, Crown, Lock, Shirt, Swords, TrendingUp } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt, plain } from "@/lib/format";
import { espnImage } from "@/lib/logos";
import { NBA, nbaLogo, nbaSurface, nbaTint } from "@/lib/nba";
import { cn } from "@/lib/utils";
import { injuryLabel, isOut } from "@/lib/injury";
import { useTradeBlock } from "@/components/league/TradeBlock";
import { projectedWin } from "@/lib/season";
import { achievements, type Achievement } from "@/lib/badges";
import { LORE, type Lore } from "@/data/lore";
import Connections from "@/components/league/Connections";
import type { Manager } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import { CountUp } from "@/components/league/CountUp";

const same = (a: string, b: string) => plain(a) === plain(b);

function Photo({ m, size }: { m: Manager; size: number }) {
  const [broken, setBroken] = useState(false);
  if (!m.logo || broken) return <TeamAvatar name={m.team} size={size} badge={false} className="[&>*:first-child]:rounded-2xl" />;
  return (
    <img
      src={espnImage(m.logo)}
      alt={clean(m.team)}
      onError={() => setBroken(true)}
      className="rounded-2xl object-cover"
      style={{ width: size, height: size }}
    />
  );
}

function Section({ icon, title, sub, children, className }: { icon: ReactNode; title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="text-muted-foreground">{icon}</span> {title}
        </CardTitle>
        {sub && <CardDescription>{sub}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const TIER: Record<Achievement["tier"], string> = {
  gold: "var(--gold)",
  red: "var(--red)",
  blue: "var(--blue)",
  win: "var(--win)",
  fun: "200 80% 70%",
};

/** ბეჯი: მიღებული — ფერადი, დანარჩენი — ჩაკეტილი */
function BadgeTile({ b, i }: { b: Achievement; i: number }) {
  return (
    <div
      title={b.desc}
      className={cn(
        "badge-in group/b relative flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-all duration-300",
        b.earned ? "border-[hsl(var(--c)/0.3)] bg-white/[0.03] hover:border-[hsl(var(--c)/0.6)]" : "border-white/[0.06] bg-transparent",
      )}
      style={{ ["--c" as string]: TIER[b.tier], animationDelay: `${i * 45}ms` }}
    >
      <span className={cn("text-3xl", !b.earned && "opacity-25 grayscale")}>
        {b.icon}
      </span>
      <span className={cn("text-xs font-medium leading-tight", !b.earned && "text-muted-foreground/60")}>{b.name}</span>
      <span className="text-[11px] leading-tight text-muted-foreground">{b.desc}</span>
      {!b.earned && <Lock className="absolute right-2 top-2 h-3 w-3 text-muted-foreground/40" />}
    </div>
  );
}

/** გუნდის ისტორია და წარმოსახვითი ფანბეისი */
function Story({ lore, c1, left, right }: { lore: Lore; c1: string; left?: ReactNode; right?: ReactNode }) {
  const rows: [string, string][] = [
    ["სიმღერა", lore.fans.chant],
    ["მასკოტი", lore.fans.mascot],
    ["არენა", lore.fans.arena],
    ["მთავარი მეტოქე", lore.fans.rival],
    ["რიტუალი", lore.fans.ritual],
  ];
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div className="space-y-6">
        <Card className="overflow-hidden">
          <div className="absolute inset-y-0 left-0 w-0.5" style={{ background: c1 }} />
          <CardContent className="space-y-4 p-5 sm:p-7">
            <div className="text-xs text-muted-foreground">ისტორია</div>
            <p className="leading-relaxed text-muted-foreground">{lore.story}</p>
          </CardContent>
        </Card>
        {left}
      </div>
      <div className="space-y-6">
        <Card className="overflow-hidden">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div>
              <div className="text-xs text-muted-foreground">ფანბეისი</div>
              <div className="mt-1 text-2xl font-bold tracking-tight">{lore.fans.name}</div>
              <div className="mt-0.5 text-sm text-muted-foreground">{lore.fans.size}</div>
            </div>
            <p className="text-sm text-muted-foreground">{lore.fans.vibe}</p>
            <dl className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
              {rows.map(([label, text]) => (
                <div key={label} className="grid grid-cols-[120px_1fr] gap-3 py-2.5 text-sm">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[11px] text-muted-foreground/70">* გამოგონილია, გასართობად.</p>
          </CardContent>
        </Card>
        {right}
      </div>
    </div>
  );
}

type Tab = "overview" | "story" | "rivals" | "badges";
type RosterFilter = "all" | "active" | "bench" | "injured";
const TABS: [Tab, string][] = [
  ["overview", "მიმოხილვა"],
  ["story", "ისტორია"],
  ["rivals", "მეტოქეები"],
  ["badges", "მიღწევები"],
];

/** გუნდის სეზონის სტატისტიკა (ESPN-ის ცხრილიდან) */
const ROSTER_STATS = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "TO", "FG%", "FT%"];
const TEAM_STATS = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "TO"];

export default function TeamProfile() {
  const { tid } = useParams();
  const data = useData();
  const [tab, setTab] = useState<Tab>("overview");
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>("all");
  const tradeBlock = useTradeBlock();
  useEffect(() => { setTab("overview"); setRosterFilter("all"); }, [tid]);
  const m = data.managers.find((x) => String(x.tid) === tid);
  if (!m) return <Navigate to="/managers" replace />;

  const nba = m.fan ? NBA[m.fan] : undefined;
  const c1 = nbaTint(m.fan);
  const row = (data.current.table ?? []).find((r) => r.tid === m.tid);
  const rank = row?.seed || data.current.standings.findIndex((t) => same(t.name, m.team)) + 1;
  const cur = row ?? data.current.standings.find((t) => same(t.name, m.team));
  const at = data.alltime.find((r) => same(r.team, m.team));

  // კვირების გრაფიკი: მიმდინარე სეზონი (თუ კვირები უკვე დასრულდა), თორემ ბოლო დასრულებული
  const curGames = data.current.schedule.filter((g) => g.done && (same(g.h, m.team) || same(g.a, m.team))).sort((a, b) => a.p - b.p);
  const lastDone = data.seasons.find((s) => s.complete);
  const last = curGames.length ? { label: data.current.label } : lastDone;
  const weekly = lastDone?.weekly.teams.find((t) => m.seasons.some((s) => s.season === lastDone.label && same(s.team, t.name)) || same(t.name, m.team));
  const cells: ([number, 0 | 1 | 2] | null)[] = curGames.length
    ? curGames.map((g) => {
        const mine = same(g.h, m.team) ? g.hs : g.as;
        const opp = same(g.h, m.team) ? g.as : g.hs;
        return [mine, mine > opp ? 1 : mine < opp ? 0 : 2];
      })
    : (weekly?.scores ?? []);
  const vals = cells.map((c) => (c ? c[0] : 0));
  const max = Math.max(1, ...vals);
  const min = Math.min(...vals.filter(Boolean), max);

  // H2H
  const { teams, cells: h2h } = data.h2h;
  const me = teams.findIndex((t) => same(t, m.team) || m.seasons.some((x) => same(x.team, t)));
  const rivals =
    me >= 0
      ? teams
          .map((t, j) => ({ team: t, w: h2h[me][j][0], l: h2h[me][j][1] }))
          .filter((r, j) => j !== me && r.w + r.l > 0)
          .sort((a, b) => b.w - b.l - (a.w - a.l))
      : [];

  // ტრეიდები ამ სეზონში
  const trades = (data.trades?.current ?? []).filter((t) => t.sides.some((s) => same(s.team, m.team) || (s.to != null && same(s.to, m.team))));
  const moves = (data.activity ?? []).filter((a) => a.tid === m.tid || a.sides?.some((s) => same(s.team, m.team))).slice(0, 8);
  const badges = achievements(data, m);
  const earned = badges.filter((b) => b.earned).length;

  // ამ კვირის მატჩი
  const week = data.projections?.week ?? data.current.week;
  const game = data.current.schedule.find((g) => g.p === week && (same(g.h, m.team) || same(g.a, m.team)));
  const opp = game ? (same(game.h, m.team) ? game.a : game.h) : null;
  const pj = (n: string) => Object.entries(data.projections?.teams ?? {}).find(([k]) => same(k, n))?.[1];
  const mine = pj(m.team);
  const theirs = opp ? pj(opp) : undefined;
  const win = opp ? projectedWin(data, m.team, opp) : null;
  const oppTid = opp ? data.managers.find((x) => same(x.team, opp))?.tid : undefined;
  const seasonPts = m.roster.reduce((n, p) => n + (p.total ?? 0), 0);
  const block = tradeBlock;
  const roster = [...m.roster].sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || b.per_game - a.per_game);
  const rosterCounts = {
    all: roster.length,
    active: roster.filter((p) => p.slot !== "BE" && p.slot !== "IR").length,
    bench: roster.filter((p) => p.slot === "BE" || p.slot === "IR").length,
    injured: roster.filter((p) => Boolean(p.injury)).length,
  };
  const visibleRoster = roster.filter((p) => rosterFilter === "all" || (rosterFilter === "active" ? p.slot !== "BE" && p.slot !== "IR" : rosterFilter === "bench" ? p.slot === "BE" || p.slot === "IR" : Boolean(p.injury)));

  return (
    <div className="space-y-5 pb-4 pt-6">
      <section className="pl-hero hero-in" style={{ background: nbaSurface(m.fan, 72) }}>
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-8">
          <Photo m={m} size={104} />
          <div className="min-w-0 flex-1">
            <h1>{clean(m.team)}</h1>
            <div className="pl-meta">
              {nba && <span className="flex items-center gap-2"><img src={nbaLogo(m.fan!)} alt="" className="h-6 w-6 object-contain" />{nba.name}</span>}
              {rank > 0 && <span>#{rank} ცხრილში</span>}
              {m.titles > 0 && <span className="flex items-center gap-1.5"><Crown className="h-4 w-4" />{m.titles}× ჩემპიონი</span>}
              {m.rookie && <span>პირველი სეზონი</span>}
            </div>
          </div>
          {m.ovr != null && (
            <div className="sm:text-right">
              <div className="score text-6xl leading-none"><CountUp value={m.ovr} /></div>
              <div className="mt-1 text-xs text-white/80">OVR რეიტინგი</div>
            </div>
          )}
        </div>
        <dl className="pl-strip pl-strip-6">
          {(
            [
              [data.current.label, cur ? `${cur.w}-${cur.l}` : "-"],
              ["ქულა სეზონში", seasonPts ? fmt(Math.round(seasonPts)) : "-"],
              ["კარიერა", m.rookie ? "-" : `${m.w}-${m.l}`],
              ["მოგება %", at && at.w + at.l > 0 ? `${(at.pct * 100).toFixed(1)}%` : "-"],
              ["საუკეთესო კვირა", m.best_week ? fmt(m.best_week) : "-"],
              ["პლეიოფი", m.rookie ? "-" : String(m.playoffs)],
            ] as const
          ).map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="score">{value}</dd></div>)}
        </dl>
      </section>

      {/* ჩანართები */}
      <div role="tablist" className="studio-tabs flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("relative whitespace-nowrap px-4 py-2.5 text-sm transition-colors", tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
            {id === "badges" && <span className="ml-1.5 text-xs text-muted-foreground tabular">{earned}</span>}
            {tab === id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>

      <div key={tab} className="page-in space-y-6">
        {tab === "overview" && (
          <div className="space-y-6">
            {/* როსტერი */}
            <Section
              icon={<Shirt className="h-4 w-4" />}
              title="შემადგენლობა"
              sub={m.roster.length ? `${m.roster.length} მოთამაშე · ${data.current.label} სეზონის სტატისტიკა` : undefined}
            >
              {m.roster.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 p-4 text-sm text-muted-foreground">როსტერი დრაფტის შემდეგ გამოჩნდება.</p>
              ) : (
                <div className="space-y-3">
                  <div className="roster-filter" role="group" aria-label="შემადგენლობის ფილტრი">
                    {([ ["all", "ყველა"], ["active", "სასტარტო"], ["bench", "სათადარიგო"], ["injured", "ტრავმა"] ] as [RosterFilter, string][]).map(([filter, label]) => (
                      <button key={filter} type="button" aria-pressed={rosterFilter === filter} onClick={() => setRosterFilter(filter)}>
                        {label}<span>{rosterCounts[filter]}</span>
                      </button>
                    ))}
                  </div>
                  {visibleRoster.length === 0 ? <p className="py-4 text-sm text-muted-foreground">ამ ფილტრში მოთამაშე არ არის.</p> : (
                    <div className="overflow-x-auto [scrollbar-width:thin]">
                      <table className="pl-table min-w-[900px]">
                        <thead><tr><th>მოთამაშე</th><th>ჯამი</th><th>თამაშზე</th><th>თამაში</th><th>ამ კვირაში</th>{ROSTER_STATS.map((k) => <th key={k}>{k}</th>)}</tr></thead>
                        <tbody>
                          {visibleRoster.map((p) => (
                            <tr key={p.pid}>
                              <td>
                                <Link to={`/player/${p.pid}`} className="flex w-44 items-center gap-3 hover:underline sm:w-64">
                                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted"><PlayerPhoto pid={p.pid} className="h-full w-full" /></span>
                                  <span className="min-w-0">
                                    <span className="flex items-center gap-1.5">
                                      <span className={cn("truncate font-semibold", isOut(p.injury) && "text-muted-foreground")}>{p.name}</span>
                                      {block.lockIds.has(p.pid) && <Lock className="h-3 w-3 shrink-0 text-gold" aria-label="ხელშეუხებელი" />}
                                    </span>
                                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                      {[p.slot, p.pro].filter(Boolean).join(" · ")}
                                      {p.injury && <b className="text-loss">{injuryLabel(p.injury)}</b>}
                                      {block.blockIds.has(p.pid) && <b className="text-[hsl(var(--blue))]">გასაყიდად</b>}
                                    </span>
                                  </span>
                                </Link>
                              </td>
                              <td className="is-key">{p.total ? fmt(p.total) : "-"}</td>
                              <td className="is-key">{p.gp ? p.avg : <span title="პროგნოზი" className="font-normal text-muted-foreground">~{p.per_game}</span>}</td>
                              <td className="text-muted-foreground">{p.gp}</td>
                              <td className="text-muted-foreground">{p.week_left > 0 ? `დარჩა ${p.week_left}` : "-"}</td>
                              {ROSTER_STATS.map((k) => {
                                const v = p.gp > 0 ? p.season_line?.[k] : undefined;
                                return <td key={k} className="text-muted-foreground">{v == null ? "-" : k.includes("%") ? (v * 100).toFixed(1) : v.toFixed(1)}</td>;
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </Section>

            <div className="gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
              {moves.length > 0 && (
                <Section icon={<Activity className="h-4 w-4" />} title="ბოლო ფენტეზი აქტივობა" sub="ESPN-ზე დაფიქსირებული ცვლილებები">
                  <div className="space-y-2">
                    {moves.map((a) => {
                      const added = a.added?.length ? a.added : [];
                      const dropped = a.dropped?.length ? a.dropped : [];
                      const trade = a.kind === "trade" || a.kind === "trade_review";
                      return (
                        <div key={a.id} className="rounded-xl bg-white/[0.045] p-3">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="font-medium uppercase tracking-wide">{trade ? a.kind === "trade_review" ? "ტრეიდი განხილვაშია" : "ტრეიდი დასრულდა" : added.length ? "მოთამაშე აიყვანა" : "მოთამაშე გაუშვა"}</span>
                            <time dateTime={a.date}>{new Date(a.date).toLocaleDateString("ka-GE", { day: "numeric", month: "short" })}</time>
                          </div>
                          {trade ? (
                            <div className="mt-1 text-sm font-medium">{a.sides?.map((s) => clean(s.team)).join(" ↔ ")}</div>
                          ) : (
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                              {added.map((p) => <Link key={`a${p.pid}`} to={`/player/${p.pid}`} className="text-win hover:underline">+ {p.name}</Link>)}
                              {dropped.map((p) => <Link key={`d${p.pid}`} to={`/player/${p.pid}`} className="text-muted-foreground hover:text-foreground hover:underline">− {p.name}</Link>)}
                            </div>
                          )}
                          {trade && <div className="mt-1 text-[11px] text-muted-foreground">{a.sides?.map((s) => `${clean(s.team)}: ${s.gives.map((p) => p.name).join(", ")}`).join(" · ")}</div>}
                        </div>
                      );
                    })}
                  </div>
                </Section>
              )}
              {/* ამ კვირის მატჩი */}
              {opp && (
                <Section icon={<Swords className="h-4 w-4" />} title={`კვირა ${week}`} sub="ამ კვირის მატჩი">
                  <Link to={oppTid ? `/team/${oppTid}` : "/live"} className="block space-y-2.5">
                    {(
                      [
                        [m.team, mine?.so_far ?? 0, win ?? 0.5, "--red"],
                        [opp, theirs?.so_far ?? 0, 1 - (win ?? 0.5), "--blue"],
                      ] as const
                    ).map(([name, score, w, color], i) => {
                      const lead = score >= (i === 0 ? theirs?.so_far ?? 0 : mine?.so_far ?? 0);
                      return (
                        <div key={name} className="flex items-center gap-3">
                          <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: `hsl(var(${color}))`, opacity: lead ? 1 : 0.35 }} />
                          <TeamAvatar name={name} size={34} badge={false} />
                          <span className={cn("min-w-0 flex-1 truncate text-sm", lead ? "font-semibold" : "text-muted-foreground")}>{clean(name)}</span>
                          <span className="text-[11px] text-muted-foreground tabular">{Math.round(w * 100)}%</span>
                          <span className={cn("w-16 text-right text-2xl font-semibold tabular", !lead && "text-muted-foreground")}>{fmt(Math.round(score))}</span>
                        </div>
                      );
                    })}
                    {win != null && (
                      <div className="space-y-1 pt-1">
                        <div className="flex h-1 overflow-hidden rounded-full bg-white/10">
                          <div className="bg-[hsl(var(--red))]" style={{ width: `${win * 100}%` }} />
                          <div className="w-0.5 bg-card" />
                          <div className="flex-1 bg-[hsl(var(--blue))]" />
                        </div>
                        <div className="flex justify-between text-[11px] text-muted-foreground tabular">
                          <span>{mine ? `${mine.games_left} თამაში დარჩა` : ""}</span>
                          <span>
                            პროგნოზი {mine ? fmt(Math.round(mine.final)) : "-"} : {theirs ? fmt(Math.round(theirs.final)) : "-"}
                          </span>
                        </div>
                      </div>
                    )}
                  </Link>
                </Section>
              )}

              {/* გუნდის სეზონის სტატისტიკა ESPN-იდან, ადგილით ლიგაში */}
              {row && Object.keys(row.stats ?? {}).length > 0 && (
                <Section icon={<BarChart3 className="h-4 w-4" />} title="სეზონის სტატისტიკა" sub="ჯამი სეზონში და ადგილი ლიგაში">
                  <div className="space-y-2.5">
                    {TEAM_STATS.map((k) => {
                      const all = (data.current.table ?? []).map((r) => r.stats?.[k] ?? 0);
                      const v = row.stats[k] ?? 0;
                      const lower = k === "TO";
                      const place = all.filter((x) => (lower ? x < v : x > v)).length + 1;
                      const top = Math.max(1, ...all);
                      return (
                        <div key={k} className="grid grid-cols-[40px_1fr_56px_56px] items-center gap-3 text-sm">
                          <span className="text-xs text-muted-foreground">{k}</span>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                            <div className={cn("bar-fill h-full rounded-full", place <= 2 ? "bg-win/70" : place >= all.length - 1 ? "bg-loss/50" : "bg-white/35")} style={{ width: `${(v / top) * 100}%` }} />
                          </div>
                          <span className="text-right font-semibold tabular">{fmt(v)}</span>
                          <span className={cn("text-right text-xs tabular", place === 1 ? "text-gold" : "text-muted-foreground")}>#{place}</span>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              )}

              {/* კვირები */}
              {vals.length > 0 && last && (
                <Section icon={<TrendingUp className="h-4 w-4" />} title={`${last.label}, კვირების მიხედვით`} sub="მწვანე: მოგება, წითელი: წაგება">
                  <div className="flex h-32 items-end gap-[3px]">
                    {cells.map((c, i) => (
                      <div
                        key={i}
                        title={c ? `კვირა ${i + 1}: ${c[0]}` : ""}
                        className={cn("bar-grow flex-1 origin-bottom rounded-t-sm", !c ? "bg-white/5" : c[1] === 1 ? "bg-win/70" : c[1] === 0 ? "bg-loss/60" : "bg-white/30")}
                        style={{ height: c ? `${12 + ((c[0] - min) / Math.max(1, max - min)) * 88}%` : "6%", animationDelay: `${150 + i * 30}ms` }}
                      />
                    ))}
                  </div>
                </Section>
              )}

              {/* ტრეიდები */}
              <Section icon={<ArrowLeftRight className="h-4 w-4" />} title="ტრეიდები ამ სეზონში">
                {trades.length === 0 ? (
                  <p className="text-sm text-muted-foreground">ჯერ ტრეიდი არ ყოფილა.</p>
                ) : (
                  <div className="space-y-2">
                    {trades.map((t, i) => (
                      <div key={i} className="rounded-xl bg-white/[0.045] p-3 text-sm">
                        <div className="mb-1 text-xs text-muted-foreground">
                          {new Date(t.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                          {t.pending && <span className="ml-2 rounded bg-white/10 px-1.5 text-foreground">განხილვაში</span>}
                        </div>
                        {t.sides.map((sd, k) => (
                          <div key={k}>
                            <b>{clean(sd.team)}</b> გასცა: {sd.gives.map((g) => g.name).join(", ")}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </div>
          </div>
        )}

        {tab === "story" && (
          <div className="space-y-6">
            {LORE[m.tid] && <Story lore={LORE[m.tid]} c1={c1} />}
            {m.seasons.length > 0 && (
              <Section icon={<CalendarRange className="h-4 w-4" />} title="სეზონები">
                <ol className="relative space-y-3 border-l border-white/10 pl-4">
                  {m.seasons.map((x) => (
                    <li key={x.season} className="relative">
                      <span className={cn("absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[hsl(var(--card))]", x.champ ? "bg-gold" : "bg-white/30")} />
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-mono text-muted-foreground">{x.season}</span>
                        <span className="font-medium">{x.rec}</span>
                        {x.champ && <span className="flex items-center gap-1 text-xs text-gold"><Crown className="h-3 w-3" /> ჩემპიონი</span>}
                      </div>
                      <div className="text-xs text-muted-foreground">{clean(x.team)}</div>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
          </div>
        )}

        {tab === "rivals" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
              <Connections data={data} m={m} part="map" />
              <Connections data={data} m={m} part="list" />
            </div>
            <Section icon={<Swords className="h-4 w-4" />} title="Head to Head" sub="ყველა სეზონი, რეგულარული">
              {rivals.length === 0 ? (
                <p className="text-sm text-muted-foreground">ჯერ არცერთი შეხვედრა.</p>
              ) : (
                <div className="grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
                  {rivals.map((r) => {
                    const pct = r.w / (r.w + r.l);
                    const other = data.managers.find((x) => same(x.team, r.team) || x.seasons.some((z) => same(z.team, r.team)));
                    return (
                      <Link key={r.team} to={other ? `/team/${other.tid}` : "/h2h"} className="block rounded-lg px-1 py-1 transition-colors hover:bg-white/[0.04]">
                        <div className="flex items-center gap-2 text-sm">
                          <TeamAvatar name={r.team} size={22} badge={false} />
                          <span className="flex-1 truncate">{clean(r.team)}</span>
                          <span className={cn("font-mono tabular", r.w > r.l ? "text-win" : r.w < r.l ? "text-loss" : "text-muted-foreground")}>
                            {r.w}-{r.l}
                          </span>
                        </div>
                        <div className="mt-1 flex h-1 overflow-hidden rounded-full bg-loss/40">
                          <div className="bar-fill h-full origin-left bg-win" style={{ width: `${pct * 100}%` }} />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Section>
          </div>
        )}

        {tab === "badges" && (
          <Section icon={<Award className="h-4 w-4" />} title="მიღწევები" sub={`${earned} / ${badges.length} მიღებული. მიიტანე მაუსი დეტალებისთვის.`}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {badges.map((b, i) => (
                <BadgeTile key={b.id} b={b} i={i} />
              ))}
            </div>
          </Section>
        )}
      </div>

      {/* სხვა გუნდები */}
      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-white/[0.08] pt-6">
        <span className="mr-2 text-xs text-muted-foreground">სხვა გუნდები</span>
        {data.managers
          .filter((x) => x.tid !== m.tid)
          .map((x) => (
            <Link key={x.tid} to={`/team/${x.tid}`} title={clean(x.team)} className="rounded-full opacity-70 transition-opacity hover:opacity-100">
              <TeamAvatar name={x.team} size={32} badge={false} />
            </Link>
          ))}
      </div>
    </div>
  );
}
