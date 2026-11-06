import { Link } from "react-router-dom";
import { ArrowLeftRight } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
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

export default function Trades() {
  const data = useData();
  const { trades, current } = data;
  // მოთამაშის ამჟამინდელი ფორმა (ვისაც ახლა ჰყავს)
  const byPid = new Map(data.managers.flatMap((m) => m.roster.map((p) => [p.pid, p] as const)));
  const value = (pid: number | null) => {
    const p = pid != null ? byPid.get(pid) : undefined;
    return p ? p.per_game * Math.max(p.ros_games, 1) : 0;
  };
  const cur = trades?.current ?? [];
  const past = trades?.past ?? [];

  return (
    <>
      <PageHeader title="ტრეიდები" description="ვინ ვის რა მისცა. მიმდინარე სეზონის ტრეიდები ESPN-იდან ავტომატურად ემატება. ESPN ტრეიდს 24 საათი განიხილავს და მერე გადაჰყავს მოთამაშეები.">
        <Updated at={data.updated_at} />
      </PageHeader>

      <TradeBlock />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">ტრეიდები · {current.label}</h2>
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
                      <div className="text-[11px] text-muted-foreground">{close ? "დარჩენილი სეზონის პროგნოზით თანაბარი ტრეიდია" : `დარჩენილი სეზონის პროგნოზით უკეთესია: ${clean(best.team)}`}</div>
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
