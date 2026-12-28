import "./season.css";
import "./podcast.css";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, Copy } from "lucide-react";
import type { LeagueData, RosterPlayer, SchedGame, WeekData, WeekPlayer } from "@/types";
import { useApi } from "@/lib/useApi";
import { useData } from "@/lib/league";
import { fmt, plain as clean } from "@/lib/format";
import { key, projectedWin } from "@/lib/season";
import { dayMonth, injuryLabel, outlookText } from "@/lib/injury";
import { useFans } from "@/lib/logos";
import { nbaSurface } from "@/lib/nba";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/layout/PageHeader";
import { TeamAvatar } from "@/components/league/team";
import PlayerTile, { Face } from "@/components/league/PlayerTile";

type Seg = { id: string; title: string; say: string[]; ask?: string; view?: ReactNode };
type Owned = WeekPlayer & { owner: string; avg: number };

const pts = (n: number) => fmt(Math.round(n));
const last = (n: string) => n.split(" ").slice(1).join(" ") || n;

/** მატჩის ორი მხარე, გამარჯვებული პირველი */
const sidesOf = (g: SchedGame) => {
  const s = [{ n: g.h, s: g.hs }, { n: g.a, s: g.as }].sort((a, b) => b.s - a.s);
  return { w: s[0], l: s[1], diff: s[0].s - s[1].s };
};

function Row({ p, value, sub }: { p: { pid: number; name: string; pro: string | null }; value?: ReactNode; sub: ReactNode }) {
  return (
    <Link to={`/player/${p.pid}`} className="pod-row">
      <Face pid={p.pid} pro={p.pro} size={42} />
      <span className="min-w-0 flex-1"><b>{p.name}</b><span>{sub}</span></span>
      {value != null && <span className="score text-xl">{value}</span>}
    </Link>
  );
}

