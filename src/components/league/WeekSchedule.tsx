import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import type { LiveData, LiveDay, LivePlayer, LiveTeam } from "@/types";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import { chanceOn, injuryLabel } from "@/lib/injury";
import { TeamAvatar } from "@/components/league/team";
import { Face } from "@/components/league/PlayerTile";
import { useFans } from "@/lib/logos";
import { nbaSurface } from "@/lib/nba";
import "@/pages/season.css";

const WEEKDAY = ["კვ", "ორშ", "სამ", "ოთხ", "ხუთ", "პარ", "შაბ"];

const dayOf = (d: LiveDay) => (d.date ? new Date(`${d.date}T12:00:00Z`) : null);
export const weekday = (d: LiveDay) => {
  const x = dayOf(d);
  return x ? WEEKDAY[x.getUTCDay()] : `დღე ${d.sp}`;
};
const tbilisi = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tbilisi",
  });

const roster = (t: LiveTeam) => [...t.starters, ...t.bench];
const plays = (p: LivePlayer, sp: number) => p.games?.[String(sp)];
/** იმ დღეს თამაშობს: შანსი 50% მაინც აქვს და IR-ში არ ზის */
const counts = (p: LivePlayer, sp: number) => (chanceOn(p, sp) ?? 0) >= 0.5;

/** რომელი დღე გაიხსნას: ხვალ, თუ კვირა არ მთავრდება, თორემ დღეს */
function defaultDay(days: LiveDay[]) {
  const i = days.findIndex((d) => d.today);
  if (i === -1) return days.find((d) => !d.past)?.sp ?? days[0]?.sp;
  return (days[i + 1] ?? days[i]).sp;
}

/** დღის სახელი ღილაკზე: დღეს, ხვალ, მერე კვირის დღე */
function dayName(days: LiveDay[], d: LiveDay) {
  if (d.today) return "დღეს";
  const t = days.findIndex((x) => x.today);
  if (t !== -1 && days[t + 1]?.sp === d.sp) return "ხვალ";
  return `${weekday(d)} ${dayOf(d)?.getUTCDate() ?? ""}`;
}

/** ვისაც იმ დღეს თამაში აქვს: ჯერ ვინც ითამაშებს, ბოლოს OUT-ზე მყოფები */
const playing = (t: LiveTeam, sp: number) =>
  roster(t)
    .filter((p) => plays(p, sp))
    .sort((a, b) => Number(counts(b, sp)) - Number(counts(a, sp)) || b.per_game - a.per_game);

function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
      <div className="min-h-0 overflow-hidden" style={{ visibility: open ? "visible" : "hidden" }}>{children}</div>
    </div>
  );
}

const tipOf = (p: LivePlayer, sp: number) => plays(p, sp)?.[1] ?? null;
const byTip = (sp: number) => (a: LivePlayer, b: LivePlayer) => (tipOf(a, sp) ?? "z").localeCompare(tipOf(b, sp) ?? "z") || b.per_game - a.per_game;

