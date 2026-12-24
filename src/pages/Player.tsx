import "./player.css";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeftRight, ArrowUp, Check, Copy } from "lucide-react";
import type { CareerTable, LeagueData, PlayerCard } from "@/types";
import { useApi } from "@/lib/useApi";
import { normalizePlayer } from "@/lib/normalize";
import { useData } from "@/lib/league";
import { clean, fmt, plain } from "@/lib/format";
import { injuryLabel } from "@/lib/injury";
import { headshot } from "@/lib/logos";
import { nbaCode, nbaLogo, nbaSurface, nbaTeam } from "@/lib/nba";
import { backToBacks, highs, leagueRank, mean, opponents, shape, sources, splits, talkingPoints, tbilisi, usDay, type Game } from "@/lib/playerStats";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { ownedPlayers } from "@/components/league/ThisSeason";
import { TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";

const LINE = ["PTS", "REB", "AST", "STL", "BLK", "3PM", "TO", "FG%", "FT%", "MIN"] as const;
const val = (k: string, v: number | undefined) => (v == null ? "-" : k.includes("%") ? (v * 100).toFixed(1) : v.toFixed(1));
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "numeric", year: "numeric" }).replace(/\//g, ".");

function Section({ title, sub, action, children, className }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl bg-card p-5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold leading-snug tracking-tight">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const Scroll = ({ children }: { children: ReactNode }) => <div className="overflow-x-auto [scrollbar-width:thin]">{children}</div>;
const Logo = ({ pro, className }: { pro: string; className?: string }) => <img src={nbaLogo(nbaCode(pro))} alt="" loading="lazy" className={cn("h-6 w-6 shrink-0 object-contain", className)} />;

function Photo({ pid, name }: { pid: number; name: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return <img src={headshot(pid)} alt={name} onError={() => setBroken(true)} className="pl-photo" />;
}

function Hero({ p, data }: { p: PlayerCard; data: LeagueData }) {
  const [first, ...rest] = p.name.split(" ");
  const rank = leagueRank(p, data);
  const s = p.season;
  const strip: [string, string][] = [
    ["ქულა თამაშზე", s.gp ? String(s.avg) : "-"],
    ["სეზონის ჯამი", s.total ? fmt(s.total) : "-"],
    ["ადგილი ლიგაში", rank ? `#${rank.total}` : "-"],
    ["პოზიციაზე", p.pos_rank ? `#${p.pos_rank}` : "-"],
    ["თამაშები", String(s.gp)],
    ["ჰყავთ ESPN-ზე", p.owned != null ? `${Math.round(p.owned)}%` : "-"],
    ["საშ. დრაფტის პიკი", p.adp ? String(p.adp) : "-"],
  ];
  return (
    <section className="pl-hero hero-in" style={{ background: nbaSurface(p.pro ? nbaCode(p.pro) : null, 72) }}>
      <div className="pl-hero-main">
        <div className="pl-hero-text min-w-0">
          <h1>{rest.length > 0 && <span>{first}</span>}{rest.join(" ") || first}</h1>
          <div className="pl-meta">
            {p.pro && <span className="flex items-center gap-2"><Logo pro={p.pro} />{nbaTeam(p.pro)?.name ?? p.pro}</span>}
            <span>{[p.pos, p.jersey && `#${p.jersey}`].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {p.owner ? (
              <Link to={`/team/${p.owner.tid}`} className="pl-chip hover:underline"><TeamAvatar name={p.owner.team} size={22} badge={false} />{clean(p.owner.team)}</Link>
            ) : (
              <span className="pl-chip !pl-3">თავისუფალი აგენტი</span>
            )}
            {p.injury && (
              <span className="pl-chip !bg-white !pl-3 !text-[#b3122b]">{injuryLabel(p.injury)}{p.return && `, ბრუნდება ~${p.return.slice(5, 10).split("-").reverse().join(".")}`}</span>
            )}
          </div>
        </div>
        <Photo pid={p.pid} name={p.name} />
      </div>
      <dl className="pl-strip">
        {strip.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="score">{value}</dd></div>)}
      </dl>
    </section>
  );
}

/** პოდკასტისთვის მზა ფაქტები; ღილაკი ყველას ტექსტად აკოპირებს */
function TalkingPoints({ p, data }: { p: PlayerCard; data: LeagueData }) {
  const points = talkingPoints(p, data);
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);
  if (!points.length) return null;
  const copy = async () => {
    const head = [p.name, nbaTeam(p.pro)?.name ?? p.pro, p.pos, p.owner ? clean(p.owner.team) : "თავისუფალი აგენტი", p.injury && injuryLabel(p.injury)].filter(Boolean).join(" · ");
    const line = p.season.line ? `საშუალოები: ${LINE.map((k) => `${val(k, p.season.line?.[k])} ${k}`).join(", ")}` : "";
    try {
      await navigator.clipboard.writeText([head, line, "", ...points.map((x) => `• ${x.topic}: ${x.text}`)].join("\n"));
      setCopied("ok");
    } catch {
      setCopied("error");
    }
    window.setTimeout(() => setCopied(null), 2000);
  };
  return (
    <Section
      title="პოდკასტისთვის"
      sub="მთავარი ფაქტები, რომ ეთერში პირდაპირ თქვათ"
      action={
        <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-2 rounded-full bg-secondary px-4 text-[13px] font-medium transition-colors hover:bg-white/[0.14]">
          {copied === "ok" ? <Check className="h-4 w-4 text-win" /> : <Copy className="h-4 w-4" />}
          <span aria-live="polite">{copied === "ok" ? "დაკოპირდა" : copied === "error" ? "ვერ დაკოპირდა" : "ტექსტის კოპირება"}</span>
        </button>
      }
    >
      <dl className="pl-points">
        {points.map((x) => <div key={x.topic}><dt>{x.topic}</dt><dd>{x.text}</dd></div>)}
      </dl>
    </Section>
  );
}

/** თამაშების ფანტაზი ქულები სვეტებად, საშუალოს ხაზით */
function Form({ games, avg }: { games: Game[]; avg: number }) {
  const [range, setRange] = useState(10);
  const list = games.slice(0, range).reverse();
  const max = Math.max(...list.map((g) => g.fpts), avg, 1);
  const recent = mean(list.map((g) => g.fpts));
  const ranges = [5, 10, 20, games.length].filter((n, i, a) => n <= games.length && a.indexOf(n) === i);
  // სვეტების ზედა 82%, დანარჩენი ციფრებს რჩება
  const h = (v: number) => `${Math.max(1, (v / max) * 82)}%`;
  return (
    <Section
      title="ფორმა"
      sub={`ამ ${list.length} თამაშის საშუალო ${recent.toFixed(1)}, სეზონის ${avg}`}
      action={
        <div role="group" aria-label="თამაშების რაოდენობა" className="flex gap-1 rounded-full bg-secondary p-1">
          {ranges.map((n) => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)} className={cn("rounded-full px-3 py-1 text-xs", range === n ? "bg-foreground font-semibold text-background" : "text-muted-foreground hover:text-foreground")}>{n === games.length ? "სულ" : n}</button>)}
        </div>
      }
    >
      <div className={cn("pl-chart", list.length > 12 && "is-dense")}>
        <div className="pl-avg" style={{ bottom: `calc((100% - 24px) * ${(avg / max) * 0.82} + 24px)` }} />
        {list.map((g) => (
          <div key={g.sp} className={cn("pl-bar", g.fpts >= avg && "is-up")} title={`${usDay(g.date)}, მეტოქე ${g.opp}: ${g.fpts}`}>
            <span className="flex min-h-0 flex-1 flex-col justify-end">{list.length <= 20 && <b>{Math.round(g.fpts)}</b>}<i style={{ height: h(g.fpts) }} /></span>
            <small>{g.opp}</small>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Averages({ p }: { p: PlayerCard }) {
  const line = p.season.gp ? p.season.line : null;
  const per36 = line?.MIN ? Object.fromEntries(LINE.map((k) => [k, k.includes("%") ? line[k] : (line[k] * 36) / line.MIN])) : null;
  const rows: [string, number | null, Record<string, number> | null | undefined][] = [
    [p.season.label, p.season.gp ? p.season.avg : null, line],
    ["36 წუთზე", line?.MIN ? (p.season.avg * 36) / line.MIN : null, per36],
    ["ESPN პროგნოზი", p.projection?.avg ?? null, p.projection?.line],
    ...(p.last_season ? [[p.last_season.season, p.last_season.avg, p.last_season.line] as [string, number, Record<string, number> | null | undefined]] : []),
  ];
  return (
    <Section title="საშუალოები თამაშზე" sub="ეს სეზონი, პროგნოზი და შარშანდელი">
      <Scroll>
        <table className="pl-table min-w-[680px]">
          <thead><tr><th /><th>ფანტაზი</th>{LINE.map((k) => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>
            {rows.map(([label, fp, l], i) => (
              <tr key={label} className={i ? "text-muted-foreground" : ""}>
                <td className="text-[13px]">{label}</td>
                <td className="is-key">{fp == null ? "-" : fp.toFixed(1)}</td>
                {LINE.map((k) => <td key={k}>{l ? val(k, l[k]) : "-"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
    </Section>
  );
}

function Sources({ p, data }: { p: PlayerCard; data: LeagueData }) {
  const rows = sources(p, data);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r.value)));
  return (
    <Section title="საიდან მოდის ქულები" sub="საშუალოდ თამაშზე, ჩვენი ლიგის წესებით">
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1.5 flex justify-between gap-3 text-[13px]"><span>{r.label}</span><b className={cn("tabular", r.value < 0 && "text-loss")}>{r.value > 0 ? "+" : ""}{r.value.toFixed(1)}</b></div>
            <div className="h-1.5 rounded-full bg-white/[0.07]"><div className={cn("h-full rounded-full", r.value < 0 ? "bg-loss" : "bg-foreground")} style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Upcoming({ p, week }: { p: PlayerCard; week?: { week_left?: number; week_expected?: number } }) {
  return (
    <Section title="შემდეგი თამაშები" sub="დრო თბილისით, თარიღი ამერიკული">
      {week && (
        <div className="mb-3 flex gap-8">
          <div><div className="score text-3xl">{week.week_left ?? 0}</div><div className="text-xs text-muted-foreground">დარჩა ამ კვირაში</div></div>
          <div><div className="score text-3xl">{Math.round(week.week_expected ?? 0)}</div><div className="text-xs text-muted-foreground">მოსალოდნელი ქულა</div></div>
        </div>
      )}
      {p.upcoming.length ? p.upcoming.map((g) => {
        const met = p.games.filter((x) => x.opp === g.opp);
        return (
          <div key={g.sp} className="flex items-center gap-3 border-t py-2.5 text-sm">
            {g.opp && <Logo pro={g.opp} />}
            <span className="min-w-0 flex-1"><b className="font-semibold">{g.opp}</b>{met.length > 0 && <span className="ml-2 text-xs text-muted-foreground">წელს {mean(met.map((x) => x.fpts)).toFixed(1)}</span>}</span>
            <span className="text-xs text-muted-foreground">{usDay(g.date)}</span>
            <span className="w-11 text-right tabular">{tbilisi(g.date)}</span>
          </div>
        );
      }) : <p className="text-sm text-muted-foreground">განრიგი ჯერ არ ჩანს.</p>}
    </Section>
  );
}

function Bio({ p }: { p: PlayerCard }) {
  const b = p.bio;
  if (!b) return null;
  const feet = b.height?.match(/(\d+)' ?(\d+)?/);
  const cm = feet ? Math.round((Number(feet[1]) * 12 + Number(feet[2] ?? 0)) * 2.54) : null;
  const kg = b.weight ? Math.round(parseInt(b.weight, 10) * 0.4536) : null;
  const year = b.experience?.match(/\d+/)?.[0];
  const pick = b.draft?.match(/^(\d+): Rd (\d+), Pk (\d+) \((.+)\)$/);
  const rows = ([
    ["ასაკი", b.age ? `${b.age}${b.born ? ` (${b.born.split("/").map((x) => x.padStart(2, "0")).join(".")})` : ""}` : null],
    ["სიმაღლე", cm ? `${cm} სმ (${b.height})` : null],
    ["წონა", kg ? `${kg} კგ` : null],
    ["დაბადების ადგილი", b.birthplace],
    ["კოლეჯი", b.college],
    ["NBA-ში", year ? `${year === "1" ? "პირველი" : `მე-${year}`} სეზონი` : b.experience],
    ["NBA დრაფტი", pick ? `${pick[1]}, რაუნდი ${pick[2]}, პიკი ${pick[3]} (${pick[4]})` : b.draft],
  ] as [string, string | null][]).filter(([, v]) => v);
  return (
    <Section title="ვინ არის">
      <dl className="-mt-2 text-sm">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b py-2.5 last:border-0 last:pb-0"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
      </dl>
    </Section>
  );
}

const News = ({ list }: { list: PlayerCard["news"] }) => (
  <div>
    {list.map((n, i) => (
      <article key={i} className="border-t py-4 first:border-0 first:pt-0 last:pb-0">
        {n.date && <time className="text-xs text-muted-foreground">{date(n.date)}</time>}
        <h3 className="mt-1 text-[15px] font-semibold leading-snug">{n.headline}</h3>
        {n.story && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">{n.story}</p>}
      </article>
    ))}
  </div>
);

const COLS: { id: string; get: (g: Game) => number; show?: (g: Game) => string }[] = [
  { id: "ფანტაზი", get: (g) => g.fpts },
  ...(["MIN", "PTS", "REB", "AST", "STL", "BLK", "3PM", "TO"] as const).map((k) => ({ id: k, get: (g: Game) => g.line[k] })),
  { id: "FG", get: (g) => (g.line.FGA ? g.line.FGM / g.line.FGA : 0), show: (g) => `${g.line.FGM}/${g.line.FGA}` },
  { id: "FT", get: (g) => (g.line.FTA ? g.line.FTM / g.line.FTA : 0), show: (g) => `${g.line.FTM}/${g.line.FTA}` },
];

/** ყველა თამაში; სვეტის სათაურზე დაჭერით ლაგდება */
function GameLog({ games, avg }: { games: Game[]; avg: number }) {
  const [sort, setSort] = useState<{ id: string; dir: 1 | -1 }>({ id: "date", dir: -1 });
  const b2b = useMemo(() => new Set(backToBacks(games).map((g) => g.sp)), [games]);
  const get = COLS.find((c) => c.id === sort.id)?.get ?? ((g: Game) => g.sp);
  const list = [...games].sort((a, b) => (get(a) - get(b)) * sort.dir || b.sp - a.sp);
  const head = (id: string, label: string) => (
    <th key={id} aria-sort={sort.id === id ? (sort.dir < 0 ? "descending" : "ascending") : undefined}>
      <button type="button" onClick={() => setSort({ id, dir: sort.id === id && sort.dir < 0 ? 1 : -1 })} className="inline-flex items-center gap-1">
        {label}{sort.id === id && (sort.dir < 0 ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
      </button>
    </th>
  );
  return (
    <Section title="ყველა თამაში" sub={`${games.length} თამაში. სვეტის სათაურს დააჭირე, რომ დაალაგო. B2B: ზედიზედ მეორე დღე.`}>
      <Scroll>
        <table className="pl-table min-w-[860px]">
          <thead><tr>{head("date", "დღე")}<th className="!text-left">მეტოქე</th><th className="!text-left">შედეგი</th>{COLS.map((c) => head(c.id, c.id))}</tr></thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.sp}>
                <td className="text-[13px] text-muted-foreground">{usDay(g.date)}{b2b.has(g.sp) && <span className="ml-1.5 text-[11px]">B2B</span>}</td>
                <td className="!text-left"><span className="flex items-center gap-2">{g.opp && <Logo pro={g.opp} className="h-5 w-5" />}{g.home === false && "@ "}{g.opp}</span></td>
                <td className="!text-left text-[13px]">{g.won == null ? "-" : <><b className={g.won ? "text-win" : "text-loss"}>{g.won ? "მოგ." : "წაგ."}</b> {g.score}</>}</td>
                {COLS.map((c, i) => <td key={c.id} className={cn(i === 0 && "is-key", i === 0 && g.fpts >= avg && "!text-win")}>{c.show ? c.show(g) : c.get(g)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
    </Section>
  );
}

function Splits({ games }: { games: Game[] }) {
  const all = splits(games);
  return (
    <Section title="ჭრილები" sub="როდის თამაშობს უკეთ">
      <Scroll>
        <table className="pl-table min-w-[800px]">
          <thead><tr><th /><th>თამაში</th><th>ფანტაზი</th><th>სხვაობა</th>{LINE.map((k) => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>
            {all.map((s, i) => {
              const d = s.fpts - all[0].fpts;
              return (
                <tr key={s.label}>
                  <td className="text-[13px]">{s.label}</td><td className="text-muted-foreground">{s.gp}</td><td className="is-key">{s.fpts.toFixed(1)}</td>
                  <td className={i === 0 ? "text-muted-foreground" : d >= 0 ? "text-win" : "text-loss"}>{i === 0 ? "-" : `${d >= 0 ? "+" : ""}${d.toFixed(1)}`}</td>
                  {LINE.map((k) => <td key={k} className="text-muted-foreground">{val(k, s.line[k])}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Scroll>
    </Section>
  );
}

function Opponents({ games }: { games: Game[] }) {
  return (
    <Section title="მეტოქეების მიხედვით" sub="საშუალო ფანტაზი ქულით">
      <Scroll>
        <table className="pl-table min-w-[460px]">
          <thead><tr><th>მეტოქე</th><th>თამაში</th><th>ფანტაზი</th><th>საუკეთესო</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead>
          <tbody>
            {opponents(games).map((o) => (
              <tr key={o.opp}>
                <td><span className="flex items-center gap-2"><Logo pro={o.opp} className="h-5 w-5" />{o.opp}</span></td>
                <td className="text-muted-foreground">{o.gp}</td><td className="is-key">{o.fpts.toFixed(1)}</td><td>{o.best}</td>
                {["PTS", "REB", "AST"].map((k) => <td key={k} className="text-muted-foreground">{o.line[k].toFixed(1)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
    </Section>
  );
}

function Highs({ games }: { games: Game[] }) {
  return (
    <Section title="სეზონის რეკორდები" sub="საუკეთესო მაჩვენებელი ერთ თამაშში">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {highs(games).map((h) => (
          <div key={h.label} className="rounded-xl bg-white/[0.045] p-3.5">
            <div className="text-xs text-muted-foreground">{h.label}</div>
            <div className="score mt-1 text-2xl">{h.value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{h.game.opp}, {usDay(h.game.date, false)}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Consistency({ games }: { games: Game[] }) {
  const s = shape(games);
  const rows: [string, string, string][] = [
    ["ცუდ დღეს", String(s.floor), "5 თამაშიდან 4-ში ამაზე მეტია"],
    ["კარგ დღეს", String(s.ceiling), "5 თამაშიდან 1-ში ამაზე მეტია"],
    ["გადახრა", `±${s.sd.toFixed(1)}`, "რაც ნაკლებია, მით სტაბილურია"],
    ["საშუალოზე მეტი", `${s.above}/${games.length}`, "თამაშების რაოდენობა"],
    ["დაბლ-დაბლი", String(s.dd), "სეზონში"],
    ["ტრიპლ-დაბლი", String(s.td), "სეზონში"],
  ];
  return (
    <Section title="სტაბილურობა">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {rows.map(([k, v, note]) => <div key={k} className="rounded-xl bg-white/[0.045] p-3.5"><div className="text-xs text-muted-foreground">{k}</div><div className="score mt-1 text-2xl">{v}</div><div className="mt-1 text-xs leading-snug text-muted-foreground">{note}</div></div>)}
      </div>
    </Section>
  );
}

/** შედარება ლიგის სხვა მოთამაშესთან */
function Compare({ p, data }: { p: PlayerCard; data: LeagueData }) {
  const others = ownedPlayers(data).filter((x) => x.pid !== p.pid && x.gp && x.season_line).sort((a, b) => b.avg - a.avg);
  const near = [...others].sort((a, b) => Math.abs(a.avg - p.season.avg) - Math.abs(b.avg - p.season.avg))[0];
  const [pid, setPid] = useState<number | null>(null);
  const o = others.find((x) => x.pid === pid) ?? near;
  if (!o || !p.season.line) return null;
  const rows: [string, number, number][] = [
    ["ფანტაზი", p.season.avg, o.avg],
    ["ჯამი", p.season.total, o.total ?? 0],
    ["თამაშები", p.season.gp, o.gp ?? 0],
    ...LINE.map((k) => [k, p.season.line?.[k] ?? 0, (o.season_line as Record<string, number> | null | undefined)?.[k] ?? 0] as [string, number, number]),
  ];
  const show = (k: string, v: number) => (k === "ჯამი" || k === "თამაშები" ? fmt(v) : val(k, v));
  return (
    <Section
      title="შედარება"
      sub="ვინ სჯობს: ამ სეზონის საშუალოები"
      action={
        <select aria-label="მოთამაშე შესადარებლად" value={o.pid} onChange={(e) => setPid(Number(e.target.value))} className="h-10 max-w-full bg-secondary px-3 text-sm">
          {others.map((x) => <option key={x.pid} value={x.pid}>{x.name} ({x.avg})</option>)}
        </select>
      }
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 text-sm">
        <b className="pb-2 text-right">{p.name}</b><span /><Link to={`/player/${o.pid}`} className="pb-2 font-semibold hover:underline">{o.name}</Link>
        {rows.map(([k, a, b]) => {
          const better = k === "TO" ? a < b : a > b;
          return (
            <div key={k} className="col-span-3 grid grid-cols-subgrid items-center border-t py-2 tabular">
              <span className={cn("text-right text-base", a !== b && better ? "font-bold" : "text-muted-foreground")}>{show(k, a)}</span>
              <span className="min-w-16 text-center text-xs text-muted-foreground">{k}</span>
              <span className={cn("text-base", a !== b && !better ? "font-bold" : "text-muted-foreground")}>{show(k, b)}</span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Career({ title, sub, t }: { title: string; sub: string; t?: CareerTable }) {
  if (!t?.rows.length) return null;
  return (
    <Section title={title} sub={sub}>
      <Scroll>
        <table className="pl-table min-w-[760px]">
          <thead><tr><th>სეზონი</th><th className="!text-left">გუნდი</th>{t.labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
          <tbody>
            {t.rows.map((r, i) => <tr key={`${r.season}-${r.team}-${i}`} className={i ? "text-muted-foreground" : ""}><td>{r.season}</td><td className="!text-left">{r.team}</td>{r.stats.map((v, j) => <td key={j}>{v}</td>)}</tr>)}
            {t.total.length > 0 && <tr className="font-semibold"><td>კარიერა</td><td />{t.total.map((v, j) => <td key={j}>{v}</td>)}</tr>}
          </tbody>
        </table>
      </Scroll>
    </Section>
  );
}

const TABS = [["overview", "მიმოხილვა"], ["games", "თამაშები"], ["stats", "სტატისტიკა"], ["career", "კარიერა"], ["league", "ლიგაში"], ["news", "სიახლეები"]] as const;
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">{children}</p>;

export default function Player() {
  const { pid } = useParams();
  const data = useData();
  const [params, setParams] = useSearchParams();
  const { state } = useApi<PlayerCard>(`/api/player?pid=${pid}`, 30_000);
  const tab = TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "overview";

  if (state.status === "loading")
    return (
      <div className="space-y-4 pt-6" role="status" aria-label="მოთამაშე იტვირთება">
        <Skeleton className="h-80 rounded-3xl" />
        <Skeleton className="h-10 w-96 max-w-full" />
        <Skeleton className="h-72" />
      </div>
    );
  if (state.status === "error") return <div className="mt-10 max-w-xl rounded-2xl bg-card p-6"><p className="font-medium">მოთამაშის მონაცემები ვერ ჩაიტვირთა</p><p className="mt-1 text-sm text-muted-foreground">{state.message}</p></div>;

  const p = normalizePlayer(state.data);
  const s = p.season;
  const week = data.managers.flatMap((m) => m.roster).find((r) => r.pid === p.pid) ?? data.waivers.find((w) => w.pid === p.pid);
  const played = p.games.length > 0;
  const none = <Empty>ამ სეზონში ჯერ არ უთამაშია.</Empty>;
  const stories = p.news.filter((n) => n.story);

  return (
    <div className="pl space-y-4 pb-8 pt-6">
      <Hero p={p} data={data} />
      <div role="tablist" aria-label="მოთამაშის დეტალები" className="pl-tabs">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === "overview" ? {} : { tab: id }, { replace: true })}>{label}</button>
        ))}
      </div>

      <div key={tab} role="tabpanel" className="page-in space-y-4">
        {tab === "overview" && (
          <>
            <TalkingPoints p={p} data={data} />
            {stories[0] && <Section title="ბოლო ამბავი" sub="ESPN, ინგლისურად"><News list={stories.slice(0, 1)} /></Section>}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-4">
                {played ? <Form key={p.pid} games={p.games} avg={s.avg} /> : none}
                <Averages p={p} />
                {played && <Highs games={p.games} />}
              </div>
              <div className="min-w-0 space-y-4">
                <Upcoming p={p} week={week} />
                <Bio p={p} />
              </div>
            </div>
          </>
        )}
        {tab === "games" && (played ? <><GameLog games={p.games} avg={s.avg} /><Opponents games={p.games} /></> : none)}
        {tab === "stats" && (played ? (
          <>
            <Splits games={p.games} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-4"><Sources p={p} data={data} /><Consistency games={p.games} /></div>
              <Compare key={p.pid} p={p} data={data} />
            </div>
          </>
        ) : none)}
        {tab === "career" && (
          <>
            {p.awards.length > 0 && (
              <Section title="ჯილდოები">
                <div className="grid gap-x-9 sm:grid-cols-2">
                  {p.awards.map((a) => <div key={a.name} className="flex items-baseline justify-between gap-4 border-t py-3 text-sm"><span className="font-medium">{a.name}{a.count > 1 && <b className="ml-2 text-gold">×{a.count}</b>}</span><span className="text-right text-xs text-muted-foreground">{a.seasons.join(", ")}</span></div>)}
                </div>
              </Section>
            )}
            <Career title="საშუალოები სეზონებად" sub="NBA-ს რეგულარული სეზონი, თამაშზე" t={p.career?.averages} />
            <Career title="ჯამი სეზონებად" sub="NBA-ს რეგულარული სეზონი" t={p.career?.totals} />
            <Career title="დამატებით" sub="DD2: დაბლ-დაბლი, TD3: ტრიპლ-დაბლი, DQ: ფოლებით გასვლა, TECH: ტექნიკური ფოლი" t={p.career?.miscellaneous} />
            {!p.career && !p.awards.length && <Empty>კარიერის მონაცემები ახლა ვერ ჩაიტვირთა ან ჯერ არ არსებობს.</Empty>}
          </>
        )}
        {tab === "league" && <LeagueHistory p={p} data={data} />}
        {tab === "news" && (
          <>
            <Section title="სიახლეები" sub="ESPN, ინგლისურად">{p.news.length ? <News list={p.news} /> : <p className="text-sm text-muted-foreground">სიახლე არ არის.</p>}</Section>
            {p.outlook && <Section title="ESPN-ის შეფასება" sub="სეზონის წინ დაწერილი, ინგლისურად"><p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{p.outlook}</p></Section>}
          </>
        )}
      </div>
      <div className="text-right"><Updated at={p.updated} /></div>
    </div>
  );
}

function LeagueHistory({ p, data }: { p: PlayerCard; data: LeagueData }) {
  const trades = (data.trades?.current ?? []).filter((t) => t.sides.some((sd) => sd.gives.some((g) => g.pid === p.pid)));
  const moves = (data.activity ?? []).filter((a) => a.added?.some((x) => x.pid === p.pid) || a.dropped?.some((x) => x.pid === p.pid));
  const tidOf = (team: string) => data.managers.find((m) => plain(m.team) === plain(team))?.tid;
  return (
    <Section title="ისტორია ჩვენს ლიგაში" sub="დრაფტები, აყვანა, გაშვება და ტრეიდები">
      {p.drafts.length === 0 && trades.length === 0 && moves.length === 0 ? (
        <p className="text-sm text-muted-foreground">ჩვენს ლიგაში ჯერ ისტორია არ აქვს.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-white/10 pl-4">
          {moves.map((a) => {
            const added = a.added?.some((x) => x.pid === p.pid);
            return (
              <li key={a.id} className="relative text-sm">
                <span className={cn("absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[hsl(var(--card))]", added ? "bg-win" : "bg-white/35")} />
                <div className="text-xs text-muted-foreground">
                  {a.team} · {added ? "აიყვანა" : "გაუშვა"} · {new Date(a.date).toLocaleDateString("ka-GE", { day: "numeric", month: "short" })}
                </div>
                              </li>
            );
          })}
          {trades.map((t, i) => {
            const from = t.sides.find((sd) => sd.gives.some((g) => g.pid === p.pid));
            const to = t.sides.find((sd) => sd !== from);
            return (
              <li key={`t${i}`} className="relative text-sm">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-white ring-4 ring-[hsl(var(--card))]" />
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ArrowLeftRight className="h-3 w-3" /> ტრეიდი,{" "}
                  {new Date(t.date).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                  })}
                </div>
                <div>
                  {from && <TeamLink team={from.team} tid={tidOf(from.team)} />} → {to && <TeamLink team={to.team} tid={tidOf(to.team)} />}
                </div>
              </li>
            );
          })}
          {p.drafts.map((d) => (
            <li key={d.season} className="relative text-sm">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-white/30 ring-4 ring-[hsl(var(--card))]" />
              <div className="text-xs text-muted-foreground">
                {d.season} დრაფტი, რაუნდი {d.round}, პიკი {d.n}
              </div>
              <TeamLink team={d.team} tid={tidOf(d.team)} />
              {d.total != null && (
                <div className="text-xs text-muted-foreground tabular">
                  სეზონი: {fmt(Math.round(d.total))} ქულა, {d.avg} საშ.
                  {d.rank ? `, #${d.rank} ლიგაში` : ""}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

function TeamLink({ team, tid }: { team: string; tid?: number }) {
  const body = (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <TeamAvatar name={team} size={18} badge={false} />
      {clean(team)}
    </span>
  );
  return tid != null ? (
    <Link to={`/team/${tid}`} className="hover:underline">
      {body}
    </Link>
  ) : (
    body
  );
}
