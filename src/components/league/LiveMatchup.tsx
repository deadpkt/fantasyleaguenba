import { forwardRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import type { LiveDay, LivePlayer, LiveTeam, StatLine } from "@/types";
import { clean, fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { injuryLabel, outlookText } from "@/lib/injury";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import { useMyTeam } from "@/lib/myTeam";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import { Face } from "@/components/league/PlayerTile";
import { TeamCalendar } from "@/components/league/WeekSchedule";
import InjuryPanel, { isHurt } from "@/components/league/InjuryPanel";
import { pairsFromLive, pts, star } from "@/components/league/Scoreboard";
import "./live.css";

type View = "today" | "week" | "plan";
const tbilisi = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });
const roster = (t: LiveTeam) => [...t.starters, ...t.bench];
const lineOf = (p: LivePlayer, view: View) => (view === "today" ? p.today_line : p.week_line);
const valueOf = (p: LivePlayer, view: View) => (view === "today" ? p.today : p.points);
const played = (p: LivePlayer, view: View) => (lineOf(p, view)?.MIN ?? 0) > 0;

const STATS = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "TO"] as const;

/** მოთამაშის სტატისტიკა ერთ ხაზად */
export function StatStrip({ s }: { s: StatLine }) {
  const cells: [string, string][] = [...STATS.map((k) => [k, String(s[k])] as [string, string]), ["FG", `${s.FGM}/${s.FGA}`], ["FT", `${s.FTM}/${s.FTA}`]];
  return <span className="lm-strip tabular">{cells.map(([k, v]) => <span key={k}><b>{v}</b><small>{k}</small></span>)}</span>;
}

function PlayerRow({ p, view, muted }: { p: LivePlayer; view: View; muted?: boolean }) {
  const line = lineOf(p, view);
  const on = played(p, view);
  const live = view === "today" && p.status === "live";
  const status =
    p.slot === "IR" ? "IR"
    : view === "week" && p.outlook?.status && p.week_left === 0 ? outlookText(p.outlook)
    : view === "week" ? (p.week_left > 0 ? `დარჩა ${p.week_left} თამაში` : "კვირა დაასრულა")
    : live ? <b className="text-loss">LIVE {p.clock ?? ""}</b>
    : p.status === "final" ? (on ? `დასრულდა, ${line!.MIN} წუთი` : "არ უთამაშია")
    : p.status === "upcoming" ? (p.tip ? `იწყება ${tbilisi(p.tip)}` : "დღეს თამაშობს")
    : "დღეს თამაში არ აქვს";
  return (
    <Link to={`/player/${p.pid}`} className={cn("lm-player", muted && "is-muted")}>
      <span className="flex items-center gap-3">
        <Face pid={p.pid} pro={p.pro} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold">{p.name}</span>{p.injury && <b className="shrink-0 text-[11px] text-loss">{injuryLabel(p.injury)}</b>}</span>
          <span className="block truncate text-xs text-muted-foreground">{p.slot}, {p.pro}{view === "today" && p.opp ? ` vs ${p.opp}` : ""} <span aria-hidden>·</span> {status}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={cn("score block text-2xl leading-none", !on && "text-muted-foreground")}>{on ? pts(valueOf(p, view)) : "–"}</span>
          {!on && view === "today" && p.status === "upcoming" && <span className="mt-1 block text-[11px] text-muted-foreground">ელოდება ~{Math.round(p.per_game)}</span>}
        </span>
      </span>
      {on && line && <StatStrip s={line} />}
    </Link>
  );
}

function Group({ title, list, view, muted }: { title: string; list: LivePlayer[]; view: View; muted?: boolean }) {
  if (!list.length) return null;
  return (
    <div>
      <h4 className="lm-group">{title} <span className="tabular">{list.length}</span></h4>
      {list.map((p) => <PlayerRow key={p.pid} p={p} view={view} muted={muted} />)}
    </div>
  );
}

