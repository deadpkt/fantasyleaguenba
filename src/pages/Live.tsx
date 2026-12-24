import { useEffect, useRef, useState } from "react";
import { Radio, RefreshCw } from "lucide-react";
import type { LiveData, LiveTeam } from "@/types";
import { useApi } from "@/lib/useApi";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/layout/PageHeader";
import Updated from "@/components/league/Updated";
import { normalizeLive } from "@/lib/normalize";
import { useMyTeam } from "@/lib/myTeam";
import { WeekPlanner } from "@/components/league/WeekSchedule";
import { LiveNow } from "@/components/league/LiveStrip";
import PastDays from "@/components/league/PastDays";
import { useSearchParams } from "react-router-dom";
import LiveMatchup from "@/components/league/LiveMatchup";

export default function Live() {
  const { state, reload } = useApi<LiveData>("/api/live", 30_000);
  const data = state.status === "ready" ? normalizeLive(state.data) : null;
  const myTid = useMyTeam();
  // არჩეული დღე ბმულშია (?day=65), რომ გაზიარება შეიძლებოდეს
  const [params, setParams] = useSearchParams();
  const day = Number(params.get("day")) || null;
  const isMine = (m: { home: LiveTeam; away: LiveTeam }) => myTid != null && (m.home.tid === myTid || m.away.tid === myTid);
  const matchups = data ? [...data.matchups].sort((x, y) => Number(isMine(y)) - Number(isMine(x))) : [];
  const anyLive = !!data?.matchups.some((m) => [...m.home.starters, ...m.away.starters].some((p) => p.status === "live"));

  // ერთი მატჩაფის გახსნისას დანარჩენები იმალება; ზემოთ ასქროლვისას ყველა ბრუნდება
  const [focus, setFocus] = useState<number | null>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const openedAt = useRef(0);
  useEffect(() => {
    if (focus == null) return;
    openedAt.current = Date.now();
    requestAnimationFrame(() => {
      const el = cards.current[focus];
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
    });
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const up = y < lastY;
      lastY = y;
      if (Date.now() - openedAt.current < 1000 || !up) return; // ჯერ ავტომატური სქროლი მიდის
      const el = cards.current[focus];
      if (el && el.getBoundingClientRect().top > 160) setFocus(null);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [focus]);

  return (
    <>
      <PageHeader title="Live მატჩაფები" description={data ? `კვირა ${data.period}. ანგარიში თავისით ახლდება ყოველ 30 წამში.` : "ამ კვირის მატჩაფები ლაივ ანგარიშით"}>
        <div className="flex items-center gap-3">
          {data && <Updated at={data.updated} />}
          {anyLive && (
            <Badge variant="destructive" className="gap-1.5">
              <Radio className="h-3 w-3 animate-pulse motion-reduce:animate-none" /> LIVE
            </Badge>
          )}
          <Button variant="outline" size="icon" onClick={reload} className="h-8 w-8 rounded-full bg-transparent" aria-label="განახლება">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </PageHeader>

      {state.status === "loading" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      )}
      {state.status === "error" && <p className="text-sm text-loss">ვერ ჩაიტვირთა: {state.message}</p>}
      {data && data.today > 1 && (
        <div className="studio-tabs mb-5 flex gap-1" role="tablist" aria-label="დრო">
          {([["ახლა", null], ["წინა დღეები", data.today - 1]] as const).map(([label, d]) => {
            const on = (d === null) === (day === null);
            return <button key={label} type="button" role="tab" aria-selected={on} onClick={() => { if (on) return; setFocus(null); setParams(d ? { day: String(d) } : {}, { replace: true }); }} className={cn("text-sm", !on && "text-muted-foreground hover:text-foreground")}>{label}</button>;
          })}
        </div>
      )}
      {data && day !== null && <PastDays sp={Math.min(Math.max(1, day), data.today - 1)} today={data.today} onChange={(d) => setParams({ day: String(d) }, { replace: true })} />}
      {data && day === null && (
        <>
          {!data.drafted && (
            <p className="mb-4 rounded-lg border border-dashed border-white/15 p-3 text-sm text-muted-foreground">
              დრაფტი ჯერ არ ჩატარებულა. ქვემოთ პირველი კვირის მატჩაფებია. სეზონის დაწყების შემდეგ აქ ლაივ ანგარიში იქნება.
            </p>
          )}
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {matchups.map((m, i) => (
              <LiveMatchup
                // დამალულები დაბრუნებისას თავიდან "შემოდიან" (pass-in ანიმაცია)
                key={focus === i ? i : `${i}-${focus === null}`}
                ref={(el) => (cards.current[i] = el)}
                away={m.away}
                home={m.home}
                days={data.days ?? []}
                open={focus === i}
                onToggle={() => setFocus(focus === i ? null : i)}
                mine={isMine(m)}
                className={cn(focus !== null && focus !== i && "hidden", focus === null && "pass-in")}
              />
            ))}
          </div>
          <div className="mt-8 space-y-5">
            <LiveNow data={data} />
            <WeekPlanner data={data} />
          </div>
        </>
      )}
    </>
  );
}
