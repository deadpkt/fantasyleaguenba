import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import type { DayData, DayPlayer, DayTeam } from "@/types";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { injuryLabel } from "@/lib/injury";
import { useFans } from "@/lib/logos";
import { nbaCode, nbaLogo, nbaSurface, nbaTint } from "@/lib/nba";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import PlayerTile, { Face } from "@/components/league/PlayerTile";
import { DayPicker, dayLabel, useDay } from "@/components/league/DayResults";
import { StatStrip } from "@/components/league/LiveMatchup";
import { pts } from "@/components/league/Scoreboard";
import "./live.css";

const benched = (p: DayPlayer) => p.slot === "BE" || p.slot === "IR";

function Row({ p, owner, muted }: { p: DayPlayer; owner?: string; muted?: boolean }) {
  return (
    <Link to={`/player/${p.pid}`} className={cn("lm-player", muted && "is-muted")}>
      <span className="flex items-center gap-3">
        <Face pid={p.pid} pro={p.pro} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold">{p.name}</span>{!p.played && p.injury && <b className="text-[11px] text-loss">{injuryLabel(p.injury)}</b>}</span>
          <span className="block truncate text-xs text-muted-foreground">{owner ? `${clean(owner)}${benched(p) ? ", სკამზე" : ""}` : p.slot}, {p.pro} vs {p.opp}{p.line ? `, ${p.line.MIN} წუთი` : ", არ უთამაშია"}</span>
        </span>
        <span className="score shrink-0 text-2xl leading-none">{p.played ? pts(p.points) : "–"}</span>
      </span>
      {p.line && <StatStrip s={p.line} />}
    </Link>
  );
}

function Panel({ t }: { t: DayTeam }) {
  const list = (f: (p: DayPlayer) => boolean) => t.players.filter((p) => p.status !== "none" && f(p));
  const groups: [string, DayPlayer[], boolean][] = [
    ["ქულა გუნდს დაუწერა", list((p) => p.played && !benched(p)), false],
    ["სკამზე იჯდა, ქულა არ ჩაითვალა", list((p) => p.played && benched(p)), true],
    ["თამაში ჰქონდა, მაგრამ არ უთამაშია", list((p) => !p.played), true],
  ];
  return (
    <div className="space-y-5">
      {groups.map(([title, l, muted]) => l.length > 0 && (
        <div key={title}>
          <h4 className="lm-group">{title} <span className="tabular">{l.length}</span></h4>
          {l.map((p) => <Row key={p.pid} p={p} muted={muted} />)}
        </div>
      ))}
      <div className="lm-total"><span>დღის ჯამი</span><b className="score">{pts(t.total)}</b></div>
    </div>
  );
}

