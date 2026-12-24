import "./season.css";
import "./home.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { LiveData } from "@/types";
import { useData } from "@/lib/league";
import { useApi } from "@/lib/useApi";
import { normalizeLive } from "@/lib/normalize";
import { clean } from "@/lib/format";
import { useMyTeam } from "@/lib/myTeam";
import { Skeleton } from "@/components/ui/skeleton";
import Countdown from "@/components/league/Countdown";
import { ActivityCard, CategoryLeaders, InjuryCard, Leaders, StandingsCard } from "@/components/league/ThisSeason";
import { TeamChoices } from "@/components/league/MyTeamPicker";
import { NbaToday, TodayGames, WeekStars } from "@/components/league/Today";
import { LiveNow } from "@/components/league/LiveStrip";
import Updated from "@/components/league/Updated";
import Scoreboard, { LineupCompare, MatchHero, pairsFromLeague, pairsFromLive } from "@/components/league/Scoreboard";

export default function Home() {
  const data = useData();
  const { current } = data;
  const myTid = useMyTeam();
  const { state } = useApi<LiveData>("/api/live", 30_000);
  const live = state.status === "ready" ? normalizeLive(state.data) : null;
  const week = live?.period ?? data.projections?.week ?? current.week;
  const pairs = live?.matchups.length ? pairsFromLive(live) : pairsFromLeague(data);

  // საწყისი მატჩი: ჩემი, თუ არა — ყველაზე თანაბარი. სახელით ვიმახსოვრებთ, რომ განახლებამ არ გადართოს
  const [picked, setPicked] = useState<string | null>(null);
  const pickedAt = pairs.findIndex((p) => clean(p.away.name) === picked || clean(p.home.name) === picked);
  const mineAt = myTid == null ? -1 : pairs.findIndex((p) => p.away.tid === myTid || p.home.tid === myTid);
  const closest = pairs.reduce((best, p, i) => (Math.abs(p.away.win - 0.5) < Math.abs(pairs[best].away.win - 0.5) ? i : best), 0);
  const active = pickedAt >= 0 ? pickedAt : mineAt >= 0 ? mineAt : closest;
  const match = pairs[active];

  return (
    <div className="home space-y-5 pb-10 pt-5 sm:pt-8">
      <header className="home-bar">
        <h1 className="capitalize">{clean(data.league)}</h1>
        <p className="tabular">სეზონი {current.label} · კვირა {week} · {data.managers.length} გუნდი</p>
        <Updated at={live?.updated ?? data.updated_at} className="ml-auto" />
      </header>

      {current.drafted ? (
        <Scoreboard pairs={pairs} active={active} onPick={(i) => setPicked(clean(pairs[i].away.name))} />
      ) : (
        current.draft?.date && <Countdown draft={current.draft} drafted={current.drafted} />
      )}

      {current.drafted && match && (
        <section key={match.away.name} className="snow-ledge pass-in overflow-hidden rounded-3xl bg-card" aria-label={active === mineAt ? "შენი მატჩი" : "არჩეული მატჩი"}>
          <MatchHero away={match.away} home={match.home} />
        </section>
      )}

      {myTid == null && current.drafted && (
        <section className="home-pick" aria-labelledby="home-pick-title">
          <div>
            <h2 id="home-pick-title">რომელია შენი გუნდი?</h2>
            <p>აირჩიე და მთავარზე შენი მატჩი პირველი გაიხსნება.</p>
          </div>
          <TeamChoices data={data} />
        </section>
      )}

      {live && <LiveNow data={live} />}
      {live && <NbaToday games={live.nba ?? []} />}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {current.drafted && match && (
            <section className="season-block">
              <div className="season-block-heading">
                <h2>შემადგენლობები</h2>
                <Link to="/live">Live დეტალები <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
              {live ? <LineupCompare away={match.away} home={match.home} /> : state.status === "loading" ? (
                <div className="space-y-2 p-4" role="status" aria-label="შემადგენლობა იტვირთება">
                  {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-10" />)}
                </div>
              ) : <p className="px-5 pb-5 text-sm text-muted-foreground">შემადგენლობა ვერ ჩაიტვირთა.</p>}
            </section>
          )}
          {live && <TodayGames data={live} />}
        </div>
        <div className="min-w-0 space-y-4 lg:col-span-4">
          <StandingsCard />
          <InjuryCard />
          <ActivityCard />
        </div>
      </div>

      {live && <WeekStars data={live} />}
      <CategoryLeaders />
      <Leaders />
    </div>
  );
}
