import { Link } from "react-router-dom";
import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { injuryLabel } from "@/lib/injury";
import PageHeader from "@/components/layout/PageHeader";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import Updated from "@/components/league/Updated";
import { Face } from "@/components/league/PlayerTile";
import { useFans } from "@/lib/logos";
import { nbaSurface, nbaTint } from "@/lib/nba";
import "./season.css";
import TradeBlock from "@/components/league/TradeBlock";

const same = (x: string, y: string) => clean(x) === clean(y);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
/** "22 Oct, 13:35" თბილისის დროით */
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });

function ActivityFeed({ items }: { items: NonNullable<ReturnType<typeof useData>["activity"]> }) {
  const data = useData();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, LIMIT);
  const teamId = (team: string) => data.managers.find((m) => same(m.team, team))?.tid;
  if (!items.length) return null;
  const pros = new Map([...data.managers.flatMap((m) => m.roster), ...(data.waivers ?? [])].map((p) => [p.pid, p.pro] as const));
  const proOf = (pid: number) => pros.get(pid) ?? null;
  return (
    <section className="rounded-2xl bg-card p-5">
      <h2 className="text-lg font-bold tracking-tight">ბოლო აქტივობა</h2>
      <div className="mt-2">
        {shown.map((a) => {
          const trade = a.kind === "trade" || a.kind === "trade_review";
          const team = a.team ?? a.sides?.[0]?.team;
          const tid = a.tid ?? (team ? teamId(team) : undefined);
          const added = a.added ?? [];
          const dropped = a.dropped ?? [];
          return (
            <article key={a.id} className="act">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {team && <TeamAvatar name={team} size={20} badge={false} />}
                <span className="min-w-0 flex-1 truncate">{tid != null ? <Link to={`/team/${tid}`} className="font-semibold text-foreground hover:underline">{clean(team!)}</Link> : clean(team ?? "გუნდი")}</span>
                <time className="shrink-0 tabular" dateTime={a.date}>{when(a.date)}</time>
              </div>
              {trade ? (
                <div className="mt-2 space-y-1 text-sm">
                  <div className="font-medium">{a.kind === "trade_review" ? "ტრეიდი განხილვაშია" : "ტრეიდი დასრულდა"}</div>
                  {a.sides?.map((x) => <div key={x.team} className="text-muted-foreground">{clean(x.team)} გასცემს: <span className="text-foreground">{x.gives.map((p) => p.name).join(", ")}</span></div>)}
                </div>
              ) : (
                [...added.map((p) => [p, true] as const), ...dropped.map((p) => [p, false] as const)].map(([p, up]) => (
                  <Link key={`${p.pid}-${up}`} to={`/player/${p.pid}`} className="act-player">
                    <Face pid={p.pid} pro={proOf(p.pid)} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                    <span className={cn("shrink-0 text-xs font-semibold", up ? "text-win" : "text-muted-foreground")}>{up ? (a.kind === "waiver" ? "აიყვანა Waiver-ით" : "აიყვანა") : "გაუშვა"}</span>
                  </Link>
                ))
              )}
            </article>
          );
        })}
      </div>
      {items.length > LIMIT && <button type="button" onClick={() => setExpanded((x) => !x)} className="more mt-3 !bg-secondary">{expanded ? "ნაკლების ჩვენება" : `ყველას ნახვა (${items.length})`}</button>}
    </section>
  );
}

const LIMIT = 8;

