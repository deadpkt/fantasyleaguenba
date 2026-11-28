import { Crown, Medal, Trophy, TrendingUp, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useData } from "@/lib/league";
import { clean, fmt, pct3 } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import PageHeader from "@/components/layout/PageHeader";
import { Team, TeamAvatar } from "@/components/league/team";
import { tone } from "@/lib/utils";
import LastSeason from "@/components/league/LastSeason";
import DidYouKnow from "@/components/league/DidYouKnow";

export default function History() {
  const { champions, alltime, current, managers } = useData();
  const played = alltime.filter((a) => a.w + a.l + a.t > 0);
  const mostWins = [...played].sort((a, b) => b.w - a.w)[0];
  const mostTitles = [...played].sort((a, b) => b.titles - a.titles || b.finals - a.finals)[0];
  const bestPct = [...played].filter((a) => a.w + a.l >= 10).sort((a, b) => b.pct - a.pct || b.w - a.w)[0];
  const mostSeasons = [...played].sort((a, b) => b.seasons - a.seasons)[0];
  const teamLink = (name: string) => managers.find((m) => m.team === name);

  return (
    <div className="data-studio history-studio">
      <PageHeader title="ისტორია" description="ჩემპიონები და All-Time ცხრილი ყველა სეზონიდან (რეგულარული სეზონის მატჩები)." />

      <div className="mb-12">
        <LastSeason />
      </div>

      <div className="mb-12">
        <DidYouKnow />
      </div>

      <section className="mb-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "ყველაზე მეტი მოგება", row: mostWins, value: mostWins ? String(mostWins.w) : "—", icon: TrendingUp, tone: "text-win" },
          { label: "ყველაზე მეტი ტიტული", row: mostTitles, value: mostTitles ? String(mostTitles.titles) : "—", icon: Crown, tone: "text-gold" },
          { label: "საუკეთესო მოგების % · 10+ მატჩი", row: bestPct, value: bestPct ? pct3(bestPct.pct) : "—", icon: Medal, tone: "text-[hsl(var(--blue))]" },
          { label: "ყველაზე მეტი სეზონი", row: mostSeasons, value: mostSeasons ? String(mostSeasons.seasons) : "—", icon: Users, tone: "text-foreground" },
        ].map(({ label, row, value, icon: Icon, tone: color }) => {
          const manager = row && teamLink(row.team);
          const content = (
            <CardContent className="flex items-center gap-3 p-4 sm:p-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035]"><Icon className={cn("h-5 w-5", color)} /></span>
              <span className="min-w-0">
                <span className="block text-[10px] text-muted-foreground sm:text-xs">{label}</span>
                <span className={cn("block text-2xl font-semibold leading-tight tabular", color)}>{value}</span>
                {row && <span className="block truncate text-[11px] text-muted-foreground">{clean(row.team)}</span>}
              </span>
            </CardContent>
          );
          return manager ? <Link key={label} to={`/team/${manager.tid}`} className="block"><Card className="h-full transition-transform duration-200 hover:-translate-y-0.5">{content}</Card></Link> : <Card key={label} className="h-full">{content}</Card>;
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">ჩემპიონები</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...champions].reverse().map((c) => (
            <Card key={c.season} className="tone-card lift" style={tone("gold")}>
              <CardHeader className="pb-3">
                <CardDescription className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-gold" /> <span className="text-gold">{c.season} ჩემპიონი</span>
                </CardDescription>
                <CardTitle className="flex items-center gap-3 text-xl">
                  <TeamAvatar name={c.team} size={48} />
                  <span className="truncate text-2xl">{clean(c.team)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                <Badge variant="gold">{c.rec}</Badge>
                {c.runner && <span>ფინალი vs {clean(c.runner)}</span>}
              </CardContent>
            </Card>
          ))}
          <Card className="border-dashed bg-transparent shadow-none">
            <CardHeader>
              <CardDescription>{current.label}</CardDescription>
              <CardTitle className="text-xl text-muted-foreground">ჯერ არავინ</CardTitle>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section className="mt-10 space-y-3">
        <div>
          <h2 className="text-lg font-semibold">All-Time</h2>
          <p className="text-sm text-muted-foreground">OVR არის მენეჯერის რეიტინგი 60-დან 99-მდე. ითვლება მოგების %-ით, ქულებით და ტიტულებით.</p>
        </div>
        <Card className="league-table-shell overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>მენეჯერი</TableHead>
                <TableHead className="text-right">OVR</TableHead>
                <TableHead className="text-right">W-L-T</TableHead>
                <TableHead className="hidden text-right sm:table-cell">PCT</TableHead>
                <TableHead className="hidden text-right md:table-cell">PPG</TableHead>
                <TableHead className="hidden text-right md:table-cell">Best wk</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Playoffs</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Finals</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Seasons</TableHead>
                <TableHead className="hidden text-right xl:table-cell">PF</TableHead>
                <TableHead className="text-right">Titles</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {played.map((a, i) => (
                <TableRow key={a.team}>
                  <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                  <TableCell>
                  {teamLink(a.team) ? <Link to={`/team/${teamLink(a.team)!.tid}`} className="block"><Team name={a.team} /></Link> : <Team name={a.team} />}
                  </TableCell>
                  <TableCell className="text-right font-semibold">{a.ovr}</TableCell>
                  <TableCell className="text-right">
                    {a.w}-{a.l}-{a.t}
                  </TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{pct3(a.pct)}</TableCell>
                  <TableCell className="hidden text-right md:table-cell">{fmt(a.ppg)}</TableCell>
                  <TableCell className="hidden text-right md:table-cell">{fmt(a.best_week)}</TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{a.playoffs}</TableCell>
                  <TableCell className="hidden text-right lg:table-cell">{a.finals}</TableCell>
                  <TableCell className="hidden text-right lg:table-cell">{a.seasons}</TableCell>
                  <TableCell className="hidden text-right xl:table-cell">{fmt(a.pf)}</TableCell>
                  <TableCell className="text-right">{a.titles ? <Badge variant="gold">{a.titles}</Badge> : "0"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>
    </div>
  );
}