function Match({ g, stars }: { g: SchedGame; stars: Map<string, Owned | undefined> }) {
  const fan = useFans();
  const { w, l } = sidesOf(g);
  return (
    <div className="pod-match">
      {[w, l].map((s, i) => {
        const best = stars.get(key(s.n));
        return (
          <div key={s.n} style={{ background: nbaSurface(i === 1 && fan(w.n) === fan(l.n) ? null : fan(s.n), 72) }}>
            <span className="flex min-w-0 items-center gap-2.5"><TeamAvatar name={s.n} size={32} badge={false} /><b className="truncate">{clean(s.n)}</b></span>
            <span className={cn("score text-4xl leading-none", i === 1 && "opacity-65")}>{pts(s.s)}</span>
            {best && <span className="truncate text-[13px] text-white/85">{last(best.name)} {pts(best.started)}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** ერთი კვირის გადაცემა: თემები მხოლოდ იმ მონაცემებიდან, რაც ESPN-ზე წერია */
function build(data: LeagueData, week: number, w: WeekData): Seg[] {
  const games = data.current.schedule.filter((g) => g.p === week && g.hs + g.as > 0);
  if (!games.length) return [];
  const roster = new Map<number, RosterPlayer>(data.managers.flatMap((m) => m.roster.map((p) => [p.pid, p] as const)));
  const all: Owned[] = w.teams.flatMap((t) => t.players.map((p) => ({ ...p, owner: t.name, avg: roster.get(p.pid)?.avg ?? 0 })));
  const started = all.filter((p) => p.games > 0).sort((a, b) => b.started - a.started);
  const team = (n: string) => w.teams.find((t) => key(t.name) === key(n));
  const stars = new Map(w.teams.map((t) => [key(t.name), started.find((p) => p.owner === t.name)]));
  const res = games.map((g) => ({ g, ...sidesOf(g) })).sort((a, b) => a.diff - b.diff);
  const scores = res.flatMap((r) => [r.w, r.l]).sort((a, b) => b.s - a.s);
  const close = res[0];
  const blow = res[res.length - 1];
  const segs: Seg[] = [];
  const verb = w.done ? "დაასრულა" : "აქვს ჯერჯერობით";

  segs.push({
    id: "intro",
    title: "შესავალი",
    say: [
      `კვირა ${week}. ყველაზე მეტი ქულა ${clean(scores[0].n)}-ს აქვს: ${pts(scores[0].s)}. ყველაზე ცოტა ${clean(scores[scores.length - 1].n)}-ს: ${pts(scores[scores.length - 1].s)}.`,
      `ყველაზე ახლო მატჩი: ${clean(close.w.n)} და ${clean(close.l.n)}, სხვაობა ${pts(close.diff)}. ყველაზე დიდი სხვაობა: ${clean(blow.w.n)} ${clean(blow.l.n)}-ს წინააღმდეგ, ${pts(blow.diff)}.`,
    ],
  });

  for (const r of res) {
    const beat = scores.filter((s) => s.n !== r.l.n && s.s < r.l.s).length;
    const bench = team(r.l.n)?.bench ?? 0;
    const [a, b] = [stars.get(key(r.w.n)), stars.get(key(r.l.n))];
    segs.push({
      id: `m-${key(r.w.n)}`,
      title: `${clean(r.w.n)} vs ${clean(r.l.n)}`,
      view: <Match g={r.g} stars={stars} />,
      say: [
        a ? `${clean(r.w.n)}: ${a.name}, ${pts(a.started)} ქულა ${a.games} თამაშში.${a.best ? ` საუკეთესო დღე ${dayMonth(a.best.date)}: ${pts(a.best.points)} (${a.best.line.PTS} PTS, ${a.best.line.REB} REB, ${a.best.line.AST} AST).` : ""}` : "",
        b ? `${clean(r.l.n)}: ${b.name}, ${pts(b.started)} ქულა ${b.games} თამაშში.` : "",
        w.done && bench > r.diff ? `${clean(r.l.n)}-ს სკამზე ${pts(bench)} ქულა დარჩა, სხვაობა კი მხოლოდ ${pts(r.diff)} იყო.` : "",
        w.done && beat >= 3 ? `ამ ქულით ${clean(r.l.n)} ლიგის კიდევ ${beat} გუნდს აჯობებდა, მაგრამ მეტოქეში არ გაუმართლა.` : "",
      ].filter(Boolean),
      ask: w.done && bench > r.diff ? "შემადგენლობის ბრალი იყო თუ უბრალოდ არ გაუმართლა?" : r === close ? "რამ გადაწყვიტა მატჩი?" : undefined,
    });
  }

  const top = started.slice(0, 3);
  const best = [...started].filter((p) => p.best).sort((a, b) => b.best!.points - a.best!.points)[0];
  segs.push({
    id: "stars",
    title: "კვირის გმირები",
    view: <div className="pod-tiles">{top.map((p, i) => <PlayerTile key={p.pid} rank={i + 1} pid={p.pid} name={p.name} pro={p.pro} owner={p.owner} value={pts(p.started)} label="ქულა" note={`${p.games} თამაში`} />)}</div>,
    say: best?.best ? [`კვირის საუკეთესო თამაში: ${best.name} (${clean(best.owner)}), ${dayMonth(best.best.date)}, ${best.best.opp}-ს წინააღმდეგ: ${pts(best.best.points)} ქულა. ${best.best.line.PTS} PTS, ${best.best.line.REB} REB, ${best.best.line.AST} AST, ${best.best.line.STL} STL, ${best.best.line.BLK} BLK.`] : [],
    ask: `${top[0] ? last(top[0].name) : "ის"} სეზონის MVP-ს კანდიდატია?`,
  });

  const flops = started.filter((p) => p.games >= 2 && p.avg >= 25).map((p) => ({ p, per: p.started / p.games })).filter((x) => x.per < x.p.avg).sort((a, b) => a.per / a.p.avg - b.per / b.p.avg).slice(0, 3);
  if (flops.length)
    segs.push({
      id: "flops",
      title: "ვინ ჩააგდო",
      view: <div>{flops.map(({ p, per }) => <Row key={p.pid} p={p} value={per.toFixed(0)} sub={`${clean(p.owner)}. თამაშზე ამ კვირაში, სეზონზე კი ${p.avg.toFixed(0)}`} />)}</div>,
      say: [`${flops[0].p.name} თამაშზე ${flops[0].per.toFixed(0)} ქულას აგროვებდა, სეზონის საშუალო კი ${flops[0].p.avg.toFixed(0)} აქვს.`],
      ask: "დროებითია, თუ დროა ტრეიდზე იფიქროს?",
    });

  const benched = [...all].filter((p) => p.bench > 0).sort((a, b) => b.bench - a.bench).slice(0, 3);
  const lazy = [...w.teams].sort((a, b) => b.bench - a.bench)[0];
  if (benched.length && lazy.bench > 0)
    segs.push({
      id: "bench",
      title: "სკამზე დარჩენილი ქულები",
      view: <div>{benched.map((p) => <Row key={p.pid} p={p} value={pts(p.bench)} sub={`${clean(p.owner)}, სკამზე იჯდა`} />)}</div>,
      say: [`ყველაზე მეტი ქულა სკამზე ${clean(lazy.name)}-ს დარჩა: ${pts(lazy.bench)}. კვირა კი ${pts(lazy.total)} ქულით ${verb}.`],
      ask: "სწორად აირჩიეს, ვინ ეთამაშებინათ?",
    });

  const until = w.to ? new Date(new Date(`${w.to}T12:00:00Z`).getTime() + 2 * 864e5).toISOString() : "";
  const trades = (data.trades?.current ?? []).filter((t) => w.from && t.date >= w.from && t.date < until);
  trades.forEach((t, i) =>
    segs.push({
      id: `t-${i}-${t.date}`,
      title: `ტრეიდი: ${t.sides.map((s) => clean(s.team)).join(" და ")}`,
      view: <div className="grid gap-x-8 sm:grid-cols-2">{t.sides.map((s) => <div key={s.team}><p className="mb-1 text-xs text-muted-foreground">{clean(s.team)} გასცა</p>{s.gives.map((g) => { const r = g.pid ? roster.get(g.pid) : undefined; return <Row key={g.name} p={{ pid: g.pid ?? 0, name: g.name, pro: r?.pro ?? null }} value={r ? r.avg.toFixed(0) : undefined} sub={r ? "სეზონის საშუალო" : "ლიგაში აღარ არის"} />; })}</div>)}</div>,
      say: [`${dayMonth(t.date)}. ${t.sides.map((s) => `${clean(s.team)} გასცა: ${s.gives.map((g) => g.name).join(", ")}`).join(". ")}.${t.pending ? " ჯერ განხილვაშია." : ""}`],
      ask: "ვინ მოიგო ეს ტრეიდი?",
    }),
  );

  // დღევანდელი ამბები ძველ კვირას არ ეხება
  const now = data.projections?.week ?? data.current.week;
  if (week >= now - 1) {
    const hurt = data.managers.flatMap((m) => m.roster.filter((p) => p.injury).map((p) => ({ ...p, owner: m.team }))).sort((a, b) => b.per_game - a.per_game).slice(0, 5);
    if (hurt.length)
      segs.push({
        id: "injuries",
        title: "ვინ აკლია ლიგას",
        view: <div>{hurt.map((p) => <Row key={p.pid} p={p} value={<span className="text-sm text-loss">{injuryLabel(p.injury!)}</span>} sub={`${clean(p.owner)}. ${p.outlook ? outlookText(p.outlook) : ""}`} />)}</div>,
        say: [`ყველაზე დიდი დანაკლისი: ${hurt[0].name} (${clean(hurt[0].owner)}), საშუალოდ ${hurt[0].avg.toFixed(0)} ქულა თამაშზე.`],
        ask: "ვის დაარტყა ტრავმებმა ყველაზე მეტად?",
      });
    const next = data.current.schedule.filter((g) => g.p === now && !g.done);
    const odds = next.map((g) => ({ g, p: projectedWin(data, g.h, g.a) })).filter((x): x is { g: SchedGame; p: number } => x.p != null);
    if (odds.length) {
      const tight = odds.reduce((a, b) => (Math.abs(b.p - 0.5) < Math.abs(a.p - 0.5) ? b : a));
      segs.push({
        id: "next",
        title: `კვირა ${now}: ვინ მოიგებს`,
        view: <div>{odds.map(({ g, p }) => { const h = Math.round(p * 100); return <div key={g.h} className="pod-odds"><span className={cn(h < 50 && "text-muted-foreground")}>{clean(g.h)}</span><b className="score">{h}% : {100 - h}%</b><span className={cn("text-right", h > 50 && "text-muted-foreground")}>{clean(g.a)}</span></div>; })}</div>,
        say: [`ყველაზე თანაბარი მატჩია ${clean(tight.g.h)} და ${clean(tight.g.a)}. პროცენტები ჩვენი გამოთვლილია: დარჩენილი თამაშებით, საშუალოებით და ტრავმებით.`],
        ask: "თითოეულმა დაასახელოს თავისი გამარჯვებულები.",
      });
    }
  }
  return segs;
}

const store = (k: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

function Show({ data, week }: { data: LeagueData; week: number }) {
  const { state } = useApi<WeekData>(`/api/day?week=${week}`);
  const k = `wcf-pod-${data.current.label}-${week}`;
  const [done, setDone] = useState(() => store(k));
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(k, JSON.stringify(done));
    } catch {
      /* private mode */
    }
  }, [k, done]);
  if (state.status === "error") return <p className="text-sm text-loss">ვერ ჩაიტვირთა: {state.message}</p>;
  if (state.status === "loading") return <div className="space-y-4" role="status" aria-label="გადაცემა მზადდება"><Skeleton className="h-28" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;
  const segs = build(data, week, state.data);
  if (!segs.length) return <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">ამ კვირაში ჯერ არავის უთამაშია.</p>;
  const toggle = (id: string) => setDone(done.includes(id) ? done.filter((x) => x !== id) : [...done, id]);
  const left = segs.filter((s) => !done.includes(s.id)).length;
  const copy = async () => {
    const text = segs.map((s, i) => [`${i + 1}. ${s.title}`, ...s.say, s.ask && `კითხვა: ${s.ask}`].filter(Boolean).join("\n")).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ბრაუზერმა არ დაუშვა */
    }
  };
  return (
    <div className="pod">
      <nav className="pod-plan" aria-label="გადაცემის გეგმა">
        <div className="flex items-baseline justify-between gap-3"><h2>გეგმა</h2><span className="text-xs text-muted-foreground">{left ? `დარჩა ${left} თემა` : "ყველაფერი ითქვა"}</span></div>
        <ol>
          {segs.map((s) => <li key={s.id}><a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className={cn(done.includes(s.id) && "is-done")}>{s.title}</a></li>)}
        </ol>
        <button type="button" onClick={copy} className="pod-copy">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "დაკოპირდა" : "ტექსტის კოპირება"}</button>
      </nav>
      <div className="min-w-0 space-y-4">
        {!state.data.done && <p className="rounded-2xl bg-card px-5 py-4 text-sm text-muted-foreground">ეს კვირა ჯერ არ დასრულებულა, ციფრები კიდევ შეიცვლება.</p>}
        {segs.map((s, i) => {
          const ok = done.includes(s.id);
          return (
            <section key={s.id} id={s.id} className={cn("pod-seg", ok && "is-done")}>
              <header>
                <span className="score">{i + 1}</span>
                <h2>{s.title}</h2>
                <button type="button" aria-pressed={ok} onClick={() => toggle(s.id)}><Check className="h-4 w-4" />{ok ? "ითქვა" : "ვთქვით"}</button>
              </header>
              {s.view}
              {s.say.map((t) => <p key={t} className="pod-say">{t}</p>)}
              {s.ask && <p className="pod-ask">{s.ask}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Podcast: კვირის გადაცემის მზა გეგმა */
export default function Podcast() {
  const data = useData();
  const weeks = [...new Set(data.current.schedule.filter((g) => g.hs + g.as > 0).map((g) => g.p))].sort((a, b) => a - b);
  const finished = weeks.filter((w) => data.current.schedule.some((g) => g.p === w && g.done));
  const [picked, setPicked] = useState<number | null>(null);
  const week = picked ?? finished[finished.length - 1] ?? weeks[weeks.length - 1];
  return (
    <div className="pb-10">
      <PageHeader title="Podcast" description="კვირის გადაცემის მზა გეგმა: რაზე ისაუბროთ, ზუსტი ციფრები და საკამათო კითხვები." />
      {week == null ? <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">თემები პირველი თამაშების შემდეგ გამოჩნდება.</p> : (
        <>
          <div className="wk-strip mb-5" role="group" aria-label="კვირა">
            {weeks.map((w) => <button key={w} type="button" aria-pressed={w === week} aria-label={`კვირა ${w}`} onClick={() => setPicked(w)}>{w}{!finished.includes(w) && <i aria-hidden />}</button>)}
          </div>
          <Show key={week} data={data} week={week} />
        </>
      )}
    </div>
  );
}
