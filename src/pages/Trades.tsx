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
import TradeBlock from "@/components/league/TradeBlock";

const same = (x: string, y: string) => clean(x) === clean(y);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
/** "22 Oct, 13:35" თბილისის დროით */
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });

function ActivityFeed({ items }: { items: NonNullable<ReturnType<typeof useData>["activity"]> }) {
  const data = useData();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, 6);
  const teamId = (team: string) => data.managers.find((m) => same(m.team, team))?.tid;
  if (!items.length) return null;
  const titles: Record<string, string> = { add: "თავისუფალი აგენტი", waiver: "Waiver", drop: "გაშვება", trade: "ტრეიდი დასრულდა", trade_review: "ტრეიდი განხილვაშია" };
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">ბოლო აქტივობა</h2>
          <p className="text-xs text-muted-foreground">აყვანა, გაშვება და ტრეიდები · ავტომატურად ახლდება</p>
        </div>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-muted-foreground tabular">{items.length} ჩანაწერი</span>
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {shown.map((a) => {
          const trade = a.kind === "trade" || a.kind === "trade_review";
          const tid = a.tid ?? (a.team ? teamId(a.team) : undefined);
          const players = [...(a.added ?? []).map((p) => ({ ...p, action: "აიყვანა" })), ...(a.dropped ?? []).map((p) => ({ ...p, action: "გაუშვა" }))];
          return (
            <article key={a.id} className="flex min-w-0 items-start gap-3 rounded-2xl border border-white/[0.07] bg-card/80 p-3.5 transition-colors hover:border-white/[0.14]">
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border text-xs font-semibold", trade ? "border-[hsl(var(--blue))]/20 bg-[hsl(var(--blue))]/10 text-[hsl(var(--blue))]" : a.kind === "drop" ? "border-white/[0.08] bg-white/[0.04] text-muted-foreground" : "border-win/20 bg-win/10 text-win")}>
                {trade ? <ArrowLeftRight className="h-4 w-4" /> : a.kind === "drop" ? "−" : "+"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{titles[a.kind] ?? "აქტივობა"}</span>
                  <time className="shrink-0 text-[10px] text-muted-foreground tabular" dateTime={a.date}>{when(a.date)}</time>
                </div>
                {trade ? (
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium">
                    {a.sides?.map((side, i) => { const tid = teamId(side.team); return <span key={`${a.id}-${side.team}`} className="inline-flex items-center gap-1.5"><Link to={tid != null ? `/team/${tid}` : "/managers"} className="hover:underline">{clean(side.team)}</Link>{i < (a.sides?.length ?? 0) - 1 && <span className="text-muted-foreground">↔</span>}</span>; })}
                  </div>
                ) : (
                  <div className="mt-1 text-sm font-medium">{tid != null ? <Link to={`/team/${tid}`} className="hover:underline">{clean(a.team ?? "გუნდი")}</Link> : clean(a.team ?? "გუნდი")}</div>
                )}
                {players.length > 0 && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
                  {players.map((p) => <Link key={`${a.id}-${p.pid}-${p.action}`} to={`/player/${p.pid}`} className="inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"><PlayerPhoto pid={p.pid} className="h-5 w-5 rounded-full bg-muted" /><span className="truncate"><span className="mr-1">{p.action}</span><b className="font-medium text-foreground">{p.name}</b></span></Link>)}
                </div>}
                {trade && a.sides?.some((side) => side.gives.length) && <div className="mt-2 text-[11px] text-muted-foreground">{a.sides.map((side) => `${clean(side.team)}: ${side.gives.map((p) => p.name).join(", ")}`).join(" · ")}</div>}
              </div>
            </article>
          );
        })}
      </div>
      {items.length > 6 && <button type="button" onClick={() => setExpanded((x) => !x)} className="w-full rounded-xl border border-white/[0.07] py-2 text-xs text-muted-foreground transition-colors hover:border-white/[0.14] hover:text-foreground">{expanded ? "ნაკლების ჩვენება" : `ყველას ნახვა (${items.length})`}</button>}
    </section>
  );
}

