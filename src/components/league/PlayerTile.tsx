import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { clean } from "@/lib/format";
import { cn } from "@/lib/utils";
import { nbaCode, nbaLogo, nbaSurface } from "@/lib/nba";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";

/** მოთამაშის ბარათი: ფოტო მისი NBA გუნდის ფერზე, ქვემოთ სახელი, მფლობელი და ერთი მთავარი ციფრი */
export default function PlayerTile({ pid, name, pro, owner, value, label, note, rank }: { pid: number; name: string; pro?: string | null; owner?: string; value: string; label: string; note?: ReactNode; rank?: number }) {
  const [first, ...rest] = name.split(" ");
  const code = pro ? nbaCode(pro) : null;
  return (
    <Link to={`/player/${pid}`} className="player-tile">
      <span className="player-tile-photo" style={{ background: nbaSurface(code, 78) }}>
        {rank && <span className="player-tile-rank score">{rank}</span>}
        {code && <img src={nbaLogo(code)} alt="" loading="lazy" className="player-tile-logo" />}
        <PlayerPhoto pid={pid} className="player-tile-img" />
      </span>
      <span className="player-tile-body">
        <span className="block truncate text-[11px] text-muted-foreground">{rest.length ? first : "\u00a0"}</span>
        <span className="block truncate text-[15px] font-semibold leading-tight">{rest.join(" ") || first}</span>
        <span className="mt-2.5 flex items-baseline gap-1.5">
          <span className="score text-2xl leading-none">{value}</span>
          <span className="truncate text-[11px] text-muted-foreground">{label}</span>
        </span>
        {note && <span className="mt-1.5 block truncate text-[11px] text-muted-foreground tabular">{note}</span>}
        {owner && (
          <span className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <TeamAvatar name={owner} size={16} badge={false} />
            <span className="truncate">{clean(owner)}</span>
          </span>
        )}
      </span>
    </Link>
  );
}

/** მრგვალი ფოტო მოთამაშის NBA გუნდის ფერზე */
export function Face({ pid, pro, size = 40, className }: { pid?: number | null; pro?: string | null; size?: number; className?: string }) {
  return (
    <span className={cn("face", className)} style={{ width: size, height: size, background: nbaSurface(pro ? nbaCode(pro) : null, 78) }}>
      <PlayerPhoto pid={pid ?? undefined} className="h-full w-full" />
    </span>
  );
}
