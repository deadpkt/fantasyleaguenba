import { useState } from "react";
import { Link } from "react-router-dom";
import { Crown } from "lucide-react";
import { useData } from "@/lib/league";
import { clean, fmt } from "@/lib/format";
import { espnImage } from "@/lib/logos";
import { NBA, nbaLogo, nbaSurface } from "@/lib/nba";
import type { Manager, TableRow } from "@/types";
import { achievements } from "@/lib/badges";
import { useMyTeam } from "@/lib/myTeam";
import PageHeader from "@/components/layout/PageHeader";
import { TeamAvatar } from "@/components/league/team";
import { cn } from "@/lib/utils";

function Photo({ m }: { m: Manager }) {
  const [broken, setBroken] = useState(false);
  if (!m.logo || broken) return <TeamAvatar name={m.team} size={64} badge={false} className="[&>*:first-child]:rounded-2xl" />;
  return <img src={espnImage(m.logo)} alt={clean(m.team)} loading="lazy" onError={() => setBroken(true)} className="h-16 w-16 rounded-2xl object-cover" />;
}

function ManagerCard({ m, row }: { m: Manager; row?: TableRow }) {
  const data = useData();
  const mine = useMyTeam() === m.tid;
  const earned = achievements(data, m).filter((b) => b.earned);
  const nba = m.fan ? NBA[m.fan] : undefined;
  const career = m.rookie
    ? "პირველი სეზონი ლიგაში"
    : [`კარიერა ${m.w}-${m.l}`, m.titles ? `${m.titles} ტიტული` : null, m.best_week ? `საუკეთესო კვირა ${fmt(m.best_week)}` : null].filter(Boolean).join(" · ");

  return (
    <Link to={`/team/${m.tid}`} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40">
      <article className={cn("h-full overflow-hidden rounded-2xl bg-card transition-colors group-hover:bg-accent", mine && "ring-2 ring-foreground/70")}>
        <div className="flex items-center gap-4 p-5 text-white" style={{ background: nbaSurface(m.fan, 72) }}>
          <Photo m={m} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-lg font-bold tracking-tight">{clean(m.team)}</h2>
              {m.titles > 0 && <Crown className="h-4 w-4 shrink-0" aria-label={`${m.titles} ტიტული`} />}
            </div>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-white/85">
              {nba && <img src={nbaLogo(m.fan!)} alt="" loading="lazy" className="h-5 w-5 shrink-0 object-contain" />}
              <span className="truncate">{nba ? nba.name : m.abbrev}</span>
              {mine && <span className="shrink-0 rounded-full bg-white px-1.5 text-[11px] font-semibold text-black">შენი</span>}
            </div>
          </div>
          {m.ovr != null && (
            <div className="shrink-0 text-right">
              <div className="score text-3xl leading-none">{m.ovr}</div>
              <div className="mt-1 text-[11px] text-white/85">OVR</div>
            </div>
          )}
        </div>
        <div className="space-y-4 p-5">
          {/* ეს სეზონი */}
          <dl className="grid grid-cols-3">
            {(
              [
                ["ადგილი", row?.seed ? `#${row.seed}` : "-"],
                ["W-L", row ? `${row.w}-${row.l}` : "-"],
                ["PF", row ? fmt(Math.round(row.pf)) : "-"],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="score mt-0.5 text-xl">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <p className="truncate text-xs text-muted-foreground">{career}</p>
              {earned.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {earned.slice(0, 6).map((b) => (
                    <span key={b.id} title={`${b.name}: ${b.desc}`} className="grid h-6 w-6 place-items-center rounded-md bg-white/[0.06] text-xs">
                      {b.icon}
                    </span>
                  ))}
                  {earned.length > 6 && <span className="self-center text-[11px] text-muted-foreground">+{earned.length - 6}</span>}
                </div>
              )}
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}

export default function Managers() {
  const { managers, current } = useData();
  const rows = current.table ?? [];
  const rowOf = (m: Manager) => rows.find((r) => r.tid === m.tid) ?? rows.find((r) => clean(r.name) === clean(m.team));
  // ცხრილის მიხედვით; სანამ ESPN-ის ცხრილი არ არის, ტიტულებით
  const sorted = [...managers].sort((a, b) => (rowOf(a)?.seed || 99) - (rowOf(b)?.seed || 99) || b.titles - a.titles);
  return (
    <>
      <PageHeader title={`გუნდები · ${current.label}`} description="ლიგის ყველა გუნდი ამ სეზონის ცხრილის მიხედვით. ფერი იმ NBA გუნდისაა, რომელსაც მენეჯერი გულშემატკივრობს." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((m) => (
          <ManagerCard key={m.team} m={m} row={rowOf(m)} />
        ))}
      </div>
    </>
  );
}
