import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDown } from "lucide-react";
import type { TableRow } from "@/types";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import { useFans } from "@/lib/logos";
import { nbaSurface } from "@/lib/nba";
import "./season.css";
import PageHeader from "@/components/layout/PageHeader";
import { TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";

const TABS = [
  ["table", "ცხრილი"],
  ["stats", "სეზონის სტატისტიკა"],
] as const;

const STAT_COLS = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "FGM", "FTM", "OREB", "TO", "DD", "TD"];
/** TO ნაკლები = უკეთესი */
const LOWER_BETTER = new Set(["TO"]);

const pct = (n: number) => (n >= 1 ? "1.000" : n.toFixed(3).replace(/^0/, ""));
const CLINCH: Record<string, string> = { x: "პლეიოფში გავიდა", y: "დივიზიონის გამარჯვებული", z: "პირველი რაუნდი თავისუფალი", e: "გავარდა" };

/** გუნდის სვეტი: გვერდულად სქროლისას ადგილზე რჩება */
function TeamCell({ r, tid, rank }: { r: TableRow; tid?: number; rank?: number }) {
  return (
    <td className="sticky left-0 z-10 bg-card py-2.5 pl-3 pr-3 sm:pl-4">
      <Link to={tid != null ? `/team/${tid}` : "/managers"} className="flex min-w-0 items-center gap-2.5 hover:underline">
        {rank != null && <span className="w-4 shrink-0 score text-center text-base text-muted-foreground">{rank}</span>}
        <TeamAvatar name={r.name} size={38} badge={false} />
        <span className="min-w-0">
          <span className="block max-w-[8.5rem] truncate text-[15px] font-semibold sm:max-w-[14rem]">
            {clean(r.name)}
            {r.clinch && <span className="ml-1 text-[11px] font-semibold text-win">{r.clinch}</span>}
          </span>
          <span className="block text-[11px] text-muted-foreground">{r.abbrev}</span>
        </span>
      </Link>
    </td>
  );
}

