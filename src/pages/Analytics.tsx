import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Plus, Search } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { key, projectedWin } from "@/lib/season";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import type { Manager, RosterPlayer } from "@/types";
import { Card, CardContent } from "@/components/ui/card";
import PageHeader from "@/components/layout/PageHeader";
import { TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";
import SeasonOdds from "@/pages/Odds";
import PlayerTile, { Face } from "@/components/league/PlayerTile";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import "./season.css";

const percent = (n: number) => `${Math.round(n * 100)}%`;
const injuryLabel = (s: string | null) => (s ? s.replace(/_/g, " ") : "");
/** შანსი, რომ ითამაშებს დარჩენილ სეზონში */
const ros = (s: string | null) => {
  const x = (s || "").toUpperCase();
  if (x.includes("INJURY_RESERVE")) return 0.75;
  if (x.includes("OUT")) return 0.9;
  if (x.includes("SUSP")) return 0.95;
  return 1;
};
const rosValue = (p: RosterPlayer) => p.per_game * p.ros_games * ros(p.injury);

function Section({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          {sub && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/* ───────── ამ კვირის მატჩები ───────── */

function MatchupPreview() {
  const data = useData();
  const myTid = useMyTeam();
  const pj = data.projections;
  const managers = useMemo(() => new Map(data.managers.map((m) => [key(m.team), m])), [data.managers]);
  const week = pj?.week ?? data.current.week;
  const myName = data.managers.find((m) => m.tid === myTid)?.team;
  const isMine = (n: string) => !!myName && key(n) === key(myName);
  const fan = useFans();
  const games = data.current.schedule.filter((g) => g.p === week);
  const team = (n: string) => Object.entries(pj?.teams ?? {}).find(([k]) => key(k) === key(n))?.[1];

  return (
    <Section
      title={`კვირა ${week}: მატჩების პროგნოზი`}
      sub="ქულა ახლა, პროგნოზი კვირის ბოლოსთვის და ვინ ითამაშებს კიდევ. ითვლება მოთამაშეებით: საშუალო, ტრავმები, დარჩენილი თამაშები, 10 აქტიური სლოტი."
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {games.map((g) => {
          const p = projectedWin(data, g.h, g.a) ?? 0.5;
          const sides = [
            { n: g.h, t: team(g.h), m: managers.get(key(g.h)), pr: p },
            { n: g.a, t: team(g.a), m: managers.get(key(g.a)), pr: 1 - p },
          ];
          return (
            <article key={`${g.h}-${g.a}`} className="fc bg-card">
              <div className="fc-duo">
                {sides.map(({ n, pr }, i) => (
                  <div key={n} className={cn("fc-half", i === 1 && "is-right")} style={{ background: nbaSurface(i === 1 && fan(g.h) === fan(g.a) ? null : fan(n), 72) }}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TeamAvatar name={n} size={40} badge={false} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{clean(n)}</span>
                        {isMine(n) && <span className="block text-xs text-white/80">შენი გუნდი</span>}
                      </span>
                    </span>
                    <span className={cn("score fc-pct", pr < 0.5 && "opacity-60")}>{percent(pr)}</span>
                  </div>
                ))}
              </div>
              <dl className="fc-lines tabular">
                {(
                  [
                    ["ახლა", (t) => fmt(Math.round(t.so_far)), (t) => t.so_far],
                    ["პროგნოზი", (t) => fmt(Math.round(t.final)), (t) => t.final],
                    ["დარჩა თამაში", (t) => String(t.games_left), (t) => t.games_left],
                  ] as [string, (t: NonNullable<ReturnType<typeof team>>) => string, (t: NonNullable<ReturnType<typeof team>>) => number][]
                ).map(([label, text, num]) => {
                  const [a, b] = [sides[0].t, sides[1].t];
                  if (!a || !b) return null;
                  return (
                    <div key={label}>
                      <dd className={cn(num(a) >= num(b) && "is-ahead")}>{text(a)}</dd>
                      <dt>{label}</dt>
                      <dd className={cn("text-right", num(b) >= num(a) && "is-ahead")}>{text(b)}</dd>
                    </div>
                  );
                })}
              </dl>
              {/* ვინ მოიტანს დარჩენილ ქულებს */}
              <div className="fc-players">
                {sides.map(({ n, m }, i) => {
                  const top = [...(m?.roster ?? [])].filter((x) => x.week_left > 0).sort((a, b) => b.week_expected - a.week_expected).slice(0, 3);
                  return (
                    <div key={n} className={cn("min-w-0", i === 1 && "is-right")}>
                      <div className="mb-2 text-xs text-muted-foreground">ვისი იმედი აქვს</div>
                      {top.length === 0 && <div className="text-sm text-muted-foreground">თამაშები დასრულდა</div>}
                      {top.map((x) => (
                        <Link key={x.pid} to={`/player/${x.pid}`} className="fc-player" title={`${x.week_left} თამაში × ${x.per_game} ქულა`}>
                          <Face pid={x.pid} pro={x.pro} size={34} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{x.name.split(" ").slice(1).join(" ") || x.name}</span>
                            <span className="block text-xs text-muted-foreground tabular">{x.week_left} თამაში, +{Math.round(x.week_expected)}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}

/* ───────── დარჩენილი თამაშები ───────── */

function GamesLeft() {
  const data = useData();
  const fan = useFans();
  const rows = Object.entries(data.projections?.teams ?? {})
    .map(([n, t]) => ({ n, ...t }))
    .sort((a, b) => b.games_left - a.games_left);
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.map((r) => r.games_left));
  return (
    <Section
      title="ვის რამდენი თამაში დარჩა ამ კვირაში"
      sub="ითვლება მხოლოდ ის თამაშები, რომლებიც 10 აქტიურ სლოტში მოხვდება. მარჯვნივ: მოსალოდნელი ქულა კვირის ბოლომდე."
    >
      <Card>
        <CardContent className="space-y-2 p-4">
          {rows.map((r) => (
            <div key={r.n} className="remaining-row grid grid-cols-[minmax(0,180px)_1fr_auto] items-center gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <TeamAvatar name={r.n} size={30} badge={false} />
                <span className="truncate">{clean(r.n)}</span>
              </span>
              <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="bar-fill h-full origin-left rounded-full" style={{ width: `${(r.games_left / max) * 100}%`, background: nbaTint(fan(r.n)) }} />
              </div>
              <span className="w-28 text-right text-xs text-muted-foreground tabular">
                <b className="text-foreground">{r.games_left}</b> თამაში · +{fmt(Math.round(r.remaining))}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </Section>
  );
}

/* ───────── თავისუფალი აგენტები ───────── */

function WaiverWatch() {
  const { waivers = [] } = useData();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"week" | "season">("week");
  const shown = waivers
    .filter((p) => `${p.name} ${p.pos} ${p.pro}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (mode === "week" ? b.week_expected - a.week_expected : b.per_game - a.per_game))
    .slice(0, 12);
  return (
    <Section
      title="თავისუფალი აგენტები"
      sub={mode === "week" ? "ვინ მოიტანს ყველაზე მეტს ამ კვირის დარჩენილ თამაშებში." : "ვისაც ყველაზე მაღალი ქულა აქვს თამაშზე."}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-card p-1">
            {(
              [
                ["week", "ამ კვირისთვის"],
                ["season", "სეზონისთვის"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => setMode(v)}
                className={cn("rounded-full px-3.5 py-1.5 text-sm transition-colors", mode === v ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {l}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="თავისუფალი აგენტის ძებნა" placeholder="ძებნა" className="w-32 bg-transparent text-sm outline-none" />
          </label>
        </div>
      }
    >
      {shown.length === 0 && <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">ასეთი თავისუფალი აგენტი ვერ მოიძებნა.</p>}
      <div className="tile-grid">
        {shown.map((p, i) => (
          <PlayerTile
            key={p.pid}
            pid={p.pid}
            name={p.name}
            pro={p.pro}
            rank={i + 1}
            value={mode === "week" ? fmt(p.week_expected) : p.per_game.toFixed(1)}
            label={mode === "week" ? "ამ კვირაში" : "თამაშზე"}
            note={<>{p.pos}, დარჩა {p.week_left} თამ.{p.injury && <b className="ml-1.5 text-loss">{injuryLabel(p.injury)}</b>}</>}
          />
        ))}
      </div>
    </Section>
  );
}

/* ───────── ტრეიდის ანალიზი ───────── */

function TradeSide({ managers, team, picked, onTeam, onToggle }: { managers: Manager[]; team: number; picked: number[]; onTeam: (v: number) => void; onToggle: (pid: number) => void }) {
  const m = managers[team];
  const roster = [...(m?.roster ?? [])].sort((a, b) => rosValue(b) - rosValue(a));
  return (
    <div className="overflow-hidden rounded-2xl bg-card">
      <div className="flex items-center gap-3 p-4 text-white" style={{ background: nbaSurface(m?.fan, 72) }}>
        {m && <TeamAvatar name={m.team} size={44} badge={false} />}
        <select aria-label="გუნდი" className="trade-select" value={team} onChange={(e) => onTeam(Number(e.target.value))}>
          {managers.map((x, i) => <option key={x.tid} value={i}>{clean(x.team)}</option>)}
        </select>
        <span className="shrink-0 text-sm tabular">{picked.length}/3</span>
      </div>
      <div className="trade-roster">
        {roster.map((p) => {
          const on = picked.includes(p.pid);
          return (
            <button key={p.pid} type="button" aria-pressed={on} disabled={!on && picked.length >= 3} onClick={() => onToggle(p.pid)} className="trade-pick">
              <Face pid={p.pid} pro={p.pro} size={40} />
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground tabular">
                  {p.per_game.toFixed(1)} თამაშზე, დარჩა {p.ros_games}
                  {p.injury && <b className="ml-1.5 text-loss">{injuryLabel(p.injury)}</b>}
                </span>
              </span>
              <span className="score text-base" title="მოსალოდნელი ქულა სეზონის ბოლომდე">{fmt(Math.round(rosValue(p)))}</span>
              <span className="trade-check" aria-hidden>{on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TradeAnalyzer() {
  const { managers } = useData();
  const [a, setA] = useState(0);
  const [b, setB] = useState(Math.min(1, managers.length - 1));
  const [pa, setPa] = useState<number[]>([]);
  const [pb, setPb] = useState<number[]>([]);
  const A = managers[a];
  const B = managers[b];
  const give = (A?.roster ?? []).filter((p) => pa.includes(p.pid));
  const get = (B?.roster ?? []).filter((p) => pb.includes(p.pid));
  const sum = (xs: RosterPlayer[], f: (p: RosterPlayer) => number) => xs.reduce((n, p) => n + f(p), 0);
  // პირველი გუნდისთვის: რას იღებს მინუს რას აძლევს (დარჩენილი სეზონის ქულები)
  const delta = sum(get, rosValue) - sum(give, rosValue);
  const perGame = sum(get, (p) => p.per_game) - sum(give, (p) => p.per_game);
  const total = Math.max(1, sum(get, rosValue) + sum(give, rosValue));
  const share = 0.5 + delta / (2 * total);
  const toggle = (set: React.Dispatch<React.SetStateAction<number[]>>) => (pid: number) =>
    set((x) => (x.includes(pid) ? x.filter((y) => y !== pid) : x.length < 3 ? [...x, pid] : x));

  return (
    <Section
      title="ტრეიდის ანალიზი"
      sub="თითო მხარეს 3 მოთამაშემდე. ფასდება დარჩენილი სეზონის მოსალოდნელი ქულით: ქულა თამაშზე × დარჩენილი თამაშები, ტრავმის გათვალისწინებით."
    >
      <div className="rounded-2xl bg-card p-5 sm:p-6" aria-live="polite">
        {!give.length || !get.length ? (
          <p className="text-sm text-muted-foreground">მონიშნე მოთამაშეები ორივე გუნდში და აქ გამოჩნდება, ვინ იგებს ტრეიდს.</p>
        ) : (
          <>
            <p className="text-lg font-semibold leading-snug sm:text-xl">
              {Math.abs(delta) < 150
                ? `თითქმის თანაბარი ტრეიდია: სხვაობა ${fmt(Math.round(Math.abs(delta)))} ქულა სეზონის ბოლომდე.`
                : `${clean(delta > 0 ? A.team : B.team)} იგებს დაახლოებით ${fmt(Math.round(Math.abs(delta)))} ქულას სეზონის ბოლომდე (${Math.abs(perGame).toFixed(1)} ქულა თამაშზე).`}
            </p>
            <div className="mt-4 flex h-2.5 gap-[3px] overflow-hidden rounded-full">
              <div className="transition-all duration-500" style={{ width: `${share * 100}%`, background: nbaTint(A.fan) }} />
              <div className="flex-1" style={{ background: nbaTint(B.fan === A.fan ? null : B.fan) }} />
            </div>
            <div className="mt-2 flex justify-between text-sm text-muted-foreground tabular">
              <span>{clean(A.team)} იღებს {fmt(Math.round(sum(get, rosValue)))}</span>
              <span className="text-right">{clean(B.team)} იღებს {fmt(Math.round(sum(give, rosValue)))}</span>
            </div>
            {give.length !== get.length && <p className="mt-3 text-sm text-muted-foreground">მოთამაშეების რაოდენობა განსხვავდება: ვინც მეტს იღებს, როსტერიდან ვინმე უნდა გაუშვას.</p>}
          </>
        )}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <TradeSide managers={managers} team={a} picked={pa} onTeam={(v) => { setA(v); setPa([]); }} onToggle={toggle(setPa)} />
        <TradeSide managers={managers} team={b} picked={pb} onTeam={(v) => { setB(v); setPb([]); }} onToggle={toggle(setPb)} />
      </div>
    </Section>
  );
}

const TABS = [
  ["week", "ამ კვირაში"],
  ["odds", "სეზონის შანსები"],
  ["waivers", "თავისუფალი აგენტები"],
  ["trade", "ტრეიდი"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function Analytics() {
  const data = useData();
  // ჩანართი ბმულშია (?tab=odds), რომ გაზიარება და ძველი /odds ბმული სწორ ადგილას მიდიოდეს
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.some(([id]) => id === params.get("tab")) ? (params.get("tab") as Tab) : "week";
  return (
    <div className="data-studio analytics-studio pb-8">
      <PageHeader title="ანალიტიკა" description="მატჩების პროგნოზი, სეზონის შანსები, თავისუფალი აგენტები და ტრეიდების შეფასება. ყველაფერი ESPN-ის მიმდინარე მონაცემებით.">
        <Updated at={data.updated_at} />
      </PageHeader>
      <div role="tablist" className="studio-tabs mb-7 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams(id === "week" ? {} : { tab: id }, { replace: true })}
            className={cn("relative whitespace-nowrap px-3 py-2.5 text-sm transition-colors", tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
            {tab === id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>
      <div key={tab} className="page-in space-y-10">
        {tab === "week" &&
          (data.projections ? (
            <>
              <MatchupPreview />
              <GamesLeft />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">პროგნოზი ჯერ არ არის ხელმისაწვდომი.</p>
          ))}
        {tab === "odds" && (
          <div>
            <SeasonOdds />
          </div>
        )}
        {tab === "waivers" && <WaiverWatch />}
        {tab === "trade" && <TradeAnalyzer />}
      </div>
    </div>
  );
}
