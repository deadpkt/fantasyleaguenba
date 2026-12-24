import { Link } from "react-router-dom";
import { useState } from "react";
import type { LiveData, LivePlayer, NbaGame } from "@/types";
import { cn } from "@/lib/utils";
import { clean } from "@/lib/format";
import { isUnavailableNow } from "@/lib/injury";
import { nbaCode, nbaLogo } from "@/lib/nba";
import PlayerTile, { Face } from "@/components/league/PlayerTile";

type P = LivePlayer & { owner: string };
const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const tbilisi = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });
const last = (name: string) => name.split(" ").slice(-1)[0];

/** რომელ საათზე ვინ იწყებს: დრო მარცხნივ, მოთამაშეები მარჯვნივ */
function Row({ label, list, hot, value }: { label: string; list: P[]; hot?: boolean; value?: boolean }) {
  return (
    <div className="day-row">
      <span className={cn("score day-time", hot && "text-loss")}>{label}</span>
      <div className="day-players">
        {list.map((p) => (
          <Link key={p.pid} to={`/player/${p.pid}`} className="day-player">
            <Face pid={p.pid} pro={p.pro} size={34} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{last(p.name)}</span><span className="block truncate text-[11px] text-muted-foreground">{clean(p.owner)}</span></span>
            {value && <span className="score text-base">{pts(p.today)}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}

// მხოლოდ სასტარტოები — სათადარიგოს ქულა გუნდს არ ეთვლება
const startersOf = (data: LiveData): P[] => data.matchups.flatMap((m) => [m.home, m.away]).flatMap((t) => t.starters.map((p) => ({ ...p, owner: t.name })));

/** კვირის საუკეთესო სასტარტოები */
export function WeekStars({ data }: { data: LiveData }) {
  const top = startersOf(data).filter((p) => p.points > 0).sort((a, b) => b.points - a.points).slice(0, 6);
  if (!top.length) return null;
  return (
    <section>
      <div className="home-heading">
        <h2>კვირის ვარსკვლავები</h2>
        <span>კვირა {data.period}, სასტარტოები</span>
      </div>
      <div className="tile-row">
        {top.map((p, i) => (
          <PlayerTile key={p.pid} rank={i + 1} pid={p.pid} name={p.name} pro={p.pro} owner={p.owner} value={pts(p.points)} label="ამ კვირაში" note={p.week_line ? `${p.week_line.PTS} PTS · ${p.week_line.REB} REB · ${p.week_line.AST} AST` : undefined} />
        ))}
      </div>
    </section>
  );
}

/** დღევანდელი თამაშები; თუ დღეს არავინ თამაშობს, უახლოესი დღე */
export function TodayGames({ data }: { data: LiveData }) {
  const [all, setAll] = useState(false);
  const starters = startersOf(data);
  if (!starters.length) return null;
  const today = starters.filter((p) => p.status !== "none");
  const at = (data.days ?? []).findIndex((d) => d.today);
  const next = (data.days ?? []).slice(at + 1).find((d) => starters.some((p) => p.games?.[String(d.sp)]));
  const byTime = (list: P[], tip: (p: P) => string | null | undefined) => {
    const m = new Map<string, P[]>();
    for (const p of [...list].sort((a, b) => (tip(a) ?? "z").localeCompare(tip(b) ?? "z") || b.per_game - a.per_game)) {
      const t = tip(p) ? tbilisi(tip(p)!) : "დღეს";
      m.set(t, [...(m.get(t) ?? []), p]);
    }
    return [...m].map(([label, l]) => ({ label, list: l }));
  };
  const score = (a: P, b: P) => b.today - a.today;
  const live = today.filter((p) => p.status === "live").sort(score);
  const done = today.filter((p) => p.status === "final").sort(score);
  const rows: { label: string; list: P[]; hot?: boolean; value?: boolean }[] = today.length
    ? [
        ...(live.length ? [{ label: "LIVE", list: live, hot: true, value: true }] : []),
        ...byTime(today.filter((p) => p.status === "upcoming"), (p) => p.tip),
        ...(done.length ? [{ label: "მორჩა", list: done, value: true }] : []),
      ]
    : next ? byTime(starters.filter((p) => p.games?.[String(next.sp)] && !isUnavailableNow(p.injury)), (p) => p.games![String(next.sp)][1]) : [];
  if (!rows.length) return null;
  const title = today.length ? "დღის თამაშები" : (data.days ?? [])[at + 1]?.sp === next!.sp ? "ხვალის თამაშები" : "შემდეგი თამაშები";
  const shown = all ? rows : rows.slice(0, 4);
  return (
    <section className="season-block">
      <div className="season-block-heading">
        <h2>{title}</h2>
        <span className="text-xs text-muted-foreground">თბილისის დროით</span>
      </div>
      <div className="px-5 pb-5 pt-1">
        {shown.map((r) => <Row key={r.label} {...r} />)}
        {rows.length > 4 && <button type="button" onClick={() => setAll(!all)} className="more mt-3 !bg-secondary">{all ? "ნაკლების ჩვენება" : `ყველა საათი (${rows.length})`}</button>}
      </div>
    </section>
  );
}

/** NBA-ის დღევანდელი თამაშები ნამდვილი ანგარიშით */
export function NbaToday({ games }: { games: NbaGame[] }) {
  if (!games.length) return null;
  return (
    <section>
      <div className="home-heading !mt-0"><h2>NBA დღეს</h2><span>{games.length} თამაში</span></div>
      <div className="nba-row">
        {games.map((g) => (
          <div key={g.id} className="nba-game">
            <span className={cn("text-xs", g.state === "in" ? "font-semibold text-loss" : "text-muted-foreground")}>{g.state === "in" ? g.clock ?? "LIVE" : g.state === "post" ? "დასრულდა" : g.tip ? tbilisi(g.tip) : ""}</span>
            {[g.away, g.home].map((t, i) => {
              const lost = g.state === "post" && t.score < (i ? g.away : g.home).score;
              return <span key={t.code} className={cn("nba-side", lost && "text-muted-foreground")}><img src={nbaLogo(nbaCode(t.code))} alt="" loading="lazy" /><b>{t.abbr}</b>{g.state !== "pre" && <span className="score">{t.score}</span>}</span>;
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
