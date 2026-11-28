import "./home.css";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Activity as ActivityIcon, ArrowRight, ArrowUpRight, CalendarDays, Radio, Trophy, Users } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
import { Button } from "@/components/ui/button";
import Countdown from "@/components/league/Countdown";
import { TeamAvatar } from "@/components/league/team";
import { SECTIONS } from "@/components/layout/SiteHeader";
import ThisSeason, { HeroWeek } from "@/components/league/ThisSeason";
import { useMyTeam } from "@/lib/myTeam";
import { TeamChoices } from "@/components/league/MyTeamPicker";
import Today from "@/components/league/Today";
import LiveStrip from "@/components/league/LiveStrip";
import Updated from "@/components/league/Updated";

/** "ყველა გვერდის" ბარათების ფერები (HSL) */
const QUICK_COLORS = ["var(--red)", "var(--blue)", "var(--win)", "var(--gold)", "25 95% 60%"];

/** სექციის სათაური: სათაური + აღწერა + (არასავალდებულო) ბმული */
function SectionTitle({ title, sub, to }: { title: ReactNode; sub: string; to?: string }) {
  return (
    <div className="home-section-title flex items-end justify-between gap-3">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        <p className="text-sm text-muted-foreground">{sub}</p>
      </div>
      {to && (
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link to={to}>
            ყველა <ArrowRight />
          </Link>
        </Button>
      )}
    </div>
  );
}

