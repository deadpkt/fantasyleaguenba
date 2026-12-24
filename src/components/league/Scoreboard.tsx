import { Link } from "react-router-dom";
import type { LeagueData, LiveData, LivePlayer } from "@/types";
import { clean, fmt } from "@/lib/format";
import { key, projectedWin, winProb } from "@/lib/season";
import { useMyTeam } from "@/lib/myTeam";
import { cn } from "@/lib/utils";
import { useFan } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import InjuryPanel, { isHurt } from "@/components/league/InjuryPanel";
import { injuryLabel } from "@/lib/injury";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";

export type Side = {
  tid?: number | null;
  name: string;
  score: number;
  today: number;
  win: number;
  projected: number | null;
  left: number | null;
  starters: LivePlayer[];
  /** IR-ში მყოფები და ტრავმირებულები */
  hurt: LivePlayer[];
};
export type Pair = { away: Side; home: Side; live: number };

export const pts = (n: number) => (Number.isInteger(n) ? fmt(n) : fmt(Number(n.toFixed(1))));
const onCourt = (s: Side) => s.starters.filter((p) => p.status === "live").length;

/** კვირის საუკეთესო სასტარტო (თუ ჯერ არავის უთამაშია, ყველაზე ძლიერი) */
export const star = (s: Side): LivePlayer | undefined => [...s.starters].sort((a, b) => b.points - a.points || b.per_game - a.per_game)[0];

/** ლაივ მონაცემებიდან (მოთამაშეებითაც) */
export function pairsFromLive(data: Pick<LiveData, "matchups">): Pair[] {
  return data.matchups.map(({ away, home }) => {
    const win = away.win ?? winProb(away, home);
    const side = (t: typeof away, w: number): Side => ({ tid: t.tid, name: t.name, score: t.score, today: t.today, win: w, projected: t.projected, left: t.games_left ?? null, starters: t.starters, hurt: [...t.starters, ...t.bench].filter(isHurt) });
    const a = side(away, win);
    const h = side(home, 1 - win);
    return { away: a, home: h, live: onCourt(a) + onCourt(h) };
  });
}

/** ლიგის საერთო მონაცემებიდან: ჩანს სანამ ლაივი ჩაიტვირთება */
export function pairsFromLeague(data: LeagueData): Pair[] {
  const week = data.projections?.week ?? data.current.week;
  const proj = (n: string) => Object.entries(data.projections?.teams ?? {}).find(([k]) => key(k) === key(n))?.[1];
  return data.current.schedule
    .filter((g) => g.p === week)
    .map((g) => {
      const win = projectedWin(data, g.a, g.h) ?? 0.5;
      const side = (name: string, w: number): Side => {
        const p = proj(name);
        return { tid: data.managers.find((m) => key(m.team) === key(name))?.tid, name, score: Math.round(p?.so_far ?? 0), today: 0, win: w, projected: p?.final ?? null, left: p?.games_left ?? null, starters: [], hurt: [] };
      };
      return { away: side(g.a, win), home: side(g.h, 1 - win), live: 0 };
    });
}

/** ტაბლოს პატარა უჯრა: ორი გუნდი ერთმანეთის ქვეშ */
function Tile({ pair, mine }: { pair: Pair; mine: boolean }) {
  const { away, home, live } = pair;
  const left = (away.left ?? 0) + (home.left ?? 0);
  return (
    <>
      <span className="score-tile-status">
        {live > 0 ? <b className="text-loss">LIVE · {live}</b> : <span>{left > 0 ? `${left} თამაში დარჩა` : "დასრულდა"}</span>}
        {mine && <b className="text-foreground">შენი მატჩი</b>}
      </span>
      {[away, home].map((s, i) => {
        const lead = s.score >= (i ? away : home).score;
        return (
          <span key={s.name} className={cn("score-tile-row", lead && "is-lead")}>
            <TeamAvatar name={s.name} size={20} badge={false} />
            <span className="min-w-0 flex-1 truncate">{clean(s.name)}</span>
            <span className="score">{pts(s.score)}</span>
          </span>
        );
      })}
    </>
  );
}

/** კვირის ტაბლო. onPick-ით უჯრა მატჩს ირჩევს, მის გარეშე Live გვერდზე გადადის */
export default function Scoreboard({ pairs, active, onPick }: { pairs: Pair[]; active?: number; onPick?: (i: number) => void }) {
  const myTid = useMyTeam();
  if (!pairs.length) return null;
  return (
    <div className="scoreboard" role="group" aria-label="ამ კვირის მატჩები">
      {pairs.map((p, i) => {
        const mine = myTid != null && (p.away.tid === myTid || p.home.tid === myTid);
        const k = `${p.away.name}-${p.home.name}`;
        return onPick ? (
          <button key={k} type="button" aria-pressed={active === i} onClick={() => onPick(i)} className="score-tile">
            <Tile pair={p} mine={mine} />
          </button>
        ) : (
          <Link key={k} to="/live" className="score-tile">
            <Tile pair={p} mine={mine} />
          </Link>
        );
      })}
    </div>
  );
}

