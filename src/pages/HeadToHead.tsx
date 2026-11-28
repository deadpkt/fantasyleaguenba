import { useMemo, useState } from "react";
import { CalendarDays, Swords } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PageHeader from "@/components/layout/PageHeader";
import { Team, TeamAvatar } from "@/components/league/team";
import type { PlayedGame } from "@/types";

type SeasonOption = { label: string; games: PlayedGame[]; teams: string[] };

export default function HeadToHead() {
  const data = useData();
  const [selectedSeason, setSelectedSeason] = useState(data.current.label);

  const seasonOptions = useMemo<SeasonOption[]>(() => {
    const currentArchive = data.seasons.find((season) => season.label === data.current.label);
    const currentGames = currentArchive?.games ?? data.current.schedule
      .filter((game) => game.done)
      .map((game) => ({ p: game.p, h: game.h, a: game.a, hs: game.hs, as: game.as, po: false }));
    const currentTeams = currentArchive?.standings.map((team) => team.name) ?? data.current.standings.map((team) => team.name);

    return [
      { label: data.current.label, games: currentGames, teams: currentTeams },
      ...data.seasons
        .filter((season) => season.label !== data.current.label)
        .map((season) => ({
          label: season.label,
          games: season.games,
          teams: season.standings.map((team) => team.name),
        })),
    ];
  }, [data.current, data.seasons]);

  const activeSeason = seasonOptions.find((season) => season.label === selectedSeason) ?? seasonOptions[0];
  const teams = useMemo(() => {
    if (!activeSeason) return [];
    return [...new Set([
      ...activeSeason.teams,
      ...activeSeason.games.flatMap((game) => [game.h, game.a]),
    ].map(clean).filter(Boolean))];
  }, [activeSeason]);

  const cells = useMemo(() => {
    const matrix = new Map<string, Map<string, [number, number]>>();
    const cell = (team: string, opponent: string) => {
      let row = matrix.get(team);
      if (!row) matrix.set(team, row = new Map());
      let value = row.get(opponent);
      if (!value) row.set(opponent, value = [0, 0]);
      return value;
    };

    for (const game of activeSeason?.games ?? []) {
      if (game.hs === game.as) continue;
      const winner = game.hs > game.as ? clean(game.h) : clean(game.a);
      const loser = game.hs > game.as ? clean(game.a) : clean(game.h);
      cell(winner, loser)[0] += 1;
      cell(loser, winner)[1] += 1;
    }
    return matrix;
  }, [activeSeason]);

  const matchupCount = (activeSeason?.games ?? []).filter((game) => game.hs !== game.as).length;

  return (
    <>
      <PageHeader title="Head to Head" description="აირჩიე სეზონი და ნახე გუნდების პირადი დაპირისპირების შედეგები." />

      <div className="mb-4 flex min-w-0 justify-start overflow-hidden">
        <Tabs value={activeSeason?.label ?? selectedSeason} onValueChange={setSelectedSeason}>
          <TabsList className="h-auto max-w-full justify-start gap-1 overflow-x-auto p-1">
            {seasonOptions.map((season, index) => (
              <TabsTrigger key={season.label} value={season.label} className="shrink-0 whitespace-nowrap px-3">
                {index === 0 ? "მიმდინარე" : index === 1 ? "წინა სეზონი" : season.label}
                {index < 2 && <span className="ml-1.5 text-[10px] opacity-70">{season.label}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <Swords className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{activeSeason?.label ?? data.current.label}</p>
              <p className="text-xs text-muted-foreground">{activeSeason?.label === data.current.label ? "მიმდინარე სეზონის H2H" : "სეზონის ისტორიული H2H"}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/50 px-3 py-1.5 text-xs text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" />
            {matchupCount} შედეგიანი მატჩი
          </span>
        </div>

        {matchupCount === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium">ამ სეზონში დასრულებული დაპირისპირება ჯერ არ არის</p>
            <p className="mt-1 text-xs text-muted-foreground">მატჩების შედეგების მიღების შემდეგ H2H ცხრილი აქ გამოჩნდება.</p>
          </div>
        ) : (
          <div className="overflow-x-auto p-3 sm:p-4">
            <div
              role="table"
              aria-label={`${activeSeason?.label ?? ""} H2H მატრიცა`}
              className="grid w-max min-w-full items-center gap-1 text-sm tabular-nums"
              style={{ gridTemplateColumns: `minmax(9rem, 12rem) repeat(${teams.length}, 4.25rem)` }}
            >
              <div role="columnheader" className="sticky left-0 z-20 flex h-10 items-end bg-card px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                გუნდი
              </div>
              {teams.map((team) => (
                <div key={`head-${team}`} role="columnheader" className="flex h-10 items-center justify-center" title={clean(team)}>
                  <TeamAvatar name={team} size={32} />
                </div>
              ))}

              {teams.map((team) => (
                <div key={`row-${team}`} role="row" className="contents">
                  <div role="rowheader" className="sticky left-0 z-10 flex h-10 min-w-0 items-center bg-card pr-2 text-left shadow-[5px_0_10px_-8px_rgba(0,0,0,.7)]">
                    <Team name={team} className="w-full" />
                  </div>
                  {teams.map((opponent) => {
                    if (team === opponent) return <div key={opponent} role="cell" className="flex h-9 items-center justify-center"><div className="h-9 w-12 rounded-lg bg-muted/30" /></div>;
                    const [wins, losses] = cells.get(team)?.get(opponent) ?? [0, 0];
                    return (
                      <div key={opponent} role="cell" className="flex h-9 items-center justify-center">
                        <div
                          title={`${clean(team)} vs ${clean(opponent)} · ${wins}-${losses}`}
                          className={cn(
                            "flex h-9 w-12 items-center justify-center rounded-lg border text-xs font-semibold transition-colors",
                            !wins && !losses && "border-border/50 bg-background/40 text-muted-foreground/60",
                            wins > losses && "border-win/25 bg-win/10 text-win",
                            wins < losses && "border-loss/25 bg-loss/10 text-loss",
                            wins === losses && (wins > 0 || losses > 0) && "border-[hsl(var(--blue)/.25)] bg-[hsl(var(--blue)/.1)] text-[hsl(var(--blue))]",
                          )}
                        >
                          {!wins && !losses ? "–" : `${wins}-${losses}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
