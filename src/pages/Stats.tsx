import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { key } from "@/lib/season";
import { cn } from "@/lib/utils";
import { injuryLabel } from "@/lib/injury";
import { useMyTeam } from "@/lib/myTeam";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import PageHeader from "@/components/layout/PageHeader";
import { TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";
import { ownedPlayers } from "@/components/league/ThisSeason";
import PlayerTile, { Face } from "@/components/league/PlayerTile";
import "./season.css";
import DayResults from "@/components/league/DayResults";

type Cat = { id: string; label: string; short?: string; get: (p: ReturnType<typeof ownedPlayers>[number]) => number; digits?: number };

const CATS: Cat[] = [
  { id: "total", label: "ფანტაზი ქულა", short: "ქულა", get: (p) => p.total ?? 0 },
  { id: "avg", label: "ქულა თამაშზე", short: "თამაშზე", get: (p) => (p.gp ? p.avg : 0), digits: 1 },
  { id: "PTS", label: "PTS", get: (p) => p.season_line?.PTS ?? 0, digits: 1 },
  { id: "REB", label: "REB", get: (p) => p.season_line?.REB ?? 0, digits: 1 },
  { id: "AST", label: "AST", get: (p) => p.season_line?.AST ?? 0, digits: 1 },
  { id: "STL", label: "STL", get: (p) => p.season_line?.STL ?? 0, digits: 1 },
  { id: "BLK", label: "BLK", get: (p) => p.season_line?.BLK ?? 0, digits: 1 },
  { id: "3PM", label: "3PM", get: (p) => p.season_line?.["3PM"] ?? 0, digits: 1 },
  { id: "TO", label: "დაკარგვა", short: "TO", get: (p) => p.season_line?.TO ?? 0, digits: 1 },
  { id: "FG%", label: "სროლა %", short: "FG%", get: (p) => p.season_line?.["FG%"] ?? 0, digits: 1 },
  { id: "FT%", label: "ჯარიმა %", short: "FT%", get: (p) => p.season_line?.["FT%"] ?? 0, digits: 1 },
  { id: "MIN", label: "წუთი", short: "MIN", get: (p) => p.season_line?.MIN ?? 0, digits: 1 },
];

const show = (v: number, d = 0, pct = false) => (pct ? `${(v * 100).toFixed(1)}%` : d ? v.toFixed(d) : fmt(Math.round(v)));
const COLS = CATS.filter((c) => c.id !== "total" && c.id !== "avg");
const value = (c: Cat, p: ReturnType<typeof ownedPlayers>[number]) => show(c.get(p), c.digits, c.id.includes("%"));

function Leaders() {
  const data = useData();
  const myTid = useMyTeam();
  const myName = data.managers.find((m) => m.tid === myTid)?.team;
  const [cat, setCat] = useState(CATS[0]);
  const [owner, setOwner] = useState<string>("all");
  const [all, setAll] = useState(false);
  const rows = useMemo(
    () =>
      ownedPlayers(data)
        .filter((p) => (p.gp ?? 0) > 0 && (owner === "all" || key(p.owner) === key(owner)) && (!cat.id.includes("%") || cat.get(p) > 0))
        .sort((a, b) => cat.get(b) - cat.get(a)),
    [data, cat, owner],
  );
  const shown = all ? rows : rows.slice(0, 25);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="chips" role="group" aria-label="სტატისტიკა">
          {CATS.map((c) => <button key={c.id} type="button" aria-pressed={cat.id === c.id} onClick={() => setCat(c)}>{c.label}</button>)}
        </div>
        <select value={owner} onChange={(e) => setOwner(e.target.value)} className="field" aria-label="გუნდი">
          <option value="all">ყველა გუნდი</option>
          {data.managers.map((m) => <option key={m.tid} value={m.team}>{clean(m.team)}</option>)}
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">სტატისტიკა პირველი თამაშების შემდეგ გამოჩნდება.</p>
      ) : (
        <>
          <div className="tile-row">
            {rows.slice(0, 6).map((p, i) => (
              <PlayerTile key={p.pid} pid={p.pid} name={p.name} pro={p.pro} owner={p.owner} rank={i + 1} value={value(cat, p)} label={cat.short ?? cat.label} note={`${p.gp} თამაში`} />
            ))}
          </div>

          <div className="league-table-shell overflow-x-auto rounded-2xl bg-card">
            <table className="league-data-table st-table w-full min-w-[980px] text-sm tabular">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card !pl-4 !text-left">მოთამაშე</th>
                  {[CATS[0], CATS[1], ...COLS].map((c) => (
                    <th key={c.id} aria-sort={cat.id === c.id ? "descending" : undefined}>
                      <button type="button" onClick={() => setCat(c)}>{c.short ?? c.label}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p, i) => (
                  <tr key={p.pid} className={cn(myName && key(p.owner) === key(myName) && "is-my-team")}>
                    <td className="sticky left-0 z-10 bg-card !pl-4 !text-left">
                      <Link to={`/player/${p.pid}`} className="flex w-52 items-center gap-2.5 hover:underline sm:w-60 sm:gap-3">
                        <span className="score w-5 shrink-0 text-center text-muted-foreground">{i + 1}</span>
                        <Face pid={p.pid} pro={p.pro} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{p.name}</span>
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <TeamAvatar name={p.owner} size={14} badge={false} />
                            <span className="truncate">{clean(p.owner)}</span>
                            {p.injury && <b className="shrink-0 text-loss">{injuryLabel(p.injury)}</b>}
                          </span>
                        </span>
                      </Link>
                    </td>
                    {[CATS[0], CATS[1], ...COLS].map((c) => <td key={c.id} className={cat.id === c.id ? "is-sorted" : "text-muted-foreground"}>{value(c, p)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 25 && <button type="button" onClick={() => setAll(!all)} className="more">{all ? "ნაკლების ჩვენება" : `ყველა მოთამაშე (${rows.length})`}</button>}
        </>
      )}
    </section>
  );
}

/** თითო კატეგორიაში საუკეთესო გუნდი */
function CategoryKings() {
  const { current } = useData();
  const fan = useFans();
  const table = current.table ?? [];
  const cats = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "DD", "TO"].filter((k) => table.some((t) => t.stats?.[k]));
  if (!cats.length) return null;
  return (
    <div className="kings">
      {cats.map((k) => {
        const sorted = [...table].sort((a, b) => (k === "TO" ? (a.stats[k] ?? 0) - (b.stats[k] ?? 0) : (b.stats[k] ?? 0) - (a.stats[k] ?? 0)));
        const [first, second] = sorted;
        return (
          <Link key={k} to={`/team/${first.tid}`} className="king" style={{ background: nbaSurface(fan(first.name), 72) }}>
            <span className="flex items-start justify-between gap-2"><span className="text-sm font-semibold">{k === "TO" ? "ყველაზე ცოტა TO" : k}</span><TeamAvatar name={first.name} size={30} badge={false} /></span>
            <span className="score mt-3 block text-3xl leading-none">{fmt(first.stats[k] ?? 0)}</span>
            <span className="mt-2 block truncate text-sm font-medium">{clean(first.name)}</span>
            {second && <span className="block truncate text-xs text-white/80">#2 {clean(second.name)}, {fmt(second.stats[k] ?? 0)}</span>}
          </Link>
        );
      })}
    </div>
  );
}

function Teams() {
  const data = useData();
  const fan = useFans();
  const myTid = useMyTeam();
  const rows = data.managers
    .map((m) => {
      const played = m.roster.filter((p) => (p.gp ?? 0) > 0);
      const total = m.roster.reduce((n, p) => n + (p.total ?? 0), 0);
      const games = played.reduce((n, p) => n + (p.gp ?? 0), 0);
      const st = data.current.standings.find((s) => key(s.name) === key(m.team));
      const pj = Object.entries(data.projections?.teams ?? {}).find(([n]) => key(n) === key(m.team))?.[1];
      const best = [...m.roster].sort((a, b) => (b.total ?? 0) - (a.total ?? 0))[0];
      return { m, total, games, avg: games ? total / games : 0, st, pj, best, injured: m.roster.filter((p) => p.injury).length };
    })
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-5">
      <CategoryKings />
      <div className="space-y-1 rounded-2xl bg-card p-2 sm:p-3">
        {rows.map((r, i) => (
          <div key={r.m.tid} className={cn("team-line", r.m.tid === myTid && "is-mine")}>
            <span className="score w-5 text-center text-muted-foreground">{i + 1}</span>
            <Link to={`/team/${r.m.tid}`} className="team-line-main hover:underline">
              <TeamAvatar name={r.m.team} size={42} badge={false} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{clean(r.m.team)}</span>
                <span className="block text-xs text-muted-foreground tabular">{r.st ? `${r.st.w}-${r.st.l}` : ""}{r.injured > 0 && <span className="ml-2 text-loss">{r.injured} ტრავმით</span>}</span>
              </span>
            </Link>
            <div className="team-line-bar">
              <div className="flex items-baseline justify-between gap-2"><span className="score text-xl">{fmt(Math.round(r.total))}</span><span className="text-xs text-muted-foreground tabular">{r.avg ? `${r.avg.toFixed(1)} თამაშზე` : ""}</span></div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="bar-fill h-full rounded-full" style={{ width: `${(r.total / Math.max(1, rows[0].total)) * 100}%`, background: nbaTint(fan(r.m.team)) }} /></div>
            </div>
            <div className="team-line-extra tabular"><span className="text-xs text-muted-foreground">ამ კვირაში</span><b>{r.pj ? fmt(Math.round(r.pj.so_far)) : "-"}</b></div>
            <div className="team-line-extra tabular"><span className="text-xs text-muted-foreground">დარჩა</span><b>{r.pj ? r.pj.games_left : "-"}</b></div>
            {r.best && (r.best.total ?? 0) > 0 && (
              <Link to={`/player/${r.best.pid}`} className="team-line-best hover:underline">
                <Face pid={r.best.pid} pro={r.best.pro} size={36} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{r.best.name}</span><span className="text-xs text-muted-foreground tabular">{fmt(r.best.total ?? 0)} ქულა</span></span>
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const TABS = [
  ["day", "დღის შედეგები"],
  ["players", "მოთამაშეები"],
  ["teams", "გუნდები"],
] as const;

export default function Stats() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([id]) => id === params.get("tab")) ? params.get("tab") : "day";
  return (
    <div className="data-studio stats-studio pb-8">
      <PageHeader title={`სტატისტიკა · ${data.current.label}`} description="დღის შედეგები, მოთამაშეთა ლიდერები და გუნდების მაჩვენებლები.">
        <Updated at={data.updated_at} />
      </PageHeader>
      <div role="tablist" className="studio-tabs mb-6 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams(id === "day" ? {} : { tab: id }, { replace: true })}
            className={cn("relative whitespace-nowrap px-4 py-2.5 text-sm transition-colors", tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
            {tab === id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>
      <div key={tab} className="page-in">
        {tab === "day" && <DayResults league={data} />}
        {tab === "players" && <Leaders />}
        {tab === "teams" && <Teams />}
      </div>
    </div>
  );
}
