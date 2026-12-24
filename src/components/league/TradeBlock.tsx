import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { useData } from "@/lib/league";
import { clean } from "@/lib/format";
import { injuryLabel } from "@/lib/injury";
import type { Manager, RosterPlayer } from "@/types";
import { TeamAvatar } from "@/components/league/team";
import PlayerTile, { Face } from "@/components/league/PlayerTile";

type Item = { p: RosterPlayer; m: Manager };

/** ტრეიდის ბლოკის მოთამაშეები ESPN-იდან: გასაყიდად გამოტანილი და ხელშეუხებელი */
export function useTradeBlock() {
  const { current, managers } = useData();
  const find = (tid: number, pid: number): Item | null => {
    const m = managers.find((x) => x.tid === tid);
    const p = m?.roster.find((r) => r.pid === pid);
    return m && p ? { p, m } : null;
  };
  const rows = current.table ?? [];
  const onBlock = rows.flatMap((r) => (r.on_block ?? []).map((pid) => find(r.tid, pid))).filter(Boolean) as Item[];
  const untouchable = rows.flatMap((r) => (r.untouchable ?? []).map((pid) => find(r.tid, pid))).filter(Boolean) as Item[];
  onBlock.sort((a, b) => b.p.per_game - a.p.per_game);
  return { onBlock, untouchable, blockIds: new Set(onBlock.map((x) => x.p.pid)), lockIds: new Set(untouchable.map((x) => x.p.pid)) };
}

/** ტრეიდების გვერდზე: ვის რა აქვს გასაყიდად ESPN-ზე */
export default function TradeBlock() {
  const { onBlock, untouchable } = useTradeBlock();
  const teams = [...new Map(untouchable.map((x) => [x.m.tid, x.m])).values()];
  return (
    <section>
      <h2 className="text-xl font-bold tracking-tight">ტრეიდის ბლოკი</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">მოთამაშეები, რომლებიც მენეჯერებმა ESPN-ზე გასაყიდად გამოიტანეს.</p>

      {onBlock.length === 0 ? (
        <div className="rounded-2xl bg-card p-5 text-sm leading-relaxed text-muted-foreground">
          ახლა ბლოკზე არავინაა. მოთამაშის გამოსატანად ESPN-ის აპში: შენი გუნდი → მოთამაშე → <span className="text-foreground">Add to Trade Block</span>.
        </div>
      ) : (
        <div className="tile-grid is-narrow">
          {onBlock.map(({ p, m }) => (
            <PlayerTile key={p.pid} pid={p.pid} name={p.name} pro={p.pro} owner={m.team} value={String(p.gp ? p.avg : p.per_game)} label={p.gp ? "თამაშზე" : "პროგნოზი"} note={<>{p.pos}{p.season_line && p.gp > 0 && `, ${p.season_line.PTS} PTS`}{p.injury && <b className="ml-1.5 text-loss">{injuryLabel(p.injury)}</b>}</>} />
          ))}
        </div>
      )}

      {teams.length > 0 && (
        <div className="mt-6 rounded-2xl bg-card p-5">
          <h3 className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-gold" /> ხელშეუხებლები</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">ამათ მენეჯერები არ ცვლიან.</p>
          <div className="mt-3">
            {teams.map((m) => (
              <div key={m.tid} className="lock-row">
                <Link to={`/team/${m.tid}`} className="flex min-w-0 items-center gap-2.5 text-sm font-semibold hover:underline"><TeamAvatar name={m.team} size={30} badge={false} /><span className="truncate">{clean(m.team)}</span></Link>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {untouchable.filter((x) => x.m.tid === m.tid).map(({ p }) => (
                    <Link key={p.pid} to={`/player/${p.pid}`} className="flex items-center gap-2 text-sm hover:underline"><Face pid={p.pid} pro={p.pro} size={30} />{p.name}</Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