/** მთავარი გვერდის მატჩი: თითო ნახევარი იმ NBA გუნდის ფერშია, რომელსაც მენეჯერი გულშემატკივრობს */
export function MatchHero({ away, home }: { away: Side; home: Side }) {
  const fans = [useFan(away.name), useFan(home.name)];
  // ერთი და იგივე გუნდის ფანები რომ არ აირიონ, მეორე ნახევარი ნეიტრალურია
  const codes = [fans[0], fans[1] === fans[0] ? null : fans[1]];
  const half = (s: Side, o: Side, i: number) => {
    const best = star(s);
    return (
      <div className={cn("match-half", i === 1 && "is-home")} style={{ background: nbaSurface(codes[i], 74) }}>
        <div className="match-text">
          <Link to={s.tid ? `/team/${s.tid}` : "/live"} className="match-team">
            <TeamAvatar name={s.name} size={44} badge={false} />
            <span className="match-name">{clean(s.name)}</span>
          </Link>
          <div className={cn("score match-score", s.score < o.score && "opacity-60")}>{pts(s.score)}</div>
          <div className="match-sub tabular">
            {s.today > 0 && <b>+{pts(s.today)} დღეს</b>}
            {s.projected != null && <span>პროგნოზი {fmt(Math.round(s.projected))}</span>}
            <span>{(s.left ?? 0) > 0 ? `დარჩა ${s.left} თამაში` : "თამაშები დაასრულა"}</span>
          </div>
        </div>
        {best && (
          <Link to={`/player/${best.pid}`} className="match-star">
            <PlayerPhoto pid={best.pid} className="match-star-img" />
            <span className="match-star-name tabular">{best.name.split(" ").slice(1).join(" ") || best.name}{best.points > 0 && <b>{pts(best.points)}</b>}</span>
          </Link>
        )}
      </div>
    );
  };
  const w = Math.round(away.win * 100);
  return (
    <>
      <div className="match-hero">
        {half(away, home, 0)}
        {half(home, away, 1)}
      </div>
      <div className="match-odds tabular" title="ითვლება ქულა ახლა, დარჩენილი თამაშები, ტრავმები და დაბრუნების თარიღები">
        <b>{w}%</b>
        <span className="match-bar" aria-hidden>
          <span style={{ width: `${w}%`, background: nbaTint(codes[0]) }} />
          <span style={{ flex: 1, background: nbaTint(codes[1]) }} />
        </span>
        <b>{100 - w}%</b>
        <span className="match-odds-label">მოგების შანსი</span>
      </div>
    </>
  );
}

const SLOTS = ["PG", "SG", "SF", "PF", "C", "G", "F", "SG/SF", "G/F", "PF/C", "F/C", "UT", "UTIL"];
const order = (p: LivePlayer) => {
  const i = SLOTS.indexOf(p.slot);
  return i < 0 ? SLOTS.length : i;
};
const bySlot = (list: LivePlayer[]) => [...list].sort((a, b) => order(a) - order(b) || b.points - a.points);

function LineupPlayer({ p, ahead, right }: { p?: LivePlayer; ahead: boolean; right?: boolean }) {
  if (!p) return <span className="lineup-player text-muted-foreground">—</span>;
  const parts = p.name.split(" ");
  const short = parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : p.name;
  return (
    <Link to={`/player/${p.pid}`} className={cn("lineup-player", right && "is-home")}>
      <span className="lineup-photo"><PlayerPhoto pid={p.pid} className="h-full w-full" /></span>
      <span className="min-w-0 flex-1">
        <span className="lineup-name">{short}</span>
        <span className="lineup-meta">
          {p.status === "live" ? <b className="text-loss">LIVE{p.clock ? ` ${p.clock}` : ""}</b> : p.injury && !["ACTIVE", "NORMAL"].includes(p.injury) ? <b className="text-loss">{injuryLabel(p.injury)}{p.outlook?.chance ? ` ${Math.round(p.outlook.chance * 100)}%` : ""}</b> : <span>{p.pro}</span>}
          <span>{p.week_left > 0 ? `დარჩა ${p.week_left}` : "მორჩა"}</span>
        </span>
      </span>
      <span className={cn("score lineup-points", ahead && "is-ahead")}>{pts(p.points)}</span>
    </Link>
  );
}

/** შემადგენლობები პოზიციების მიხედვით, ერთმანეთის პირისპირ */
export function LineupCompare({ away, home }: { away: Side; home: Side }) {
  const a = bySlot(away.starters);
  const h = bySlot(home.starters);
  const n = Math.max(a.length, h.length);
  if (!n) return null;
  return (
    <div className="lineup">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="lineup-row">
          <LineupPlayer p={a[i]} ahead={(a[i]?.points ?? 0) > (h[i]?.points ?? 0)} />
          <span className="lineup-slot">{(a[i] ?? h[i])?.slot}</span>
          <LineupPlayer p={h[i]} ahead={(h[i]?.points ?? 0) > (a[i]?.points ?? 0)} right />
        </div>
      ))}
      {(away.hurt.length > 0 || home.hurt.length > 0) && (
        <div className="lineup-hurt">
          <InjuryPanel players={away.hurt} title={`${clean(away.name)}: IR და ტრავმები`} />
          <InjuryPanel players={home.hurt} title={`${clean(home.name)}: IR და ტრავმები`} className="sm:col-start-2" />
        </div>
      )}
    </div>
  );
}