function TeamPanel({ t, view }: { t: LiveTeam; view: View }) {
  const [more, setMore] = useState(false);
  if (!roster(t).length) return <p className="py-2 text-sm text-muted-foreground">შემადგენლობა დრაფტის შემდეგ გამოჩნდება.</p>;
  const sort = (l: LivePlayer[]) => [...l].sort((a, b) => valueOf(b, view) - valueOf(a, view) || b.per_game - a.per_game);
  // კვირის ქულაში ისიც ითვლება, ვინც იმ დღეს სასტარტოში იდგა და ახლა სკამზეა
  const main = view === "today" ? sort(t.starters) : sort(roster(t).filter((p) => played(p, "week")));
  // IR-ში მყოფები ცალკე, ქვემოთ ჩანან
  const rest = (view === "today" ? sort(t.bench) : sort(roster(t).filter((p) => !played(p, "week")))).filter((p) => p.slot !== "IR");
  return (
    <div className="space-y-5">
      {view === "today" ? (
        <>
          <Group title="ახლა თამაშობს" list={main.filter((p) => p.status === "live")} view={view} />
          <Group title="დაასრულა" list={main.filter((p) => p.status === "final")} view={view} />
          <Group title="ჯერ არ დაუწყია" list={main.filter((p) => p.status === "upcoming")} view={view} />
          <Group title="დღეს არ თამაშობს" list={main.filter((p) => p.status === "none")} view={view} muted />
        </>
      ) : (
        <Group title="ქულა დაწერა" list={main} view={view} />
      )}
      {view === "week" && (t.departed?.length ?? 0) > 0 && (
        <div>
          <h4 className="lm-group">გუნდში აღარაა, ქულა დარჩა</h4>
          {t.departed!.map((p) => (
            <Link key={p.pid} to={`/player/${p.pid}`} className="lm-player">
              <span className="flex items-center gap-3"><Face pid={p.pid} size={44} /><span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span><span className="score text-2xl leading-none">{pts(p.points)}</span></span>
            </Link>
          ))}
        </div>
      )}
      <div className="lm-total"><span>ჯამი {view === "today" ? "დღეს" : "ამ კვირაში"}</span><b className="score">{pts(view === "today" ? t.today : t.score)}</b></div>
      {rest.length > 0 && (
        <div>
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="lm-more">
            <span>{view === "today" ? "სათადარიგოები, ქულა არ ითვლება" : "ამ კვირაში ქულა არ დაუწერია"} <span className="tabular">{rest.length}</span></span>
            <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
          </button>
          {more && rest.map((p) => <PlayerRow key={p.pid} p={p} view={view} muted />)}
        </div>
      )}
      <InjuryPanel players={roster(t)} note />
    </div>
  );
}

const LABELS: Record<string, string> = { PTS: "ქულა", REB: "მოხსნა", AST: "პასი", STL: "ჩაჭრა", BLK: "ბლოკი", "3PM": "სამიანი", TO: "დაკარგვა" };

/** გუნდების სტატისტიკა ერთმანეთის პირისპირ: მხოლოდ ის თამაშები, რომელთა ქულაც გუნდს ეთვლება */
function Compare({ teams, colors, view }: { teams: LiveTeam[]; colors: string[]; view: View }) {
  const sum = teams.map((t) => {
    const lines = view === "today" ? t.starters.map((p) => p.today_line) : [...roster(t).map((p) => p.week_line), ...(t.departed ?? []).map((p) => p.line)];
    const add = (k: keyof StatLine) => lines.reduce((n, l) => n + (l?.[k] ?? 0), 0);
    return { get: add, fg: add("FGA") ? (add("FGM") / add("FGA")) * 100 : 0, ft: add("FTA") ? (add("FTM") / add("FTA")) * 100 : 0, min: add("MIN") };
  });
  if (!sum[0].min && !sum[1].min) return null;
  const rows = [
    ...STATS.map((k) => ({ k: k as string, label: LABELS[k], v: sum.map((s) => s.get(k)), show: (n: number) => fmt(n), low: k === "TO" })),
    { k: "FG%", label: "სროლა", v: sum.map((s) => s.fg), show: (n: number) => `${n.toFixed(1)}%`, low: false },
    { k: "FT%", label: "საჯარიმო", v: sum.map((s) => s.ft), show: (n: number) => `${n.toFixed(1)}%`, low: false },
  ];
  return (
    <div className="lm-compare">
      {rows.map(({ k, label, v, show, low }) => {
        const better = v[0] === v[1] ? -1 : v[0] > v[1] !== low ? 0 : 1;
        const all = v[0] + v[1];
        return (
          <div key={k}>
            <div className="lm-compare-row"><b className={cn(better === 1 && "is-less")}>{show(v[0])}</b><span>{label} <small>{k}</small></span><b className={cn(better === 0 && "is-less")}>{show(v[1])}</b></div>
            <div className="lm-bar" aria-hidden><i style={{ width: `${all ? (v[0] / all) * 100 : 50}%`, background: colors[0] }} /><i style={{ flex: 1, background: colors[1] }} /></div>
          </div>
        );
      })}
    </div>
  );
}

type Props = { away: LiveTeam; home: LiveTeam; days: LiveDay[]; open: boolean; onToggle: () => void; mine?: boolean; className?: string };

