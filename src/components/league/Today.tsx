import { Link } from "react-router-dom";
import { CalendarClock, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useState } from "react";
import type { LiveData, LivePlayer } from "@/types";
import { useApi } from "@/lib/useApi";
import { normalizeLive } from "@/lib/normalize";
import { clean } from "@/lib/format";
import { cn, tone } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";

type P = LivePlayer & { owner: string };
const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const tbilisi = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });
const last = (name: string) => name.split(" ").slice(-1)[0];

/** კვირის სამი საუკეთესო — კვარცხლბეკი (მეორე · პირველი · მესამე) */
function Podium({ players }: { players: P[] }) {
  const order = [players[1], players[0], players[2]].filter(Boolean);
  const place = (p: P) => players.indexOf(p) + 1;
  const style = {
    1: { h: "h-28", ring: "ring-amber-400/70", text: "text-gold", medal: "🥇" },
    2: { h: "h-20", ring: "ring-slate-300/60", text: "text-slate-200", medal: "🥈" },
    3: { h: "h-14", ring: "ring-orange-700/60", text: "text-orange-300", medal: "🥉" },
  } as const;
  return (
    <div className="flex items-end justify-center gap-3 sm:gap-5">
      {order.map((p) => {
        const n = place(p) as 1 | 2 | 3;
        const s = style[n];
        const line = p.week_line;
        return (
          <div key={p.pid} className="podium-in flex w-1/3 max-w-[150px] flex-col items-center text-center" style={{ animationDelay: `${(3 - n) * 120}ms` }}>
            <div className="relative">
              <PlayerPhoto pid={p.pid} className={cn("rounded-full bg-muted object-cover ring-2", s.ring, n === 1 ? "h-20 w-20" : "h-16 w-16")} />
              <span className="absolute -bottom-1 -right-1 text-lg">{s.medal}</span>
            </div>
            <div className="mt-2 w-full truncate text-sm font-semibold">{last(p.name)}</div>
            <div className="flex max-w-full items-center gap-1 text-[10px] text-muted-foreground">
              <TeamAvatar name={p.owner} size={12} badge={false} />
              <span className="truncate">{clean(p.owner)}</span>
            </div>
            {line && (
              <div className="mt-1 text-[10px] text-muted-foreground tabular">
                {line.PTS}p · {line.REB}r · {line.AST}a
              </div>
            )}
            <div className={cn("mt-2 flex w-full flex-col items-center justify-start rounded-t-lg border border-b-0 border-white/10 bg-gradient-to-b from-white/[0.08] to-transparent pt-2", s.h)}>
              <span className={cn("text-xl font-extrabold tabular", s.text)}>{pts(p.points)}</span>
              <span className="text-[9px] text-muted-foreground">ქულა კვირაში</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Chip({ p }: { p: P }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors", p.status === "live" ? "border-[hsl(var(--red))]/40 bg-[hsl(var(--red))]/[0.08]" : "border-white/[0.08] bg-white/[0.025] hover:border-white/[0.15]")}>
      <PlayerPhoto pid={p.pid} className="h-7 w-7 shrink-0 rounded-full bg-muted object-cover" />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-xs font-medium">{last(p.name)}</div>
        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <TeamAvatar name={p.owner} size={11} badge={false} />
          <span>vs {p.opp}</span>
        </div>
      </div>
      {p.status !== "upcoming" && <span className="ml-auto pl-1 text-xs font-bold tabular">{pts(p.today)}</span>}
    </div>
  );
}

/** დღევანდელი თამაშები: ვინ თამაშობს ახლა, ვინ რომელ საათზე, ვინ დაასრულა */
function Schedule({ players }: { players: P[] }) {
  const [page, setPage] = useState(0);
  const live = players.filter((p) => p.status === "live").sort((a, b) => b.today - a.today);
  const upcoming = players.filter((p) => p.status === "upcoming");
  const done = players.filter((p) => p.status === "final").sort((a, b) => b.today - a.today);
  const byTime = new Map<string, P[]>();
  for (const p of upcoming.sort((a, b) => (a.tip ?? "").localeCompare(b.tip ?? ""))) {
    const t = p.tip ? tbilisi(p.tip) : "დღეს";
    byTime.set(t, [...(byTime.get(t) ?? []), p]);
  }
  const groups: [string, P[], string][] = [
    ...(live.length ? ([["ახლა თამაშობს", live, "text-[hsl(var(--red))]"]] as [string, P[], string][]) : []),
    ...[...byTime].map(([t, ps]) => [t, ps, "text-[hsl(var(--blue))]"] as [string, P[], string]),
    ...(done.length ? ([["დასრულდა", done, "text-muted-foreground"]] as [string, P[], string][]) : []),
  ];
  if (!groups.length) return <p className="text-sm text-muted-foreground">დღეს ლიგის მოთამაშეებს თამაში არ აქვთ.</p>;
  const current = Math.min(page, groups.length - 1);
  const [label, ps, color] = groups[current];
  return (
    <div className="flex min-h-[300px] flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className={cn("flex items-center gap-2 text-sm font-semibold", color)}>
            {label === "ახლა თამაშობს" && <span className="h-2 w-2 animate-pulse rounded-full bg-[hsl(var(--red))]" />}
            {label}
            <span className="text-xs font-normal text-muted-foreground">{ps.length} მოთამაშე</span>
          </div>
          <span className="shrink-0 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] tabular text-muted-foreground">{current + 1} / {groups.length}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ps.slice(0, label === "დასრულდა" ? 6 : 12).map((p) => (
            <Chip key={p.pid} p={p} />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
        <button type="button" onClick={() => setPage((n) => (n - 1 + groups.length) % groups.length)} disabled={groups.length < 2} aria-label="წინა დრო" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground disabled:opacity-40">
          <ChevronLeft className="h-3.5 w-3.5" /> წინა
        </button>
        <div className="flex items-center gap-1.5" aria-label="გვერდები">
          {groups.map(([group], i) => <button key={group} type="button" onClick={() => setPage(i)} aria-label={`გვერდი ${i + 1}: ${group}`} aria-current={i === current ? "page" : undefined} className={cn("h-1.5 rounded-full transition-all", i === current ? "w-5 bg-foreground" : "w-1.5 bg-white/20 hover:bg-white/40")} />)}
        </div>
        <button type="button" onClick={() => setPage((n) => (n + 1) % groups.length)} disabled={groups.length < 2} aria-label="შემდეგი დრო" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground disabled:opacity-40">
          შემდეგი <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function Today() {
  const { state } = useApi<LiveData>("/api/live", 60_000);
  if (state.status === "loading")
    return (
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  if (state.status !== "ready") return null;
  const data = normalizeLive(state.data);
  // მხოლოდ სასტარტოები — სათადარიგოს ქულა გუნდს არ ეთვლება
  const starters: P[] = data.matchups.flatMap((m) => [m.home, m.away]).flatMap((t) => t.starters.map((p) => ({ ...p, owner: t.name })));
  const top = [...starters].sort((a, b) => b.points - a.points).filter((p) => p.points > 0).slice(0, 3);
  if (!starters.length) return null;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            დღეს
          </h2>
          <p className="text-sm text-muted-foreground">კვირის ვარსკვლავები და დღის თამაშები (თბილისის დროით).</p>
        </div>
        <Link to="/live" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
          Live →
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="tone-card lift h-full min-w-0" style={tone("gold")}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Star className="h-4 w-4 text-gold" /> კვირა {data.period}: ვარსკვლავები
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">{top.length ? <Podium players={top} /> : <p className="text-sm text-muted-foreground">ჯერ არავის უთამაშია.</p>}</CardContent>
        </Card>
        <Card className="tone-card lift h-full min-w-0" style={tone("blue")}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-[hsl(var(--blue))]" /> დღის თამაშები
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Schedule players={starters} />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
