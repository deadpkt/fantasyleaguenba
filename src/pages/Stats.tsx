import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { key } from "@/lib/season";
import { cn } from "@/lib/utils";
import { injuryLabel } from "@/lib/injury";
import { useMyTeam } from "@/lib/myTeam";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";
import { ownedPlayers } from "@/components/league/ThisSeason";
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
function Leaders() {
  const data = useData();
  const myTid = useMyTeam();
  const myName = data.managers.find((m) => m.tid === myTid)?.team;
  const [cat, setCat] = useState(CATS[0]);
  const [owner, setOwner] = useState<string>("all");
  const rows = useMemo(
    () =>
      ownedPlayers(data)
        .filter((p) => (p.gp ?? 0) > 0 && (owner === "all" || key(p.owner) === key(owner)) && (!cat.id.includes("%") || cat.get(p) > 0))
        .sort((a, b) => cat.get(b) - cat.get(a))
        .slice(0, 25),
    [data, cat, owner],
  );
  const max = Math.max(1, ...rows.map((p) => cat.get(p)));
  const line = (p: (typeof rows)[number]) => {
    const l = p.season_line;
    return l ? `${l.PTS ?? 0} PTS · ${l.REB ?? 0} REB · ${l.AST ?? 0} AST · ${l.STL ?? 0} STL · ${l.BLK ?? 0} BLK · ${l["3PM"] ?? 0} 3PM` : "";
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/[0.07] bg-card/70 p-3 sm:grid-cols-2 sm:p-4">
        <label className="grid gap-1.5 text-[11px] text-muted-foreground">
          სტატისტიკა
          <select value={cat.id} onChange={(e) => setCat(CATS.find((x) => x.id === e.target.value) ?? CATS[0])} className="h-10 rounded-xl border border-white/[0.08] bg-zinc-950 px-3 text-sm text-foreground outline-none transition-colors focus:border-white/25" aria-label="სტატისტიკა">
            {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-[11px] text-muted-foreground">
          გუნდი
          <select value={owner} onChange={(e) => setOwner(e.target.value)} className="h-10 rounded-xl border border-white/[0.08] bg-zinc-950 px-3 text-sm text-foreground outline-none transition-colors focus:border-white/25" aria-label="გუნდი">
          <option value="all">ყველა გუნდი</option>
          {data.managers.map((m) => (
            <option key={m.tid} value={m.team}>
              {clean(m.team)}
            </option>
          ))}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">სტატისტიკა პირველი თამაშების შემდეგ გამოჩნდება.</p>
      ) : (
        <>
          {/* პირველი სამი */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {rows.slice(0, 3).map((p, i) => (
              <Link key={p.pid} to={`/player/${p.pid}`} className="stat-podium flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-card p-4 transition-colors hover:border-white/20">
                <span className="relative shrink-0">
                  <PlayerPhoto pid={p.pid} className="h-14 w-14 rounded-full bg-muted object-cover" />
                  <span className={cn("absolute -left-1 -top-1 grid h-5 w-5 place-items-center rounded-full text-[11px] font-semibold", i === 0 ? "bg-[hsl(var(--gold))] text-black" : "bg-zinc-800 text-foreground")}>{i + 1}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground tabular">{line(p)}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <TeamAvatar name={p.owner} size={13} badge={false} />
                    <span className="truncate">{clean(p.owner)}</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-2xl font-semibold leading-none tabular">{show(cat.get(p), cat.digits, cat.id.includes("%"))}</span>
                  <span className="text-[10px] text-muted-foreground">{cat.short ?? cat.label}</span>
                </span>
              </Link>
            ))}
          </div>

          {/* დანარჩენი */}
          <div className="stat-ranking divide-y divide-white/[0.05] rounded-2xl border border-white/[0.08] bg-card px-3 sm:px-4">
            {rows.slice(3).map((p, i) => {
              const v = cat.get(p);
              return (
                <Link key={p.pid} to={`/player/${p.pid}`} className={cn("flex items-center gap-3 py-2.5", myName && key(p.owner) === key(myName) && "-mx-3 bg-white/[0.04] px-3 sm:-mx-4 sm:px-4")}>
                  <span className="w-5 shrink-0 text-right text-xs text-muted-foreground tabular">{i + 4}</span>
                  <PlayerPhoto pid={p.pid} className="h-9 w-9 shrink-0 rounded-full bg-muted object-cover" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium">{p.name}</span>
                      {p.injury && <span className="shrink-0 rounded bg-loss/15 px-1 text-[9px] font-semibold text-loss">{injuryLabel(p.injury)}</span>}
                      <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">{line(p)}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="bar-fill h-full rounded-full bg-white/40" style={{ width: `${(v / max) * 100}%` }} />
                    </div>
                  </div>
                  <span className="hidden shrink-0 sm:block" title={clean(p.owner)}>
                    <TeamAvatar name={p.owner} size={22} badge={false} />
                  </span>
                  <span className="w-14 shrink-0 text-right text-[15px] font-semibold tabular">{show(v, cat.digits, cat.id.includes("%"))}</span>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function Teams() {
  const data = useData();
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
    <>
    <div className="space-y-2 md:hidden">
      {rows.map((r, i) => (
        <article key={r.m.tid} className={cn("rounded-2xl border bg-card p-3.5", r.m.tid === myTid ? "border-white/20" : "border-white/[0.08]")}>
          <div className="flex items-center gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-xs text-muted-foreground tabular">{i + 1}</span>
            <Link to={`/team/${r.m.tid}`} className="flex min-w-0 flex-1 items-center gap-2.5">
              <TeamAvatar name={r.m.team} size={30} badge={false} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{clean(r.m.team)}</span>
                {r.injured > 0 && <span className="text-[10px] text-loss">{r.injured} ტრავმით</span>}
              </span>
            </Link>
            <span className="shrink-0 rounded-full border border-white/[0.07] px-2 py-1 text-xs tabular">{r.st ? `${r.st.w}-${r.st.l}` : "—"}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3 text-right tabular">
            <div><div className="text-[10px] text-muted-foreground">სეზონი</div><div className="mt-0.5 text-sm font-semibold">{fmt(Math.round(r.total))}</div></div>
            <div><div className="text-[10px] text-muted-foreground">თამაშზე</div><div className="mt-0.5 text-sm font-semibold">{r.avg ? r.avg.toFixed(1) : "—"}</div></div>
            <div><div className="text-[10px] text-muted-foreground">კვირაში დარჩა</div><div className="mt-0.5 text-sm font-semibold">{r.pj?.games_left ?? "—"}</div></div>
          </div>
          {r.best && (r.best.total ?? 0) > 0 && <Link to={`/player/${r.best.pid}`} className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-xs">
            <PlayerPhoto pid={r.best.pid} className="h-7 w-7 rounded-full bg-muted object-cover" /><span className="flex-1 text-muted-foreground">საუკეთესო მოთამაშე</span><span className="font-medium">{r.best.name.split(" ").slice(-1)[0]}</span><b className="tabular">{fmt(r.best.total ?? 0)}</b>
          </Link>}
        </article>
      ))}
    </div>
    <div className="league-table-shell hidden overflow-x-auto rounded-2xl border border-white/[0.08] bg-card md:block">
      <table className="league-data-table w-full min-w-[680px] text-sm tabular">
        <thead className="border-b border-white/[0.08]">
          <tr className="text-[11px] text-muted-foreground [&>th]:py-2.5 [&>th]:font-medium">
            <th className="sticky left-0 z-10 bg-card pl-3 text-left sm:pl-4">გუნდი</th>
            <th className="px-2.5 text-right">W-L</th>
            <th className="px-2.5 text-right text-foreground">სეზონის ქულა</th>
            <th className="px-2.5 text-right">თამაშზე</th>
            <th className="px-2.5 text-right">ეს კვირა</th>
            <th className="px-2.5 text-right">დარჩა</th>
            <th className="px-2.5 pr-4 text-left">საუკეთესო</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.m.tid} className={cn("border-b border-white/[0.05] last:border-0", r.m.tid === myTid && "is-my-team")}>
              <td className="sticky left-0 z-10 bg-card py-2.5 pl-3 pr-3 sm:pl-4">
                <Link to={`/team/${r.m.tid}`} className="flex min-w-0 items-center gap-2.5 hover:underline">
                  <TeamAvatar name={r.m.team} size={26} badge={false} />
                  <span className="min-w-0">
                    <span className="block max-w-[8rem] truncate font-medium sm:max-w-[13rem]">{clean(r.m.team)}</span>
                    {r.injured > 0 && <span className="block text-[10px] text-loss">{r.injured} ტრავმით</span>}
                  </span>
                </Link>
              </td>
              <td className="px-2.5 text-right">{r.st ? `${r.st.w}-${r.st.l}` : "-"}</td>
              <td className="px-2.5 text-right font-semibold">{fmt(Math.round(r.total))}</td>
              <td className="px-2.5 text-right text-muted-foreground">{r.avg ? r.avg.toFixed(1) : "-"}</td>
              <td className="px-2.5 text-right">{r.pj ? fmt(Math.round(r.pj.so_far)) : "-"}</td>
              <td className="px-2.5 text-right text-muted-foreground">{r.pj ? r.pj.games_left : "-"}</td>
              <td className="px-2.5 pr-4">
                {r.best && (r.best.total ?? 0) > 0 && (
                  <Link to={`/player/${r.best.pid}`} className="flex items-center gap-1.5 text-xs hover:underline">
                    <PlayerPhoto pid={r.best.pid} className="h-6 w-6 rounded-full bg-muted object-cover" />
                    <span className="truncate">{r.best.name.split(" ").slice(-1)[0]}</span>
                    <span className="text-muted-foreground">{fmt(r.best.total ?? 0)}</span>
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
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
      <div role="tablist" className="studio-tabs mb-7 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
