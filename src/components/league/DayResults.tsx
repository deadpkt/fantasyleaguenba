import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { DayData, DayPlayer, LeagueData } from "@/types";
import { useApi } from "@/lib/useApi";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamAvatar } from "@/components/league/team";
import PlayerTile, { Face } from "@/components/league/PlayerTile";

const WEEKDAY = ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"];
const MONTH = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** დღის სახელი: დღეს, გუშინ ან კვირის დღე */
export function dayLabel(sp: number, today: number, date?: string | null, short = false) {
  if (sp === today) return "დღეს";
  if (sp === today - 1) return "გუშინ";
  if (!date) return `დღე ${sp}`;
  const d = new Date(`${date}T12:00:00Z`);
  const name = WEEKDAY[d.getUTCDay()];
  return short ? name.slice(0, 3) : `${name}, ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`;
}

/** დღის ჩატვირთვა: ახლის მოსვლამდე წინა დღე ჩანს (ბაცად), რომ გვერდი არ "ხტებოდეს" */
export function useDay(sp: number | null, refreshMs = 0) {
  const { state } = useApi<DayData>(sp ? `/api/day?sp=${sp}` : "/api/day", refreshMs);
  const last = useRef<DayData | null>(null);
  if (state.status === "ready") last.current = state.data;
  return { data: last.current, loading: state.status === "loading", error: state.status === "error" ? state.message : null };
}

