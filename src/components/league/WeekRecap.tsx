import { useEffect, useMemo, useRef, useState } from "react";
import { Flame, Handshake, Snowflake, Sparkles, Swords, TrendingDown, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { clean, fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PlayedGame } from "@/types";
import { TeamAvatar } from "@/components/league/team";
import ShareButton from "@/components/league/ShareButton";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import "@/pages/season.css";

type Award = { icon: LucideIcon; label: string; team: string; value: string; sub: string; color: string };

/** კვირის ჯილდოები შედეგებიდან */
export function awards(games: PlayedGame[], previous: PlayedGame[] = []): Award[] {
  if (!games.length) return [];
  const sides = games.flatMap((g) => [
    { team: g.h, s: g.hs, opp: g.a, os: g.as },
    { team: g.a, s: g.as, opp: g.h, os: g.hs },
  ]);
  const by = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((a, b) => (f(b) > f(a) ? b : a));
  const top = by(sides, (x) => x.s);
  const low = by(sides, (x) => -x.s);
  const blow = by(games, (g) => Math.abs(g.hs - g.as));
  const close = by(games, (g) => -Math.abs(g.hs - g.as));
  const losers = sides.filter((x) => x.s < x.os);
  const winners = sides.filter((x) => x.s > x.os);
  const out: Award[] = [
    { icon: Trophy, label: "კვირის MVP", team: top.team, value: fmt(top.s), sub: `vs ${clean(top.opp)}`, color: "--gold" },
    {
      icon: Flame,
      label: "ყველაზე დიდი მოგება",
      team: blow.hs > blow.as ? blow.h : blow.a,
      value: `+${fmt(Math.abs(blow.hs - blow.as))}`,
      sub: `${fmt(Math.max(blow.hs, blow.as))} : ${fmt(Math.min(blow.hs, blow.as))}`,
      color: "--red",
    },
    {
      icon: Swords,
      label: "ყველაზე ახლო მატჩი",
      team: close.hs > close.as ? close.h : close.a,
      value: `${fmt(Math.abs(close.hs - close.as))} ქულა`,
      sub: `${clean(close.h)} vs ${clean(close.a)}`,
      color: "--blue",
    },
  ];
  if (losers.length) {
    const u = by(losers, (x) => x.s);
    out.push({ icon: Handshake, label: "უიღბლო წაგება", team: u.team, value: fmt(u.s), sub: `და მაინც წააგო ${clean(u.opp)}-თან`, color: "--muted-foreground" });
  }
  if (winners.length) {
    const l = by(winners, (x) => -x.s);
    out.push({ icon: Sparkles, label: "იღბლიანი მოგება", team: l.team, value: fmt(l.s), sub: "და მაინც მოიგო", color: "--win" });
  }
  out.push({ icon: Snowflake, label: "ყინულის კვირა", team: low.team, value: fmt(low.s), sub: "კვირის ყველაზე დაბალი", color: "--blue" });
  const previousScores = new Map(previous.flatMap((g) => [[g.h, g.hs] as const, [g.a, g.as] as const]));
  const changes = sides.filter((x) => previousScores.has(x.team)).map((x) => ({ ...x, change: x.s - previousScores.get(x.team)! }));
  if (changes.length) {
    const rise = by(changes, (x) => x.change);
    const fall = by(changes, (x) => -x.change);
    out.push({ icon: TrendingUp, label: "აღმასვლა", team: rise.team, value: `${rise.change >= 0 ? "+" : ""}${fmt(rise.change)}`, sub: "წინა კვირასთან", color: "--win" });
    out.push({ icon: TrendingDown, label: "დაღმასვლა", team: fall.team, value: fmt(fall.change), sub: "წინა კვირასთან", color: "--red" });
  }
  return out;
}

export function headline(games: PlayedGame[], week: number, live = false) {
  if (!games.length) return "";
  const a = awards(games);
  if (live) return `კვირა ${week} ჯერ მიმდინარეობს: ${clean(a[0].team)} ლიდერობს ${a[0].value} ქულით, ${clean(a[1].team)} კი მოწინააღმდეგეს ${a[1].value}-ით უსწრებს.`;
  return `კვირა ${week}: ${clean(a[0].team)} კვირის საუკეთესოა ${a[0].value} ქულით, ხოლო ${clean(a[1].team)}-მა მოწინააღმდეგე ${a[1].value}-ით დაამარცხა.`;
}

/** კვირის ტაბლო: ყველა გუნდი ამ კვირის ქულით, ზოლებით */
function WeekBoard({ games }: { games: PlayedGame[] }) {
  const fan = useFans();
  const rows = games
    .flatMap((g) => [
      { team: g.h, s: g.hs, won: g.hs > g.as },
      { team: g.a, s: g.as, won: g.as > g.hs },
    ])
    .sort((a, b) => b.s - a.s);
  const max = Math.max(1, ...rows.map((r) => r.s));
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.team} className="rc-rank">
          <span className="score w-5 text-center text-muted-foreground">{i + 1}</span>
          <TeamAvatar name={r.team} size={36} badge={false} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-semibold">{clean(r.team)}</span>
              <span className="score text-lg leading-none">{fmt(r.s)}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="bar-fill h-full rounded-full" style={{ width: `${(r.s / max) * 100}%`, background: nbaTint(fan(r.team)) }} /></div>
          </div>
          <span className={cn("w-5 text-center text-sm font-bold", r.won ? "text-win" : "text-loss")}>{r.won ? "W" : "L"}</span>
        </div>
      ))}
    </div>
  );
}