/** ყველა გუნდის ლოგო ერთად: გადაფარვით, ტალღით; მაუსზე იშლება და სახელს აჩვენებს */
function TeamStack({ names }: { names: string[] }) {
  return (
    <Link
      to="/managers"
      className="home-team-stack group/stack inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-4 transition-colors duration-300 hover:border-white/20 hover:bg-white/[0.06]"
    >
      <div className="flex">
        {names.map((n, i) => (
          <div
            key={n}
            className="team-pop relative -ml-2.5 transition-[margin] duration-500 ease-out first:ml-0 group-hover/stack:-ml-0.5 group-hover/stack:first:ml-0"
            style={{ animationDelay: `${300 + i * 70}ms`, zIndex: names.length - i }}
          >
            <div className="team-wave group/t relative" style={{ animationDelay: `${1600 + i * 110}ms` }}>
              <div className="rounded-full ring-2 ring-black transition-transform duration-200 group-hover/t:-translate-y-1 group-hover/t:scale-110">
                <TeamAvatar name={n} size={32} badge={false} />
              </div>
              <span className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md border border-white/10 bg-zinc-900/95 px-2 py-0.5 text-[11px] text-white opacity-0 shadow-lg transition-all duration-200 group-hover/t:translate-y-0 group-hover/t:opacity-100">
                {clean(n)}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="text-xs leading-tight text-muted-foreground">
        <div className="font-semibold text-foreground">{names.length} მენეჯერი</div>
        <span className="inline-flex items-center gap-1">
          ყველა გუნდი <ArrowRight className="h-3 w-3 transition-transform duration-300 group-hover/stack:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export default function Home() {
  const data = useData();
  const { current } = data;
  const myTid = useMyTeam();
  const week = data.projections?.week ?? current.week;
  const standingsLeader = current.standings[0];
  const hasResults = current.standings.some(t => t.w + t.l > 0);
  const myManager = data.managers.find((m) => m.tid === myTid);
  const myRecord = myManager && current.standings.find((t) => clean(t.name) === clean(myManager.team));
  const recentActivity = (data.activity ?? []).slice(0, 4);

  return (
    <div className="home-redesign space-y-10 pb-8 sm:space-y-14">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="home-kicker"><span className="home-season-dot" /> FANTASY NBA <span className="home-kicker-divider" /> {current.label}</div>
          <h1 className="home-league-name">{clean(data.league)}</h1>
          <div className="home-hero-meta"><span>კვირა <b>{week}</b></span><span>{data.managers.length} გუნდი</span><span>ESPN Fantasy</span></div>
          <div className="home-hero-actions">
            <Button asChild className="home-primary-link"><Link to="/live"><Radio className="h-4 w-4" /> Live მატჩები <ArrowUpRight className="h-4 w-4" /></Link></Button>
            <Button asChild variant="outline" className="home-secondary-link"><Link to="/standings">სატურნირო ცხრილი <ArrowRight className="h-4 w-4" /></Link></Button>
          </div>
          <TeamStack names={data.managers.map(t => t.team)} />
        </div>
        <div className="home-featured">
          <div className="home-featured-caption"><span>{current.drafted ? "მიმდინარე კვირა" : "ახალი სეზონი"}</span><span className="tabular">{current.label}</span></div>
          {!current.drafted && current.draft?.date ? <Countdown draft={current.draft} drafted={current.drafted} /> : data.projections && Object.keys(data.projections.teams).length ? <HeroWeek /> : (
            <div className="home-season-placeholder"><CalendarDays className="h-8 w-8 text-muted-foreground" /><h2>კვირა {week}</h2><p>{current.drafted ? "მატჩების მონაცემები მალე გამოჩნდება." : "დრაფტისთვის ვემზადებით."}</p><Link to="/managers">გუნდების ნახვა <ArrowUpRight className="h-4 w-4" /></Link></div>
          )}
          <Link to="/standings" className="home-table-leader">
            <span className="home-leader-icon"><Trophy className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[10px] text-muted-foreground">{hasResults ? "სატურნირო ცხრილის ლიდერი" : "ლიგის გუნდები"}</span><span className="block truncate text-sm font-semibold">{hasResults && standingsLeader ? clean(standingsLeader.name) : `${data.managers.length} გუნდი`}</span></span>
            {hasResults && standingsLeader && <span className="home-record tabular">{standingsLeader.w}<span>–</span>{standingsLeader.l}</span>}
            <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          {myManager && (
            <Link to={`/team/${myManager.tid}`} className="home-my-team">
              <span className="home-my-team-avatar"><TeamAvatar name={myManager.team} size={36} badge={false} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] text-muted-foreground">შენი გუნდი</span>
                <span className="block truncate text-sm font-semibold">{clean(myManager.team)}</span>
              </span>
              <span className="home-my-team-record tabular">{myRecord ? `${myRecord.w}–${myRecord.l}` : `${myManager.roster.length} მოთამაშე`}</span>
              <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          )}
        </div>
      </section>

      <LiveStrip />

      {/* ჯერ არ აურჩევია: მოკლე შეთავაზება */}
      {myTid == null && current.drafted && (
        <section className="home-team-picker space-y-4 rounded-2xl border border-white/[0.08] bg-card p-4 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold"><Users className="h-4 w-4 text-muted-foreground" /> აირჩიე შენი გუნდი</h2>
            <p className="text-sm text-muted-foreground">მონიშნე შენი გუნდი და ადვილად იპოვე მისი შედეგები. არჩევანის შეცვლა ნებისმიერ დროს შეგიძლია.</p>
          </div>
          <TeamChoices data={data} />
        </section>
      )}

      <div className="home-season"><ThisSeason /></div>

      <div className="home-today"><Today /></div>

      {recentActivity.length > 0 && (
        <section className="home-updates" aria-labelledby="home-updates-title">
          <div className="home-updates-heading">
            <div><span className="home-updates-icon"><ActivityIcon className="h-4 w-4" /></span><div><h2 id="home-updates-title">ლიგის ბოლო ცვლილებები</h2><p>ESPN Fantasy-ის უახლესი აქტივობა</p></div></div>
            <div className="home-updates-actions"><Updated at={data.updated_at} /><Button asChild variant="ghost" size="sm"><Link to="/trades">ყველა <ArrowRight /></Link></Button></div>
          </div>
          <div className="home-updates-grid">
            {recentActivity.map((item) => {
              const isTrade = item.kind === "trade" || item.kind === "trade_review";
              const detail = isTrade
                ? item.sides?.map((side) => clean(side.team)).join(" ↔ ") || "გუნდებს შორის გაცვლა"
                : [...(item.added ?? []), ...(item.dropped ?? [])].map((player) => player.name).join(", ") || "როსტერის ცვლილება";
              const label = item.kind === "trade" ? "ტრეიდი დასრულდა" : item.kind === "trade_review" ? "ტრეიდი განხილვაშია" : item.kind === "drop" ? "მოთამაშე გაუშვეს" : "მოთამაშე აიყვანეს";
              const team = item.team || item.sides?.[0]?.team;
              const manager = data.managers.find((m) => m.tid === item.tid) ?? data.managers.find((m) => team && clean(m.team) === clean(team));
              return <Link key={item.id} to={manager ? `/team/${manager.tid}` : "/trades"} className="home-update-row">
                <span className="home-update-mark"><i className={isTrade ? "is-trade" : item.dropped?.length ? "is-drop" : "is-add"} /></span>
                <span className="min-w-0 flex-1"><span className="home-update-label">{label}{team ? ` · ${clean(team)}` : ""}</span><b>{detail}</b></span>
                <time dateTime={item.date}>{new Date(item.date).toLocaleDateString("ka-GE", { day: "numeric", month: "short" })}</time>
                <ArrowUpRight className="home-update-arrow h-4 w-4" />
              </Link>;
            })}
          </div>
        </section>
      )}


      {/* ყველა გვერდი, ჯგუფებად */}
      <section className="space-y-4">
        <SectionTitle title="სექციები" sub="აირჩიე, რა ნახო ლიგაზე" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {SECTIONS.filter((sec) => sec.pages[0].to !== "/").map((sec, i) => {
            const Icon = sec.icon;
            const c = QUICK_COLORS[i % QUICK_COLORS.length];
            return (
              <div
                key={sec.label}
                className="home-guide-card group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-card/90 p-4 transition-colors duration-200 hover:border-white/20 sm:p-5"
                style={{ ["--c" as string]: c }}
              >
                <Link to={sec.pages[0].to} className="relative flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.04] text-[hsl(var(--c))]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{sec.label}</span>
                    <span className="block text-[11px] text-muted-foreground">{sec.pages.length > 1 ? `${sec.pages.length} გვერდი` : "გახსნა"}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
                {sec.pages.length > 1 && (
                  <div className="home-guide-links relative mt-4 grid grid-cols-2 gap-1.5 border-t border-white/[0.06] pt-3">
                    {sec.pages.slice(1).map(({ to, label, icon: PIcon }) => (
                      <Link
                        key={to}
                        to={to}
                        className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
                      >
                        <PIcon className="h-3 w-3 shrink-0" />
                        <span className="truncate">{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