/** ერთი მატჩი ერთ დღეს; გახსნისას დანარჩენები იმალება */
function DayMatch({ away, home, open, onToggle }: { away: DayTeam; home: DayTeam; open: boolean; onToggle: () => void }) {
  const teams = [away, home];
  const fan = useFans();
  const codes = [fan(away.name), fan(home.name) === fan(away.name) ? null : fan(home.name)];
  const [side, setSide] = useState(0);
  const count = teams.map((t) => t.players.filter((p) => p.played && !benched(p)).length);
  const diff = Math.abs(away.total - home.total);
  return (
    <article className={cn("lm bg-card pass-in", open && "is-open lg:col-span-2")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="lm-head">
        <span className="lm-duo">
          {teams.map((t, i) => {
            const best = t.players.find((p) => p.played && !benched(p));
            return (
              <span key={t.name} className={cn("lm-half", i === 1 && "is-home")} style={{ background: nbaSurface(codes[i], 72) }}>
                <span className="lm-team"><TeamAvatar name={t.name} size={36} badge={false} /><span className="lm-name">{clean(t.name)}</span></span>
                <span className={cn("score lm-score", t.total < teams[1 - i].total && "is-behind")}>{pts(t.total)}</span>
                {best && <span className="lm-star" aria-hidden><PlayerPhoto pid={best.pid} /></span>}
              </span>
            );
          })}
        </span>
        <span className="lm-info">
          <span className="lm-facts tabular !mt-0">
            <span className="!border-0 !pt-0"><b>{count[0]}</b><span>ითამაშა</span><b>{count[1]}</b></span>
          </span>
          <span className="lm-open">{open ? <><ArrowLeft className="h-4 w-4" /> ყველა მატჩი</> : <>{diff ? `სხვაობა ${pts(diff)}, ` : ""}ვინ რა დაწერა <ChevronDown className="h-4 w-4" /></>}</span>
        </span>
      </button>
      {open && (
        <div className="lm-body pass-in">
          <div className="lm-switch md:hidden">
            {teams.map((t, i) => <button key={t.name} type="button" aria-pressed={side === i} onClick={() => setSide(i)} style={side === i ? { background: nbaSurface(codes[i], 72) } : undefined}><span className="block truncate">{clean(t.name)}</span></button>)}
          </div>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {teams.map((t, i) => (
              <section key={t.name} className={cn("min-w-0", side !== i && "hidden md:block")}>
                <h3 className="lm-panel-title"><i style={{ background: nbaTint(codes[i]) }} aria-hidden />{clean(t.name)}</h3>
                <Panel t={t} />
              </section>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

/** NBA-ის იმ დღის თამაშები. დაჭერით ჩანს, ლიგიდან ვინ თამაშობდა */
function NbaGames({ data }: { data: DayData }) {
  const [open, setOpen] = useState<string | null>(null);
  const games = data.nba ?? [];
  if (!games.length) return null;
  const game = games.find((g) => g.id === open);
  const players = !game ? [] : data.matchups.flatMap((m) => [m.away, m.home]).flatMap((t) => t.players.filter((p) => p.played && (p.pro === game.home.code || p.pro === game.away.code)).map((p) => ({ p, owner: t.name }))).sort((a, b) => b.p.points - a.p.points);
  return (
    <section>
      <div className="home-heading !mt-0"><h2>NBA-ის თამაშები</h2><span>დააჭირე და ნახე, ჩვენგან ვინ თამაშობდა</span></div>
      <div className="nba-row">
        {games.map((g) => (
          <button key={g.id} type="button" aria-pressed={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)} className="nba-game text-left">
            <span className="text-xs text-muted-foreground">{g.state === "post" ? "დასრულდა" : g.clock ?? ""}</span>
            {[g.away, g.home].map((t, i) => (
              <span key={t.code} className={cn("nba-side", t.score < (i ? g.away : g.home).score && "text-muted-foreground")}><img src={nbaLogo(nbaCode(t.code))} alt="" loading="lazy" /><b>{t.abbr}</b><span className="score">{t.score}</span></span>
            ))}
          </button>
        ))}
      </div>
      {game && (
        <div className="pass-in mt-3 rounded-2xl bg-card p-5">
          <h3 className="mb-3 text-base font-semibold">{game.away.abbr} {game.away.score} : {game.home.score} {game.home.abbr}</h3>
          {players.length ? <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">{players.map(({ p, owner }) => <Row key={p.pid} p={p} owner={owner} />)}</div> : <p className="text-sm text-muted-foreground">ამ თამაშში ჩვენი ლიგიდან არავინ თამაშობდა.</p>}
        </div>
      )}
    </section>
  );
}

/** Live გვერდი, "წინა დღეები": ნებისმიერი ჩავლილი დღე სრული სტატისტიკით */
export default function PastDays({ sp, today, onChange }: { sp: number; today: number; onChange: (sp: number) => void }) {
  const { data, loading, error } = useDay(sp);
  const [focus, setFocus] = useState<number | null>(null);
  if (error && !data) return <p className="text-sm text-loss">ვერ ჩაიტვირთა: {error}</p>;
  if (!data) return <div className="space-y-4"><Skeleton className="h-14" /><Skeleton className="h-72" /></div>;
  const pick = (d: number) => {
    setFocus(null);
    onChange(d);
  };
  const date = data.days.find((d) => d.sp === data.sp)?.date;
  const top = data.matchups.flatMap((m) => [m.away, m.home]).flatMap((t) => t.players.filter((p) => p.played && !benched(p)).map((p) => ({ ...p, owner: t.name }))).sort((a, b) => b.points - a.points).slice(0, 6);
  return (
    <div className={cn("space-y-7 transition-opacity", loading && "opacity-50")}>
      <DayPicker data={{ ...data, days: data.days.filter((d) => d.sp < today) }} onChange={pick} last={today - 1} />
      <h2 className="!mb-0 text-xl font-bold tracking-tight">{dayLabel(data.sp, data.today, date)}{data.sp === data.today - 1 && date ? `, ${dayLabel(0, 99, date).split(", ")[1]}` : ""} <span className="text-sm font-normal text-muted-foreground">კვირა {data.week}</span></h2>
      {top.length === 0 ? (
        <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">ამ დღეს ლიგიდან არავის უთამაშია.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {data.matchups.map((m, i) => (focus === null || focus === i) && <DayMatch key={`${data.sp}-${i}`} away={m.away} home={m.home} open={focus === i} onToggle={() => setFocus(focus === i ? null : i)} />)}
          </div>
          {focus === null && (
            <>
              <NbaGames key={data.sp} data={data} />
              <section>
                <div className="home-heading !mt-0"><h2>დღის საუკეთესოები</h2></div>
                <div className="tile-row">
                  {top.map((p, i) => <PlayerTile key={p.pid} pid={p.pid} name={p.name} pro={p.pro} owner={p.owner} rank={i + 1} value={pts(p.points)} label="ქულა" note={`${p.line?.PTS} PTS · ${p.line?.REB} REB · ${p.line?.AST} AST`} />)}
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