function PlayerLine({ p, sp }: { p: LivePlayer; sp: number }) {
  const chance = chanceOn(p, sp) ?? 0;
  const [opp, tip] = plays(p, sp)!;
  return (
    <Link to={`/player/${p.pid}`} className={cn("wp-player", !counts(p, sp) && "is-out")}>
      <Face pid={p.pid} pro={p.pro} size={42} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{p.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {p.pro} vs {opp}
          {(p.slot === "IR" || p.injury) && <b className="ml-1.5 text-loss">{p.slot === "IR" ? "IR" : injuryLabel(p.injury!)}{chance > 0 && chance < 1 && ` ${Math.round(chance * 100)}%`}</b>}
        </span>
      </span>
      {tip && <span className="score shrink-0 text-sm">{tbilisi(tip)}</span>}
    </Link>
  );
}

function MatchRow({ away, home, sp, open, onToggle }: { away: LiveTeam; home: LiveTeam; sp: number; open: boolean; onToggle: () => void }) {
  const box = useRef<HTMLElement>(null);
  // დანარჩენები რომ იმალება, გახსნილი ეკრანზე უნდა დარჩეს
  useEffect(() => {
    if (open) box.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const myTid = useMyTeam();
  const fan = useFans();
  const sides = [away, home].map((t, i) => {
    const all = playing(t, sp);
    return { t, all, on: all.filter((p) => counts(p, sp)), code: i === 1 && fan(away.name) === fan(home.name) ? null : fan(t.name) };
  });
  const tips = sides.flatMap((s) => s.on.map((p) => tipOf(p, sp))).filter(Boolean).sort() as string[];
  const diff = sides[0].on.length - sides[1].on.length;
  return (
    <article ref={box} className="wp-match pass-in">
      <button type="button" onClick={onToggle} aria-expanded={open} className="wp-head">
        <span className="wp-duo">
          {sides.map(({ t, on, code }, i) => (
            <span key={t.name} className={cn("wp-half", i === 1 && "is-right")} style={{ background: nbaSurface(code, 72) }}>
              <TeamAvatar name={t.name} size={38} badge={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{clean(t.name)}</span>
                {myTid != null && t.tid === myTid && <span className="block text-xs text-white/85">შენი გუნდი</span>}
              </span>
              <span className={cn("score text-4xl leading-none", on.length < sides[1 - i].on.length && "opacity-60")}>{on.length}</span>
            </span>
          ))}
        </span>
        <span className="wp-faces">
          {sides.map(({ t, on }, i) => (
            <span key={t.name} className={cn(i === 1 && "is-right")}>
              {on.length === 0 && <span className="text-xs text-muted-foreground">არავინ თამაშობს</span>}
              {on.slice(0, 7).map((p) => <Face key={p.pid} pid={p.pid} pro={p.pro} size={36} />)}
              {on.length > 7 && <span className="wp-more">+{on.length - 7}</span>}
            </span>
          ))}
        </span>
        <span className="wp-foot">
          <span className="min-w-0 truncate">{diff === 0 ? "თანაბარი რაოდენობა" : `${clean((diff > 0 ? away : home).name)}: ${Math.abs(diff)}-ით მეტი`}{tips[0] && `, იწყება ${tbilisi(tips[0])}-ზე`}</span>
          <span className="flex shrink-0 items-center gap-1">{open ? <><ArrowLeft className="h-4 w-4" /> ყველა მატჩი</> : <>ვინ და როდის <ChevronDown className="h-4 w-4" /></>}</span>
        </span>
      </button>
      <Fold open={open}>
        <div className="wp-lists">
          {sides.map(({ t, all }) => (
            <div key={t.name} className="min-w-0">
              <div className="mb-1 px-2 text-xs text-muted-foreground">{clean(t.name)}</div>
              {all.length === 0 ? <p className="px-2 text-sm text-muted-foreground">არავინ</p> : [...all].sort((a, b) => Number(counts(b, sp)) - Number(counts(a, sp)) || byTip(sp)(a, b)).map((p) => <PlayerLine key={p.pid} p={p} sp={sp} />)}
            </div>
          ))}
        </div>
      </Fold>
    </article>
  );
}

const FOLD_KEY = "wcf-who-plays-open";

/** ლაივის გვერდზე: აირჩიე დღე და ნახე, ვინ თამაშობს თითო მატჩაფში */
export function WeekPlanner({ data }: { data: LiveData }) {
  const days = (data.days ?? []).filter((d) => !d.past);
  const [sp, setSp] = useState(() => defaultDay(days));
  const [focus, setFocus] = useState<number | null>(null);
  // მთელი სექციის აკეცვა: არჩევანი ამ ბრაუზერში ინახება
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(FOLD_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(FOLD_KEY, open ? "0" : "1");
    } catch {
      /* private mode */
    }
  };
  if (!days.length || sp == null || !data.drafted) return null;
  const total = (x: number) => data.matchups.reduce((n, m) => n + [...playing(m.away, x), ...playing(m.home, x)].filter((p) => counts(p, x)).length, 0);
  const selectedDay = days.find((day) => day.sp === sp);
  const selectedTotal = selectedDay ? total(selectedDay.sp) : 0;

  const busiest = Math.max(1, ...days.map((d) => total(d.sp)));
  // დღის ყველაზე ძლიერი მოთამაშეები: დაკეცილ სექციაზეც ჩანს
  const stars = data.matchups.flatMap((m) => [...playing(m.away, sp), ...playing(m.home, sp)]).filter((p) => counts(p, sp)).sort((a, b) => b.per_game - a.per_game);

  return (
    <section className="wp snow-ledge mb-5" aria-label="ვინ თამაშობს">
      <button type="button" onClick={toggle} aria-expanded={open} className="wp-head wp-title">
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-bold tracking-tight">ვინ თამაშობს</span>
          <span className="mt-1 block text-sm text-muted-foreground">{selectedDay ? dayName(days, selectedDay) : ""}: {selectedTotal} მოთამაშე</span>
        </span>
        <span className="wp-stars" aria-hidden>{stars.slice(0, 6).map((p) => <Face key={p.pid} pid={p.pid} pro={p.pro} size={44} />)}</span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary"><ChevronDown className={cn("h-4 w-4 transition-transform duration-300", open && "rotate-180")} /></span>
      </button>
      <Fold open={open}>
        <div className="wp-body">
          <div className="wp-days">
            {days.map((d) => {
              const n = total(d.sp);
              return (
                <button key={d.sp} type="button" onClick={() => setSp(d.sp)} aria-pressed={sp === d.sp} className="wp-day">
                  <span className="wp-day-name">{dayName(days, d).split(" ")[0]}</span>
                  <span className="score text-2xl leading-none">{dayOf(d)?.getUTCDate() ?? ""}</span>
                  <span className="wp-day-bar" aria-hidden><i style={{ width: `${(n / busiest) * 100}%` }} /></span>
                  <span className="text-xs tabular">{n} მოთ.</span>
                </button>
              );
            })}
          </div>
          <div className="wp-grid">
            {data.matchups.map((m, i) => (focus === null || focus === i) && <MatchRow key={i} away={m.away} home={m.home} sp={sp} open={focus === i} onToggle={() => setFocus(focus === i ? null : i)} />)}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">დრო თბილისით. ტრავმირებულს პროცენტი უწერია: რამდენად მოსალოდნელია, რომ იმ დღეს ითამაშებს. რაოდენობაში ითვლება, თუ 50% მაინც აქვს.</p>
        </div>
      </Fold>
    </section>
  );
}

/** მატჩაფის შიგნით: მოთამაშე × კვირის დღეები */
export function TeamCalendar({ t, days }: { t: LiveTeam; days: LiveDay[] }) {
  const list = roster(t);
  if (!list.length || !days.length) return null;
  const cols = `minmax(110px,1fr) repeat(${days.length}, minmax(34px, 44px))`;
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <div className="min-w-max text-[11px]">
        <div
          className="grid items-end gap-0.5 pb-1 text-muted-foreground"
          style={{ gridTemplateColumns: cols }}
        >
          <span />
          {days.map((d) => (
            <span
              key={d.sp}
              className={cn(
                "text-center leading-tight",
                d.today && "font-semibold text-foreground",
              )}
            >
              {d.today ? "დღეს" : weekday(d)}
              <br />
              <span className="text-[11px]">{dayOf(d)?.getUTCDate()}</span>
            </span>
          ))}
        </div>
        {list.map((p) => (
          <div
            key={p.pid}
            className={cn(
              "grid items-center gap-0.5 border-t border-white/[0.05] py-1",
              p.slot === "IR" && "opacity-50",
            )}
            style={{ gridTemplateColumns: cols }}
          >
            <span className="flex min-w-0 items-center gap-1.5 pr-2">
              <span className="w-7 shrink-0 text-[11px] text-muted-foreground">
                {p.slot}
              </span>
              <span className="truncate">{p.name.split(" ").slice(-1)[0]}</span>
            </span>
            {days.map((d) => {
              const g = plays(p, d.sp);
              return (
                <span
                  key={d.sp}
                  title={
                    g ? `vs ${g[0]}${g[1] ? `, ${tbilisi(g[1])}` : ""}` : ""
                  }
                  className={cn(
                    "rounded py-1 text-center text-[11px]",
                    g
                      ? d.past
                        ? "bg-white/[0.04] text-muted-foreground"
                        : "bg-white/[0.1] font-medium"
                      : "text-white/15",
                    g && !d.past && !counts(p, d.sp) && "text-loss line-through",
                    g && d.today && "ring-1 ring-white/40",
                  )}
                >
                  {g ? g[0] : "·"}
                </span>
              );
            })}
          </div>
        ))}
        <div
          className="grid gap-0.5 border-t border-white/10 pt-1.5 text-muted-foreground"
          style={{ gridTemplateColumns: cols }}
        >
          <span>სულ თამაშობს</span>
          {days.map((d) => (
            <span
              key={d.sp}
              className={cn(
                "text-center font-semibold tabular",
                !d.past && "text-foreground",
              )}
            >
              {list.filter((p) => (d.past ? plays(p, d.sp) : counts(p, d.sp))).length}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