/** Live გვერდის მატჩაფი. გახსნისას დანარჩენები იმალება (Live.tsx) */
const LiveMatchup = forwardRef<HTMLDivElement, Props>(function LiveMatchup({ away, home, days, open, onToggle, mine, className }, ref) {
  const teams = [away, home];
  const myTid = useMyTeam();
  const fan = useFans();
  const codes = [fan(away.name), fan(home.name) === fan(away.name) ? null : fan(home.name)];
  const colors = codes.map((c) => nbaTint(c));
  const [pair] = pairsFromLive({ matchups: [{ away, home }] });
  const sides = [pair.away, pair.home];
  const anyToday = teams.some((t) => t.starters.some((p) => p.status !== "none"));
  const [picked, setView] = useState<View | null>(null);
  const view = picked ?? (anyToday ? "today" : "week");
  const [side, setSide] = useState(home.tid != null && home.tid === myTid ? 1 : 0);
  const win = Math.round(pair.away.win * 100);
  const diff = Math.abs(away.score - home.score);
  const left = (away.games_left ?? 0) + (home.games_left ?? 0);
  const hurt = teams.map((t) => String(roster(t).filter(isHurt).length));
  const facts: [string, string, string][] = [
    ...(teams.some((t) => t.today) ? [["დღეს", pts(away.today), pts(home.today)] as [string, string, string]] : []),
    ...(pair.away.projected != null && pair.home.projected != null ? [["კვირის პროგნოზი", fmt(Math.round(pair.away.projected)), fmt(Math.round(pair.home.projected))] as [string, string, string]] : []),
    ["დარჩენილი თამაში", String(away.games_left ?? 0), String(home.games_left ?? 0)],
    ["IR და ტრავმები", hurt[0], hurt[1]],
  ];

  return (
    <article ref={ref} className={cn("lm bg-card", open && "lg:col-span-2 is-open", className)}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="lm-head">
        <span className="lm-duo">
          {sides.map((s, i) => {
            const best = star(s);
            return (
              <span key={s.name} className={cn("lm-half", i === 1 && "is-home")} style={{ background: nbaSurface(codes[i], 72) }}>
                <span className="lm-team"><TeamAvatar name={s.name} size={36} badge={false} /><span className="lm-name">{clean(s.name)}</span></span>
                <span className={cn("score lm-score", s.score < sides[1 - i].score && "is-behind")}>{pts(s.score)}</span>
                {best && <span className="lm-star" aria-hidden><PlayerPhoto pid={best.pid} /></span>}
              </span>
            );
          })}
        </span>
        <span className="lm-info">
          <span className="lm-status">
            {pair.live > 0 ? <b className="text-loss">LIVE, {pair.live} მოთამაშე მოედანზეა</b> : <span>{left === 0 ? "დასრულდა" : diff > 0 ? `სხვაობა ${pts(diff)} ქულა` : "თანაბრადაა"}</span>}
            {mine && <b className="text-foreground">შენი მატჩი</b>}
          </span>
          <span className="lm-odds tabular"><b>{win}%</b><span className="lm-bar" aria-hidden><i style={{ width: `${win}%`, background: colors[0] }} /><i style={{ flex: 1, background: colors[1] }} /></span><b>{100 - win}%</b></span>
          <span className="lm-odds-label">მოგების შანსი</span>
          <span className="lm-facts tabular">
            {facts.map(([l, a, h]) => <span key={l}><b>{a}</b><span>{l}</span><b>{h}</b></span>)}
          </span>
          <span className="lm-open">{open ? <><ArrowLeft className="h-4 w-4" /> ყველა მატჩი</> : <>მოთამაშეები და სტატისტიკა <ChevronDown className="h-4 w-4" /></>}</span>
        </span>
      </button>

      {open && (
        <div className="lm-body pass-in">
          <div className="studio-tabs mx-auto flex w-fit max-w-full gap-1" role="tablist">
            {([["today", "დღეს"], ["week", "მთელი კვირა"], ["plan", "განრიგი"]] as const).filter(([v]) => v !== "plan" || days.length > 0).map(([v, l]) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("text-sm", view !== v && "text-muted-foreground hover:text-foreground")}>{l}</button>
            ))}
          </div>
          {view === "today" && !anyToday && <p className="text-center text-sm text-muted-foreground">დღეს ამ მატჩში არავინ თამაშობს.</p>}
          {view !== "plan" && <Compare teams={teams} colors={colors} view={view} />}
          <div className="lm-switch md:hidden">
            {teams.map((t, i) => (
              <button key={t.name} type="button" aria-pressed={side === i} onClick={() => setSide(i)} style={side === i ? { background: nbaSurface(codes[i], 72) } : undefined}>
                <span className="truncate">{clean(t.name)}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {teams.map((t, i) => (
              <section key={t.name} className={cn("min-w-0", side !== i && "hidden md:block")}>
                <h3 className="lm-panel-title"><i style={{ background: colors[i] }} aria-hidden />{clean(t.name)}</h3>
                {view === "plan" ? <TeamCalendar t={t} days={days} /> : <TeamPanel t={t} view={view} />}
              </section>
            ))}
          </div>
        </div>
      )}
    </article>
  );
});
export default LiveMatchup;