function Head({ children, className, onClick, active }: { children: React.ReactNode; className?: string; onClick?: () => void; active?: boolean }) {
  return (
    <th className={cn("whitespace-nowrap px-2.5 py-2.5 text-right text-[11px] font-medium text-muted-foreground", className)}>
      {onClick ? (
        <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-0.5 hover:text-foreground", active && "text-foreground")}>
          {children}
          {active && <ArrowDown className="h-3 w-3" />}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

const TeamHead = () => <th className="sticky left-0 z-10 bg-card py-2.5 pl-3 text-left text-[11px] font-medium text-muted-foreground sm:pl-4">გუნდი</th>;

type Result = "W" | "L" | "T";

/** ბოლო 5 მატჩის შედეგი, ძველიდან ახლისკენ */
function useForm() {
  const { current } = useData();
  return (name: string): Result[] =>
    current.schedule
      .filter((g) => g.done && (clean(g.h) === clean(name) || clean(g.a) === clean(name)))
      .sort((a, b) => a.p - b.p)
      .slice(-5)
      .map((g) => {
        const diff = clean(g.h) === clean(name) ? g.hs - g.as : g.as - g.hs;
        return diff > 0 ? "W" : diff < 0 ? "L" : "T";
      });
}

function Form({ list }: { list: Result[] }) {
  if (!list.length) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="st-form" role="img" aria-label={`ბოლო მატჩები: ${list.join(", ")}`}>
      {list.map((x, i) => <i key={i} data-r={x}>{x}</i>)}
    </span>
  );
}

const streakTone = (s: string) => (s.startsWith("W") ? "text-win" : s.startsWith("L") ? "text-loss" : "text-muted-foreground");

/** პლეიოფის ადგილები: თითო გუნდი თავის ფერში */
function Seeds({ rows, tidOf }: { rows: TableRow[]; tidOf: (n: string) => number | undefined }) {
  const fan = useFans();
  return (
    <div className="seeds">
      {rows.map((r, i) => (
        <Link key={r.tid} to={tidOf(r.name) != null ? `/team/${tidOf(r.name)}` : "/managers"} className="seed" style={{ background: nbaSurface(fan(r.name), 72) }}>
          <span className="seed-top">
            <TeamAvatar name={r.name} size={52} badge={false} />
            <span className="score seed-rank">{r.seed || i + 1}</span>
          </span>
          <span className="seed-name">{clean(r.name)}</span>
          <span className="score seed-record">{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</span>
          <span className="seed-sub tabular"><span>{fmt(Math.round(r.pf))} ქულა</span>{r.streak !== "-" && <span>სერია {r.streak}</span>}</span>
        </Link>
      ))}
    </div>
  );
}

function StandingsTable({ rows, tidOf, playoffs }: { rows: TableRow[]; tidOf: (n: string) => number | undefined; playoffs: number }) {
  const myTid = useMyTeam();
  const form = useForm();
  const top = Math.max(1, ...rows.map((r) => r.pf));
  return (
    <>
    <div className="standings-desktop-table league-table-shell overflow-x-auto rounded-2xl bg-card">
      <table className="league-data-table st-table w-full min-w-[860px] text-sm tabular">
        <thead>
          <tr>
            <TeamHead />
            <Head>W-L</Head>
            <Head>PCT</Head>
            <Head>GB</Head>
            <Head className="!text-center">ბოლო 5</Head>
            <Head>სერია</Head>
            <Head className="text-foreground">დაწერა</Head>
            <Head>მიიღო</Head>
            <Head>სხვაობა</Head>
            <Head>აყვანა</Head>
            <Head className="pr-5">ტრეიდი</Head>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const diff = Math.round(r.pf - r.pa);
            return (
              <tr key={r.tid} className={cn(i === playoffs - 1 && i < rows.length - 1 && "playoff-cutline", r.tid === myTid && "is-my-team")}>
                <TeamCell r={r} tid={tidOf(r.name)} rank={r.seed || i + 1} />
                <td className="score text-lg">{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</td>
                <td>{pct(r.pct)}</td>
                <td className="text-muted-foreground">{r.gb ? r.gb : "-"}</td>
                <td className="!text-center"><Form list={form(r.name)} /></td>
                <td className={cn("font-semibold", streakTone(r.streak))}>{r.streak}</td>
                <td>
                  <span className="font-semibold">{fmt(Math.round(r.pf))}</span>
                  <span className="st-bar"><span style={{ width: `${(r.pf / top) * 100}%` }} /></span>
                </td>
                <td className="text-muted-foreground">{r.pa ? fmt(Math.round(r.pa)) : "-"}</td>
                <td className={cn("font-semibold", !r.pa ? "text-muted-foreground" : diff >= 0 ? "text-win" : "text-loss")}>{r.pa ? `${diff > 0 ? "+" : ""}${fmt(diff)}` : "-"}</td>
                <td className="text-muted-foreground">{r.acq}</td>
                <td className="!pr-5 text-muted-foreground">{r.trades}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <div className="st-mobile rounded-2xl bg-card md:hidden">
      {rows.map((r, i) => (
        <Link key={r.tid} to={tidOf(r.name) != null ? `/team/${tidOf(r.name)}` : "/managers"} className={cn("st-mobile-row", i === playoffs - 1 && i < rows.length - 1 && "is-cut", r.tid === myTid && "is-mine")}>
          <span className="score w-5 shrink-0 text-center text-muted-foreground">{r.seed || i + 1}</span>
          <TeamAvatar name={r.name} size={38} badge={false} />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm font-semibold">{clean(r.name)}</b>
            <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground tabular"><Form list={form(r.name)} /></span>
          </span>
          <span className="text-right">
            <span className="score block text-lg leading-tight">{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</span>
            <span className="text-xs text-muted-foreground tabular">{fmt(Math.round(r.pf))}</span>
          </span>
        </Link>
      ))}
    </div>
    </>
  );
}

function StatsTable({ rows, tidOf }: { rows: TableRow[]; tidOf: (n: string) => number | undefined }) {
  const [sort, setSort] = useState("PTS");
  const val = (r: TableRow, k: string) => r.stats?.[k] ?? 0;
  const sorted = [...rows].sort((a, b) => (LOWER_BETTER.has(sort) ? val(a, sort) - val(b, sort) : val(b, sort) - val(a, sort)));
  const best: Record<string, number> = Object.fromEntries(STAT_COLS.map((k) => [k, (LOWER_BETTER.has(k) ? Math.min : Math.max)(...rows.map((r) => val(r, k)))]));
  return (
    <div className="league-table-shell overflow-x-auto rounded-2xl bg-card">
      <table className="league-data-table st-table w-full min-w-[900px] text-sm tabular">
        <thead className="border-b border-white/[0.08]">
          <tr>
            <TeamHead />
            {STAT_COLS.map((k) => (
              <Head key={k} onClick={() => setSort(k)} active={sort === k} className={k === "TD" ? "pr-4" : ""}>
                {k}
              </Head>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={r.tid} className="border-b border-white/[0.05] last:border-0">
              <TeamCell r={r} tid={tidOf(r.name)} rank={i + 1} />
              {STAT_COLS.map((k) => {
                const v = val(r, k);
                const top = v === best[k] && v > 0;
                const behind = rows.filter((o) => (LOWER_BETTER.has(k) ? val(o, k) > v : val(o, k) < v)).length;
                const heat = rows.length > 1 ? behind / (rows.length - 1) : 0;
                return (
                  <td key={k} className={cn("!px-[2px] !py-[2px]", k === "TD" && "!pr-3")}>
                    <span className={cn("heat", top && "is-top", sort === k && "is-sorted")} style={{ background: `hsl(var(--win) / ${(heat ** 1.4 * 0.42).toFixed(3)})` }}>{fmt(v)}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Standings() {
  const data = useData();
  const { current, managers, settings } = data;
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "stats" ? "stats" : "table";
  const tidOf = (n: string) => managers.find((m) => clean(m.team) === clean(n))?.tid;
  // სერვერმა ESPN-ის ცხრილი თუ ჯერ არ მოგვცა (ძველი ვერსია ან ქეში), ვაწყობთ არსებული მონაცემებიდან
  const fallback: TableRow[] = current.standings.map((t, i) => {
    const m = managers.find((x) => clean(x.team) === clean(t.name));
    const games = t.w + t.l;
    return {
      tid: m?.tid ?? i,
      name: t.name,
      abbrev: m?.abbrev ?? "",
      seed: i + 1,
      w: t.w,
      l: t.l,
      t: 0,
      pct: games ? t.w / games : 0,
      gb: 0,
      pf: t.pf,
      pa: 0,
      streak: "-",
      clinch: "",
      acq: m?.season_acquisitions ?? 0,
      drops: 0,
      trades: m?.season_trades ?? 0,
      moves: 0,
      proj_rank: null,
      stats: {},
    };
  });
  const rows = current.table?.length ? current.table : fallback;
  const hasStats = rows.some((r) => Object.keys(r.stats ?? {}).length > 0);
  const playoffs = settings?.playoff_teams ?? 4;
  const clinches = [...new Set(rows.map((r) => r.clinch).filter(Boolean))];

  return (
    <>
      <PageHeader
        title={`ცხრილი · ${current.label}`}
        description={current.drafted ? `კვირა ${current.week}. ESPN-ის ცხრილი და გუნდების სეზონის სტატისტიკა.` : "სეზონი ჯერ არ დაწყებულა. დრაფტის შემდეგ აქ ცოცხალი ცხრილი იქნება."}
      >
        <Updated at={data.updated_at} />
      </PageHeader>

      <div role="tablist" className="studio-tabs mb-5 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams(id === "table" ? {} : { tab: id }, { replace: true })}
            className={cn("relative whitespace-nowrap px-4 py-2.5 text-sm transition-colors", tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
            {tab === id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">ცხრილი ჯერ ვერ ჩაიტვირთა ESPN-იდან.</p>
      ) : tab === "table" ? (
        <div className="space-y-4">
          <Seeds rows={rows.slice(0, Math.min(playoffs, 4))} tidOf={tidOf} />
          <StandingsTable rows={rows} tidOf={tidOf} playoffs={playoffs} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span>ხაზის ზემოთ: პლეიოფის ზონა ({playoffs} გუნდი)</span>
            {clinches.map((c) => (
              <span key={c}>
                {c}: {CLINCH[c]}
              </span>
            ))}
          </p>
        </div>
      ) : !hasStats ? (
        <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-muted-foreground">გუნდების სტატისტიკა ESPN-იდან ჯერ არ მოსულა. რამდენიმე წუთში განახლდება.</p>
      ) : (
        <div className="space-y-3">
          <StatsTable rows={rows} tidOf={tidOf} />
          <p className="text-xs text-muted-foreground">მოთამაშეების ნამდვილი სტატისტიკის ჯამი სეზონში. დააჭირე სვეტს დასალაგებლად, რაც უფრო მწვანეა, მით უკეთესი ადგილი აქვს გუნდს ლიგაში (TO-ში ნაკლები სჯობს).</p>
        </div>
      )}
    </>
  );
}