export default function Trades() {
  const data = useData();
  const { trades, current } = data;
  const fan = useFans();
  // მოთამაშის ამჟამინდელი ფორმა (ვისაც ახლა ჰყავს)
  const byPid = new Map(data.managers.flatMap((m) => m.roster.map((p) => [p.pid, p] as const)));
  const value = (pid: number | null) => {
    const p = pid != null ? byPid.get(pid) : undefined;
    if (!p) return 0;
    const status = (p.injury ?? "").toUpperCase();
    const availability = status.includes("INJURY_RESERVE") ? 0.75 : status.includes("OUT") ? 0.9 : status.includes("SUSP") ? 0.95 : 1;
    return p.per_game * p.ros_games * availability;
  };
  const cur = trades?.current ?? [];
  const past = trades?.past ?? [];

  return (
    <>
      <PageHeader title="ტრეიდები" description="მიმდინარე ტრეიდები და ლიგის ბოლო აქტივობა.">
        <Updated at={data.updated_at} />
      </PageHeader>

      <div className="trades">
      <div className="min-w-0 space-y-12">
      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">ტრეიდები {current.label}</h2>
        {cur.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl bg-card p-5 text-sm text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4" /> ამ სეზონში ჯერ ტრეიდი არ ყოფილა. პირველი ტრეიდი აქ ავტომატურად გამოჩნდება.
          </div>
        ) : (
          <div className="space-y-5">
            {cur.map((t, i) => {
              // რას იღებს გუნდი: მეორე მხარის გაცემული მოთამაშეები; ფასი = დარჩენილი სეზონის მოსალოდნელი ქულა
              const sides = t.sides.map((s) => {
                const gets = t.sides.filter((o) => o.team !== s.team && (o.to == null || same(o.to, s.team))).flatMap((o) => o.gives);
                return { team: s.team, gets, v: gets.reduce((n, g) => n + value(g.pid), 0) };
              });
              const total = sides.reduce((n, g) => n + g.v, 0);
              const best = [...sides].sort((x, y) => y.v - x.v)[0];
              const close = !total || !best || best.v / total < 0.55;
              const codes = sides.map((x, k) => (k > 0 && fan(x.team) === fan(sides[0].team) ? null : fan(x.team)));
              const share = total && sides[0] ? sides[0].v / total : 0.5;
              return (
                <article key={i} className="td bg-card">
                  <div className="td-duo">
                    {sides.map((s, k) => (
                      <div key={s.team} className="td-half" style={{ background: nbaSurface(codes[k], 72) }}>
                        <div className="td-team">
                          <TeamAvatar name={s.team} size={34} badge={false} />
                          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{clean(s.team)}</span><span className="block text-xs text-white/85">მიიღო</span></span>
                        </div>
                        <div className="td-players">
                          {s.gets.map((g) => {
                            const now = g.pid != null ? byPid.get(g.pid) : undefined;
                            const body = (
                              <>
                                <span className="td-photo"><PlayerPhoto pid={g.pid ?? undefined} className="h-full w-full" /></span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-semibold">{g.name}</span>
                                  {now && (
                                    <span className="block text-xs text-white/85 tabular">
                                      {now.gp ? `${now.avg} ქულა თამაშზე, ${now.gp} თამაში` : `პროგნოზი ${now.per_game}`}
                                      {now.injury && <b className="ml-1.5">{injuryLabel(now.injury)}</b>}
                                    </span>
                                  )}
                                </span>
                              </>
                            );
                            return g.pid != null ? <Link key={g.name} to={`/player/${g.pid}`} className="td-player">{body}</Link> : <div key={g.name} className="td-player">{body}</div>;
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="td-foot">
                    <span>{day(t.date)}</span>
                    {t.pending ? <b className="text-gold">განხილვაში{t.process_at && new Date(t.process_at).getTime() > Date.now() ? `, გადავლენ ~${when(t.process_at)}` : ""}</b> : <span>დასრულდა</span>}
                    {total > 0 && sides.length === 2 && (
                      <span className="td-value">
                        <span>{close ? "თანაბარი ტრეიდი" : <>უკეთესი გამოვიდა <b className="text-foreground">{clean(best.team)}</b>-სთვის</>}</span>
                        <span className="td-bar" aria-hidden><i style={{ width: `${share * 100}%`, background: nbaTint(codes[0]) }} /><i style={{ flex: 1, background: nbaTint(codes[1]) }} /></span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <TradeBlock />

      {past.map((p) => {
        const max = Math.max(1, ...p.teams.map((t) => t.trades));
        return (
          <section key={p.season} className="space-y-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight">სეზონი {p.season}</h2>
              <p className="text-sm text-muted-foreground">
                სულ {p.total} ტრეიდი. ESPN წინა სეზონების ტრეიდების დეტალებს აღარ აჩვენებს, ამიტომ აქ მხოლოდ რაოდენობა ჩანს.
              </p>
            </div>
            <div className="space-y-2.5 rounded-2xl bg-card p-4 sm:p-5">
              {p.teams.map((t) => (
                <div key={t.team} className="grid grid-cols-[minmax(0,1fr)_1.4fr_28px] items-center gap-3 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamAvatar name={t.team} size={30} badge={false} />
                    <span className="truncate">{clean(t.team)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full" style={{ width: `${(t.trades / max) * 100}%`, background: nbaTint(fan(t.team)) }} />
                  </div>
                  <span className="text-right font-semibold tabular">{t.trades}</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
      </div>
      <ActivityFeed items={data.activity ?? []} />
      </div>
    </>
  );
}
