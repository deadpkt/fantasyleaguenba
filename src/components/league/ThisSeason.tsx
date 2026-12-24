import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, UserMinus, UserPlus } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { key } from "@/lib/season";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import type { LeagueData, RosterPlayer } from "@/types";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import { dayMonth, injuryLabel } from "@/lib/injury";
import PlayerTile, { Face } from "@/components/league/PlayerTile";

type Owned = RosterPlayer & { owner: string };

/** ყველა გუნდის მოთამაშე ერთ სიაში, მფლობელით */
export function ownedPlayers(data: LeagueData): Owned[] {
  return data.managers.flatMap((m) => m.roster.map((p) => ({ ...p, owner: m.team })));
}

/** ბლოკი: სათაურის ზოლი + ბმული, ქვემოთ შიგთავსი */
function Block({ title, to, link, children }: { title: string; to: string; link: string; children: React.ReactNode }) {
  return (
    <section className="season-block">
      <div className="season-block-heading">
        <h2 className="relative">{title}</h2>
        <Link to={to}>
          {link} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="px-4 pb-4 pt-2">{children}</div>
    </section>
  );
}

/** ბოლო აქტივობა ESPN-იდან: აყვანა, გაშვება, ტრეიდი */
function Activity() {
  const data = useData();
  const list = (data.activity ?? []).slice(0, 6);
  if (!list.length) return <p className="text-sm text-muted-foreground">ჯერ აქტივობა არ ყოფილა.</p>;
  const ago = (iso: string) => {
    const h = Math.round((Date.now() - +new Date(iso)) / 3600_000);
    return h < 1 ? "ახლა" : h < 24 ? `${h} სთ` : `${Math.round(h / 24)} დღე`;
  };
  return (
    <div className="space-y-1">
      {list.map((a) => {
        const trade = a.kind === "trade" || a.kind === "trade_review";
        const who = a.added?.[0] ?? a.dropped?.[0];
        return (
          <div key={a.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
            {trade ? (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[hsl(var(--blue))]/15 text-[hsl(var(--blue))]">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
            ) : (
              <span className="relative h-9 w-9 shrink-0">
                <PlayerPhoto pid={who?.pid} className="h-9 w-9 rounded-full bg-muted" />
                <span className={cn("absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full border-2 border-[hsl(var(--card))]", a.added?.length ? "bg-win" : "bg-zinc-500")}>
                  {a.added?.length ? <UserPlus className="h-2.5 w-2.5 text-black" /> : <UserMinus className="h-2.5 w-2.5 text-black" />}
                </span>
              </span>
            )}
            <div className="min-w-0 flex-1 text-sm">
              {trade ? (
                <div className="truncate">
                  <span className="font-medium">ტრეიდი</span> <span className="text-muted-foreground">{a.sides?.map((x) => clean(x.team)).join(" ↔ ")}</span>
                </div>
              ) : (
                <div className="truncate">
                  <span className="font-medium">{clean(a.team ?? "")}</span>{" "}
                  <span className="text-muted-foreground">{a.added?.length ? `აიყვანა ${a.added.map((x) => x.name).join(", ")}` : `გაუშვა ${a.dropped?.map((x) => x.name).join(", ")}`}</span>
                </div>
              )}
              {!trade && a.added?.length && a.dropped?.length ? <div className="truncate text-[11px] text-muted-foreground">გაუშვა {a.dropped.map((x) => x.name).join(", ")}</div> : null}
            </div>
            <span className="shrink-0 text-[11px] text-muted-foreground tabular">{ago(a.date)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** სატურნირო ცხრილი მოკლედ, პლეიოფის ხაზით */
export function StandingsCard() {
  const data = useData();
  const { current } = data;
  const myTid = useMyTeam();
  const myName = data.managers.find((m) => m.tid === myTid)?.team;
  const isMine = (n: string) => !!myName && key(n) === key(myName);
  const tidOf = (n: string) => data.managers.find((m) => key(m.team) === key(n))?.tid;
  const table = current.table?.length ? current.table.map((r) => ({ name: r.name, seed: r.seed, w: r.w, l: r.l, pf: r.pf })) : current.standings.map((s, i) => ({ ...s, seed: i + 1 }));
  const playoffs = data.settings?.playoff_teams ?? 4;
  return (
    <Block title="ცხრილი" to="/standings" link="სრულად">
      <div className="grid grid-cols-[18px_1fr_44px_56px] gap-2 px-1 pb-1.5 text-[11px] text-muted-foreground">
        <span>#</span>
        <span>გუნდი</span>
        <span className="text-right">W-L</span>
        <span className="text-right">PF</span>
      </div>
      {table.map((s, i) => {
        const tid = tidOf(s.name);
        return (
          <Link
            key={s.name}
            to={tid ? `/team/${tid}` : "/standings"}
            className={cn(
              "grid grid-cols-[18px_1fr_44px_56px] items-center gap-2 rounded-lg px-1 py-1.5 text-sm transition-colors hover:bg-white/[0.04]",
              i === playoffs - 1 && "mb-1.5 rounded-b-none border-b border-white/25 pb-2.5",
              isMine(s.name) && "bg-primary/10",
            )}
          >
            <span className={cn("text-xs tabular", i < playoffs ? "text-foreground" : "text-muted-foreground")}>{s.seed || i + 1}</span>
            <span className="flex min-w-0 items-center gap-2">
              <TeamAvatar name={s.name} size={22} badge={false} />
              <span className="truncate">{clean(s.name)}</span>
            </span>
            <span className="text-right tabular">
              {s.w}-{s.l}
            </span>
            <span className="text-right text-muted-foreground tabular">{fmt(Math.round(s.pf))}</span>
          </Link>
        );
      })}
    </Block>
  );
}

/** სეზონის საუკეთესო მოთამაშეები */
export function Leaders() {
  const data = useData();
  const leaders = ownedPlayers(data)
    .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || b.per_game - a.per_game)
    .slice(0, 6);
  return (
    <section>
      <div className="home-heading">
        <h2>სეზონის ლიდერები</h2>
        <Link to="/stats?tab=players">ყველა <ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>
      <div className="tile-row">
        {leaders.map((p, i) => (
          <PlayerTile key={p.pid} rank={i + 1} pid={p.pid} name={p.name} pro={p.pro} owner={p.owner} value={fmt(p.total ?? 0)} label="ქულა" note={p.gp ? `${p.avg} საშ. · ${p.gp} თამაში` : undefined} />
        ))}
      </div>
    </section>
  );
}

const CATS = [["PTS", "ქულა"], ["REB", "მოხსნა"], ["AST", "პასი"], ["STL", "ჩაჭრა"], ["BLK", "ბლოკი"], ["3PM", "სამიანი"]] as const;

/** ვინ რაშია საუკეთესო: საშუალო ერთ თამაშზე */
export function CategoryLeaders() {
  const players = ownedPlayers(useData()).filter((p) => p.season_line);
  // ერთი-ორი თამაშით ლიდერობა რომ არ გამოვიდეს
  const min = Math.max(0, ...players.map((p) => p.gp)) * 0.4;
  const pool = players.filter((p) => p.gp > 0 && p.gp >= min);
  if (!pool.length) return null;
  return (
    <section>
      <div className="home-heading">
        <h2>ვინ რაშია საუკეთესო</h2>
        <span>საშუალო ერთ თამაშზე</span>
      </div>
      <div className="cat-grid">
        {CATS.map(([k, label]) => (
          <div key={k} className="rounded-2xl bg-card p-4">
            <h3 className="text-[13px] font-semibold">{label} <span className="font-normal text-muted-foreground">{k}</span></h3>
            {[...pool].sort((a, b) => (b.season_line![k] ?? 0) - (a.season_line![k] ?? 0)).slice(0, 4).map((p, i) => (
              <Link key={p.pid} to={`/player/${p.pid}`} className={cn("cat-row", i === 0 && "is-first")}>
                <Face pid={p.pid} pro={p.pro} size={i === 0 ? 46 : 28} />
                <span className="min-w-0 flex-1 truncate">{p.name.split(" ").slice(1).join(" ") || p.name}</span>
                <span className="score">{(p.season_line![k] ?? 0).toFixed(1)}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/** ტრავმირებულები: ჯერ ყველაზე ძლიერი მოთამაშეები */
export function InjuryCard() {
  const [all, setAll] = useState(false);
  const hurt = ownedPlayers(useData()).filter((p) => p.injury).sort((a, b) => b.per_game - a.per_game);
  if (!hurt.length) return null;
  return (
    <section className="season-block">
      <div className="season-block-heading"><h2>ტრავმები ({hurt.length})</h2></div>
      <div className="px-4 pb-4">
        {(all ? hurt : hurt.slice(0, 6)).map((p) => (
          <Link key={p.pid} to={`/player/${p.pid}`} className="flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-white/[0.04]">
            <Face pid={p.pid} pro={p.pro} size={36} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{clean(p.owner)}</span></span>
            <span className="text-right text-xs"><b className="block text-loss">{injuryLabel(p.injury!)}</b>{p.outlook?.ret && <span className="text-muted-foreground">~{dayMonth(p.outlook.ret)}</span>}</span>
          </Link>
        ))}
        {hurt.length > 6 && <button type="button" onClick={() => setAll(!all)} className="more mt-2 !bg-secondary">{all ? "ნაკლების ჩვენება" : "ყველა ტრავმა"}</button>}
      </div>
    </section>
  );
}

export function ActivityCard() {
  return (
    <Block title="ბოლო აქტივობა" to="/trades" link="ტრეიდები">
      <Activity />
    </Block>
  );
}