export default function Trades() {
  const data = useData();
  const { trades, current } = data;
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

      <ActivityFeed items={data.activity ?? []} />

      <TradeBlock />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">მიმდინარე სეზონი · {current.label}</h2>
        {cur.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/15 p-5 text-sm text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4" /> ამ სეზონში ჯერ ტრეიდი არ ყოფილა. პირველი ტრეიდი აქ ავტომატურად გამოჩნდება.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {cur.map((t, i) => {
              // რას იღებს გუნდი: მეორე მხარის გაცემული მოთამაშეები; ფასი = დარჩენილი სეზონის მოსალოდნელი ქულა
              const sides = t.sides.map((s) => {
                const gets = t.sides.filter((o) => o.team !== s.team && (o.to == null || same(o.to, s.team))).flatMap((o) => o.gives);
                return { team: s.team, gets, v: gets.reduce((n, g) => n + value(g.pid), 0) };
              });
              const total = sides.reduce((n, g) => n + g.v, 0);
              const best = [...sides].sort((x, y) => y.v - x.v)[0];
              const close = !total || !best || best.v / total < 0.55;
              const share = total && sides[0] ? sides[0].v / total : 0.5;
              return (
                <article key={i} className="space-y-4 rounded-2xl border border-white/[0.08] bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-2">
                      <ArrowLeftRight className="h-3.5 w-3.5" /> {day(t.date)}
                    </span>
                    {t.pending ? (
                      <span className="rounded-full bg-[hsl(var(--gold))]/15 px-2 py-0.5 font-medium text-gold">განხილვაში{t.process_at ? `, გადავლენ ~${when(t.process_at)}` : ""}</span>
                    ) : (
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5">დასრულდა</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {sides.map((s, k) => (
                      <div key={s.team} className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <span className="h-6 w-1 shrink-0 rounded-full" style={{ background: `hsl(var(${k === 0 ? "--red" : "--blue"}))` }} />
                          <TeamAvatar name={s.team} size={26} badge={false} />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{clean(s.team)}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">მიიღო</div>
                        {s.gets.map((g) => {
                          const now = g.pid != null ? byPid.get(g.pid) : undefined;
                          const body = (
                            <>
                              <PlayerPhoto pid={g.pid ?? undefined} className="h-10 w-10 shrink-0 rounded-full bg-muted object-cover" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-medium">{g.name}</span>
                                {now && (
                                  <span className="block truncate text-[11px] text-muted-foreground tabular">
                                    {now.gp ? `${now.avg} ქულა თამაშზე · ${now.gp} თამაში` : `პროგნოზი ${now.per_game}`}
                                    {now.injury && <span className="ml-1 font-semibold text-loss">{injuryLabel(now.injury)}</span>}
                                  </span>
                                )}
                              </span>
                            </>
                          );
                          return g.pid != null ? (
                            <Link key={g.name} to={`/player/${g.pid}`} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] p-2 transition-colors hover:border-white/20">
                              {body}
                            </Link>
                          ) : (
                            <div key={g.name} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] p-2">
                              {body}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {total > 0 && sides.length === 2 && (
                    <div className="space-y-1.5">
                      <div className="flex h-1 overflow-hidden rounded-full bg-white/10">
                        <div className="bg-[hsl(var(--red))]" style={{ width: `${share * 100}%` }} />
                        <div className="w-0.5 bg-card" />
                        <div className="flex-1 bg-[hsl(var(--blue))]" />
                      </div>
                      <div className="text-[11px] text-muted-foreground">{close ? "მოსალოდნელი ღირებულება ახლოსაა" : `მეტი მოსალოდნელი ქულა: ${clean(best.team)}`}</div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {past.map((p) => {
        const max = Math.max(1, ...p.teams.map((t) => t.trades));
        return (
          <section key={p.season} className="mt-10 space-y-3">
            <div>
              <h2 className="text-lg font-semibold">სეზონი {p.season}</h2>
              <p className="text-sm text-muted-foreground">
                სულ {p.total} ტრეიდი. ESPN წინა სეზონების ტრეიდების დეტალებს აღარ აჩვენებს, ამიტომ აქ მხოლოდ რაოდენობა ჩანს.
              </p>
            </div>
            <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-card p-4 sm:p-5">
              {p.teams.map((t) => (
                <div key={t.team} className="grid grid-cols-[minmax(0,1fr)_1.4fr_28px] items-center gap-3 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamAvatar name={t.team} size={22} badge={false} />
                    <span className="truncate">{clean(t.team)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full bg-white/35" style={{ width: `${(t.trades / max) * 100}%` }} />
                  </div>
                  <span className="text-right font-semibold tabular">{t.trades}</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
