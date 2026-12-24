import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
import { key, playoffOdds } from "@/lib/season";
import { cn } from "@/lib/utils";
import { isOut } from "@/lib/injury";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import { Face } from "@/components/league/PlayerTile";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import ShareButton from "@/components/league/ShareButton";

const pct = (value: number) => (value >= 0.9995 ? "100%" : value >= 0.995 ? ">99%" : value > 0 && value < 0.005 ? "<1%" : `${Math.round(value * 100)}%`);

function Form({ trend }: { trend: number }) {
  if (trend > 0.04) {
    return (
      <span className="inline-flex items-center gap-1 text-win">
        <ArrowUpRight className="h-3.5 w-3.5" /> აღმასვლა
      </span>
    );
  }
  if (trend < -0.04) {
    return (
      <span className="inline-flex items-center gap-1 text-loss">
        <ArrowDownRight className="h-3.5 w-3.5" /> დაღმასვლა
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Minus className="h-3.5 w-3.5" /> სტაბილური
    </span>
  );
}

function Chance({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-col-reverse gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2"><span className="truncate text-xs text-muted-foreground">{label}</span><span className="score text-lg leading-none">{pct(value)}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(value * 100, value > 0 ? 1 : 0)}%`, background: color }} /></div>
    </div>
  );
}

/** ანალიტიკის ჩანართი: სეზონის შანსები (პლეი-ოფი, ფინალი, ჩემპიონობა) */
export default function SeasonOdds() {
  const data = useData();
  const odds = useMemo(() => playoffOdds(data), [data]);
  const teamIds = useMemo(() => new Map(data.managers.map((m) => [key(m.team), m.tid])), [data.managers]);
  const playoffTeams = data.settings?.playoff_teams ?? 4;
  const fan = useFans();
  const favourite = [...odds].sort((a, b) => b.title - a.title)[0];
  const starsOf = (name: string) => [...(managerOf(name)?.roster ?? [])].filter((p) => !isOut(p.injury)).sort((a, b) => b.per_game - a.per_game).slice(0, 3);
  const managerOf = (name: string) => data.managers.find((m) => key(m.team) === key(name));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">სეზონის შანსები</h2>
          <p className="mt-1 text-sm text-muted-foreground">6 000-ჯერ გათამაშებული სეზონი. პლეი-ოფში გადის {playoffTeams} გუნდი.</p>
        </div>
        <ShareButton title={`WCF შანსები · ${data.current.label}`} text={odds.slice(0, 3).map((o, i) => `${i + 1}. ${clean(o.name)}: ჩემპიონობა ${pct(o.title)}`).join("\n")} />
      </div>

      {favourite && (
        <Link to={teamIds.get(key(favourite.name)) ? `/team/${teamIds.get(key(favourite.name))}` : "/managers"} className="odds-hero snow-ledge" style={{ background: nbaSurface(fan(favourite.name), 72) }}>
          <span className="odds-hero-text">
            <span className="flex items-center gap-3"><TeamAvatar name={favourite.name} size={52} badge={false} /><span className="min-w-0"><span className="block text-sm text-white/80">ჩემპიონობის ფავორიტი</span><span className="block truncate text-xl font-bold tracking-tight">{clean(favourite.name)}</span></span></span>
            <span className="score odds-hero-pct">{pct(favourite.title)}</span>
          </span>
          <span className="odds-hero-photos" aria-hidden>{starsOf(favourite.name).map((p) => <PlayerPhoto key={p.pid} pid={p.pid} />)}</span>
        </Link>
      )}

      <div className="mt-5 rounded-2xl bg-card p-2 sm:p-3">
        {odds.map((row, index) => {
          const tid = teamIds.get(key(row.name));
          const color = nbaTint(fan(row.name));
          return (
            <Link key={row.name} to={tid ? `/team/${tid}` : "/managers"} className={cn("odds-row", index === playoffTeams - 1 && index < odds.length - 1 && "is-cut")}>
              <span className="odds-team">
                <span className="score w-5 shrink-0 text-center text-muted-foreground">{index + 1}</span>
                <TeamAvatar name={row.name} size={42} badge={false} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{clean(row.name)}</span>
                  <span className="flex flex-wrap gap-x-2.5 text-xs text-muted-foreground tabular"><span>{row.w}-{row.l}</span><span>{row.expected} კვირაში</span><Form trend={row.trend} /></span>
                </span>
              </span>
              <span className="odds-faces">{starsOf(row.name).map((p) => <Face key={p.pid} pid={p.pid} pro={p.pro} size={34} />)}</span>
              <Chance label="პლეი-ოფი" value={row.playoffs} color={color} />
              <Chance label="ფინალი" value={row.final} color={color} />
              <Chance label="ჩემპიონობა" value={row.title} color={color} />
            </Link>
          );
        })}
      </div>

      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted-foreground">ითვალისწინებს მოთამაშის საშუალოს და ESPN-ის პროგნოზს, ტრავმებს, კვირის თამაშების რაოდენობას და 10 აქტიურ სლოტს. ყოველი ახალი შედეგის შემდეგ თავიდან ითვლება.</p>
    </>
  );
}