/** ერთი სეზონის რეპორტაჟი: კვირის არჩევა, სათაური, ჯილდოები, ტაბლო და შედეგები */
export function RecapBoard({ label, games: all, liveWeek }: { label: string; games: PlayedGame[]; liveWeek?: number }) {
  const weeks = useMemo(() => [...new Set(all.map((g) => g.p))].sort((a, b) => a - b), [all]);
  const fan = useFans();
  const [wk, setWk] = useState<number | null>(null);
  const week = wk ?? weeks[weeks.length - 1];
  const games = all.filter((g) => g.p === week);
  const list = awards(games, all.filter((g) => g.p === week - 1));
  const playoff = games.some((g) => g.po);
  const live = week === liveWeek;

  const [mvp, ...rest] = list;
  // არჩეული კვირა ზოლში ყოველთვის ჩანს
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (on && strip.current) strip.current.scrollLeft = on.offsetLeft - strip.current.clientWidth / 2;
  }, [week]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div ref={strip} className="wk-strip" role="group" aria-label="კვირა">
          {weeks.map((w) => (
            <button key={w} type="button" aria-pressed={w === week} aria-label={`კვირა ${w}`} onClick={() => setWk(w)}>
              {w}
              {w === liveWeek && <i aria-hidden />}
            </button>
          ))}
        </div>
        <ShareButton title={`${label} · კვირა ${week}`} text={headline(games, week, live)} />
      </div>

      {/* კვირის საუკეთესო */}
      <section key={`h${week}`} className="rc-hero snow-ledge pass-in" style={{ background: nbaSurface(fan(mvp.team), 72) }}>
        <div className="min-w-0">
          <p className="text-sm text-white/85">კვირა {week}{playoff && ", პლეი-ოფი"}{live && ", ჯერ მიმდინარეობს"}</p>
          <p className="rc-headline">{headline(games, week, live)}</p>
        </div>
        <div className="rc-mvp">
          <TeamAvatar name={mvp.team} size={84} badge={false} />
          <div className="min-w-0">
            <div className="text-sm text-white/85">{live ? "ლიდერი" : "კვირის MVP"}</div>
            <div className="score text-6xl leading-none">{mvp.value}</div>
            <div className="mt-2 truncate font-semibold">{clean(mvp.team)}</div>
          </div>
        </div>
      </section>

      {/* შედეგები */}
      <div className="rc-results">
        {games.map((g) => {
          const top = Math.max(1, g.hs, g.as);
          return (
            <div key={`${g.h}-${g.a}`} className="rounded-2xl bg-card p-4">
              {([[g.h, g.hs, g.as], [g.a, g.as, g.hs]] as const).map(([n, s, o]) => (
                <div key={n} className={cn("py-1.5", s < o && "text-muted-foreground")}>
                  <div className="flex items-center gap-2.5">
                    <TeamAvatar name={n} size={30} badge={false} />
                    <span className={cn("min-w-0 flex-1 truncate text-sm", s > o && "font-semibold")}>{clean(n)}</span>
                    <span className="score text-xl">{fmt(s)}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full" style={{ width: `${(s / top) * 100}%`, background: nbaTint(fan(n)), opacity: s < o ? 0.5 : 1 }} /></div>
                </div>
              ))}
              <div className="mt-2 text-xs text-muted-foreground tabular">სხვაობა {fmt(Math.abs(g.hs - g.as))}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        <section className="rounded-2xl bg-card p-5 sm:p-6">
          <h2 className="mb-2 text-lg font-bold tracking-tight">კვირის ტაბლო</h2>
          <WeekBoard games={games} />
        </section>
        <section className="rounded-2xl bg-card p-5 sm:p-6">
          <h2 className="mb-2 text-lg font-bold tracking-tight">კვირის ამბები</h2>
          {rest.map((a) => {
            const Icon = a.icon;
            return (
              <div key={a.label} className="rc-story">
                <TeamAvatar name={a.team} size={36} badge={false} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" style={{ color: `hsl(var(${a.color}))` }} />{a.label}</div>
                  <div className="truncate text-sm font-semibold">{clean(a.team)}</div>
                  <div className="truncate text-xs text-muted-foreground">{a.sub}</div>
                </div>
                <span className="score shrink-0 text-xl">{a.value}</span>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