/** დღეების გადამრთველი: კვირის დღეები და ისრები წინა/შემდეგი კვირებისთვის */
export function DayPicker({ data, onChange, last: max = data.today }: { data: DayData; onChange: (sp: number) => void; last?: number }) {
  const first = data.days[0]?.sp ?? data.sp;
  const last = data.days[data.days.length - 1]?.sp ?? data.sp;
  const arrow = "grid h-[3.25rem] w-8 shrink-0 place-items-center rounded-xl bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30";
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="წინა კვირა" disabled={first <= 1} onClick={() => onChange(first - 1)} className={arrow}>
        <ChevronLeft className="h-4 w-4" />
      </button>
      <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {data.days.map((d) => {
          const on = d.sp === data.sp;
          const date = d.date ? new Date(`${d.date}T12:00:00Z`) : null;
          return (
            <button
              key={d.sp}
              type="button"
              onClick={() => onChange(d.sp)}
              className={cn(
                "flex h-[3.25rem] min-w-[3.75rem] flex-1 shrink-0 flex-col items-center justify-center rounded-xl border transition-colors",
                on ? "border-transparent bg-foreground text-background" : "border-transparent bg-card hover:bg-accent",
              )}
            >
              <span className={cn("text-[11px]", !on && "text-muted-foreground")}>{dayLabel(d.sp, data.today, d.date, true)}</span>
              <span className="text-base font-semibold leading-tight tabular">{date?.getUTCDate() ?? d.sp}</span>
            </button>
          );
        })}
      </div>
      <button type="button" aria-label="შემდეგი კვირა" disabled={last >= max} onClick={() => onChange(last + 1)} className={arrow}>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

type Row = DayPlayer & { team: string; tid: number | null };

const COLS: { id: string; label: string; get: (r: Row) => number }[] = [
  { id: "points", label: "ქულა", get: (r) => r.points },
  { id: "PTS", label: "PTS", get: (r) => r.line?.PTS ?? 0 },
  { id: "REB", label: "REB", get: (r) => r.line?.REB ?? 0 },
  { id: "AST", label: "AST", get: (r) => r.line?.AST ?? 0 },
  { id: "STL", label: "STL", get: (r) => r.line?.STL ?? 0 },
  { id: "BLK", label: "BLK", get: (r) => r.line?.BLK ?? 0 },
  { id: "3PM", label: "3PM", get: (r) => r.line?.["3PM"] ?? 0 },
  { id: "TO", label: "TO", get: (r) => r.line?.TO ?? 0 },
  { id: "MIN", label: "MIN", get: (r) => r.line?.MIN ?? 0 },
];

function Table({ rows, myTid }: { rows: Row[]; myTid: number | null }) {
  const [sort, setSort] = useState("points");
  const col = COLS.find((c) => c.id === sort) ?? COLS[0];
  const sorted = [...rows].sort((a, b) => col.get(b) - col.get(a) || b.points - a.points);
  return (
    <div className="league-table-shell overflow-x-auto rounded-2xl bg-card">
      <table className="league-data-table st-table w-full min-w-[860px] text-sm tabular">
        <thead className="border-b border-white/[0.08]">
          <tr className="text-[11px] text-muted-foreground">
            <th className="sticky left-0 z-10 bg-card py-2.5 pl-3 text-left font-medium sm:pl-4">მოთამაშე</th>
            {COLS.map((c) => (
              <th key={c.id} className="whitespace-nowrap px-2 py-2.5 text-right font-medium">
                <button type="button" onClick={() => setSort(c.id)} className={cn("inline-flex items-center gap-0.5 hover:text-foreground", sort === c.id && "text-foreground")}>
                  {c.label}
                  {sort === c.id && <ArrowDown className="h-3 w-3" />}
                </button>
              </th>
            ))}
            <th className="px-2 py-2.5 text-right font-medium">FG</th>
            <th className="px-2 py-2.5 pr-4 text-right font-medium">FT</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => {
            const bench = r.slot === "BE" || r.slot === "IR";
            return (
              <tr key={`${r.pid}-${r.tid}`} className={cn("border-b border-white/[0.05] last:border-0", r.tid === myTid && myTid != null && "[&>td]:bg-secondary")}>
                <td className="sticky left-0 z-10 bg-card py-2 pl-3 pr-3 sm:pl-4">
                  <Link to={`/player/${r.pid}`} className="flex min-w-0 items-center gap-2.5">
                    <span className={"score w-5 shrink-0 text-center text-muted-foreground"}>{i + 1}</span>
                    <Face pid={r.pid} pro={r.pro} size={38} />
                    <span className="min-w-0">
                      <span className="block max-w-[7.5rem] truncate text-sm font-semibold hover:underline sm:max-w-[11rem]">
                        {r.status === "live" && <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[hsl(var(--red))] align-middle" />}
                        {r.name}
                      </span>
                      <span className="flex max-w-[7.5rem] items-center gap-1 text-[11px] text-muted-foreground sm:max-w-[11rem]">
                        <TeamAvatar name={r.team} size={12} badge={false} />
                        <span className="truncate">{clean(r.team)}</span>
                        {bench && <span className="shrink-0 rounded bg-white/10 px-0.5 text-[11px]">სკამი</span>}
                      </span>
                    </span>
                  </Link>
                </td>
                {COLS.map((c) => (
                  <td key={c.id} className={cn("px-2 text-right", c.id === "points" ? cn("text-base font-semibold", bench && "text-muted-foreground") : "text-muted-foreground", sort === c.id && c.id !== "points" && "bg-white/[0.03] text-foreground")}>
                    {c.id === "points" ? pts(c.get(r)) : c.get(r)}
                  </td>
                ))}
                <td className="whitespace-nowrap px-2 text-right text-muted-foreground">
                  {r.line?.FGM}/{r.line?.FGA}
                </td>
                <td className="whitespace-nowrap px-2 pr-4 text-right text-muted-foreground">
                  {r.line?.FTM}/{r.line?.FTA}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** ვინ რამდენი დაწერა: ნებისმიერი გასული დღე (და დღევანდელი, ლაივში) */
export default function DayResults({ league }: { league: LeagueData }) {
  const [sp, setSp] = useState<number | null>(null);
  const [owner, setOwner] = useState<string>("all");
  const myTid = useMyTeam();
  const { data, loading, error } = useDay(sp, sp == null ? 30_000 : 0);

  // დღეს ჯერ არავის უთამაშია: გუშინდელი იხსნება
  useEffect(() => {
    if (sp != null || !data || loading) return;
    const anyone = data.matchups.some((m) => [...m.home.players, ...m.away.players].some((p) => p.played));
    if (!anyone && data.today > 1) setSp(data.today - 1);
  }, [data, sp, loading]);

  if (error && !data) return <p className="text-sm text-loss">ვერ ჩაიტვირთა: {error}</p>;
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const all: Row[] = data.matchups.flatMap((m) => [m.home, m.away]).flatMap((t) => t.players.filter((p) => p.played).map((p) => ({ ...p, team: t.name, tid: t.tid })));
  const rows = all.filter((r) => (owner === "all" ? true : owner === "mine" ? r.tid === myTid : String(r.tid) === owner));
  const top = [...all].filter((r) => r.slot !== "BE" && r.slot !== "IR").sort((a, b) => b.points - a.points).slice(0, 6);
  const inProgress = !data.done && all.some((r) => r.status === "live");
  const date = data.days.find((d) => d.sp === data.sp)?.date;

  return (
    <div className={cn("space-y-6 transition-opacity", loading && "opacity-60")}>
      <DayPicker data={data} onChange={setSp} />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{dayLabel(data.sp, data.today, date)}</h2>
        <span className="text-sm text-muted-foreground">კვირა {data.week}</span>
        {inProgress && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--red))]/15 px-2 py-0.5 text-[11px] font-semibold text-[hsl(var(--red))]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[hsl(var(--red))]" /> LIVE
          </span>
        )}
      </div>

      {all.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-6 text-sm text-muted-foreground">ამ დღეს ჯერ არავის უთამაშია.</p>
      ) : (
        <>
          {/* დღის საუკეთესოები */}
          <div className="tile-row">
            {top.map((p, i) => (
              <PlayerTile key={p.pid} pid={p.pid} name={p.name} pro={p.pro} owner={p.team} rank={i + 1} value={pts(p.points)} label="ქულა" note={`${p.line?.PTS ?? 0} PTS · ${p.line?.REB ?? 0} REB · ${p.line?.AST ?? 0} AST`} />
            ))}
          </div>

          {/* მატჩაფები ამ დღეს */}
          <section className="space-y-2.5">
            <h3 className="text-lg font-bold">მატჩაფები ამ დღეს</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {data.matchups.map((m, i) => (
                <div key={i} className="score-tile">
                  {[m.away, m.home].map((t, k) => (
                    <span key={t.name} className={cn("score-tile-row", t.total >= (k === 0 ? m.home : m.away).total && "is-lead")}>
                      <TeamAvatar name={t.name} size={24} badge={false} />
                      <span className="min-w-0 flex-1 truncate">{clean(t.name)}</span>
                      <span className="score">{pts(t.total)}</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </section>

          {/* ყველა მოთამაშე */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold">
                ყველა მოთამაშე <span className="font-normal text-muted-foreground tabular">{rows.length}</span>
              </h3>
              <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="გუნდი" className="field">
                <option value="all">ყველა გუნდი</option>
                {myTid != null && <option value="mine">ჩემი გუნდი</option>}
                {league.managers.map((m) => (
                  <option key={m.tid} value={String(m.tid)}>
                    {clean(m.team)}
                  </option>
                ))}
              </select>
            </div>
            <Table rows={rows} myTid={myTid} />
            <p className="text-[11px] text-muted-foreground">დააჭირე სვეტს დასალაგებლად. "სკამი": ითამაშა, მაგრამ სკამზე იჯდა, ამიტომ ქულა გუნდს არ დაეწერა.</p>
          </section>
        </>
      )}
    </div>
  );
}
