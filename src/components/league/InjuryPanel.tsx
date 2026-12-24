import { Link } from "react-router-dom";
import type { Outlook } from "@/types";
import { injuryLabel, outlookText, verdict } from "@/lib/injury";
import { cn } from "@/lib/utils";
import { Face } from "@/components/league/PlayerTile";
import "./injury.css";

export type Hurt = { pid: number; name: string; pro?: string | null; slot?: string | null; injury?: string | null; outlook?: Outlook | null };

export const isHurt = (p: Hurt) => p.slot === "IR" || !!p.injury || !!p.outlook?.status;

/** ერთი მოთამაშე: რა სტირს, როდის ბრუნდება და ითამაშებს თუ არა შემდეგ თამაშში */
function HurtRow({ p, note }: { p: Hurt; note?: boolean }) {
  const o = p.outlook;
  const status = o?.status ?? p.injury;
  const ir = p.slot === "IR";
  const ready = ir && !status;
  const chance = o?.chance ?? null;
  return (
    <Link to={`/player/${p.pid}`} className="hurt">
      <Face pid={p.pid} pro={p.pro} size={42} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{p.name}</span>
          {ir && <b className="hurt-tag">IR</b>}
          {status && <b className="shrink-0 text-xs text-loss">{injuryLabel(status)}</b>}
        </span>
        <span className="block text-xs text-muted-foreground">{ready ? "ჯანმრთელია, მაგრამ IR-ში ქულა არ ითვლება" : (o && outlookText(o)) || "დაბრუნების თარიღი უცნობია"}</span>
        {note && o?.note && <span className="hurt-note" lang="en">{o.note}</span>}
      </span>
      {!ready && chance != null && (
        <span className="hurt-chance" title="შანსი, რომ შემდეგ თამაშში ითამაშებს">
          <b className={cn("score", chance < 0.35 ? "text-loss" : chance >= 0.75 ? "text-win" : "text-gold")}>{Math.round(chance * 100)}%</b>
          <span>{verdict(chance)}</span>
        </span>
      )}
    </Link>
  );
}

/** IR-ში მყოფები და ტრავმირებულები: ჯერ IR */
export default function InjuryPanel({ players, title = "IR და ტრავმები", note, className }: { players: Hurt[]; title?: string; note?: boolean; className?: string }) {
  const list = players.filter(isHurt).sort((a, b) => Number(b.slot === "IR") - Number(a.slot === "IR"));
  if (!list.length) return null;
  return (
    <div className={cn("min-w-0", className)}>
      <h4 className="hurt-title">{title} <span className="tabular">{list.length}</span></h4>
      {list.map((p) => <HurtRow key={p.pid} p={p} note={note} />)}
    </div>
  );
}
