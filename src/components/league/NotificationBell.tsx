import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, Bell, CalendarCheck, CheckCheck, HeartPulse, Settings2, ShieldCheck, UserMinus, UserPlus, X } from "lucide-react";
import type { LeagueData } from "@/types";
import { GROUPS, lineupAlerts, useNotifications, type Note, type NoteKind, type Prefs } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useMyTeam } from "@/lib/myTeam";
import { Button } from "@/components/ui/button";
import { PlayerPhoto, TeamAvatar } from "@/components/league/team";
import { Face } from "@/components/league/PlayerTile";
import "./notifications.css";

/** ხატულა და ფერი (CSS ცვლადი) თითო ტიპზე */
const KIND: Record<NoteKind, { icon: typeof Bell; color: string }> = {
  add: { icon: UserPlus, color: "--win" },
  waiver: { icon: UserPlus, color: "--win" },
  drop: { icon: UserMinus, color: "--muted-foreground" },
  trade: { icon: ArrowLeftRight, color: "--blue" },
  trade_review: { icon: ArrowLeftRight, color: "--gold" },
  injury: { icon: HeartPulse, color: "--red" },
  healthy: { icon: ShieldCheck, color: "--win" },
  week: { icon: CalendarCheck, color: "--gold" },
};

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "ახლა";
  if (s < 3600) return `${Math.round(s / 60)} წთ`;
  if (s < 86400) return `${Math.round(s / 3600)} სთ`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} დღე`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", timeZone: "Asia/Tbilisi" });
}

function bucket(iso: string) {
  const t = new Date(iso).getTime();
  if (!t) return "ადრე";
  const day = (d: number) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Tbilisi" });
  if (day(t) === day(Date.now())) return "დღეს";
  if (day(t) === day(Date.now() - 864e5)) return "გუშინ";
  if (Date.now() - t < 7 * 864e5) return "ამ კვირაში";
  return "ადრე";
}

/** ვის ეხება: მოთამაშის ფოტო ან გუნდების ლოგოები; კუთხეში ტიპის ხატულა */
function Avatar({ n }: { n: Note }) {
  const { icon: Icon, color } = KIND[n.kind];
  return (
    <span className="nt-avatar">
      {n.pid ? <PlayerPhoto pid={n.pid} className="h-full w-full rounded-full bg-muted" />
        : n.teams?.length === 2 ? <><TeamAvatar name={n.teams[0]} size={29} badge={false} /><span className="absolute bottom-0 right-0"><TeamAvatar name={n.teams[1]} size={29} badge={false} /></span></>
        : <span className="grid h-full w-full place-items-center rounded-full bg-secondary"><Icon className="h-5 w-5" style={{ color: `hsl(var(${color}))` }} /></span>}
      {n.pid && <i style={{ background: `hsl(var(${color}))` }}><Icon className="h-3 w-3" strokeWidth={2.5} /></i>}
    </span>
  );
}

function Item({ n, unread, onGo }: { n: Note; unread: boolean; onGo: (close: boolean) => void }) {
  const body = (
    <>
      <Avatar n={n} />
      <span className="min-w-0 flex-1">
        <span className="nt-item-title">{n.title}</span>
        {n.body && <span className="nt-item-body">{n.body}</span>}
        {n.quote && <span className="nt-item-quote" lang="en">{n.quote}</span>}
      </span>
      <span className="nt-item-side tabular">{new Date(n.at).getTime() > 0 ? ago(n.at) : ""}{unread && <i aria-label="წაუკითხავი" />}</span>
    </>
  );
  const cls = cn("nt-item", unread && "is-unread");
  return n.to ? <Link to={n.to} onClick={() => onGo(true)} className={cls}>{body}</Link> : <button type="button" onClick={() => onGo(false)} className={cls}>{body}</button>;
}

function Switch({ on, label, about, onChange }: { on: boolean; label: string; about: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} className="nt-switch">
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted-foreground">{about}</span></span>
      <i aria-hidden />
    </button>
  );
}

function Preferences({ prefs, hasTeam, onChange }: { prefs: Prefs; hasTeam: boolean; onChange: (p: Prefs) => void }) {
  return (
    <div className="px-5 pb-6">
      {hasTeam && <Switch on={prefs.mineOnly} label="მხოლოდ ჩემი გუნდი" about="სხვების ამბები არ გამოჩნდება" onChange={() => onChange({ ...prefs, mineOnly: !prefs.mineOnly })} />}
      {GROUPS.map((g) => {
        const on = !prefs.off.includes(g.id);
        return <Switch key={g.id} on={on} label={g.label} about={g.about} onChange={() => onChange({ ...prefs, off: on ? [...prefs.off, g.id] : prefs.off.filter((x) => x !== g.id) })} />;
      })}
    </div>
  );
}

export default function NotificationBell({ data }: { data?: LeagueData }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [settings, setSettings] = useState(false);
  const { notes, me, isMine, isUnread, unread, markRead, markAll, prefs, setPrefs } = useNotifications(data, useMyTeam());
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    // ტელეფონზე სრულ ეკრანზეა: უკანა გვერდი არ უნდა სქროლავდეს
    const lock = window.matchMedia("(max-width: 639px)").matches;
    const prev = document.body.style.overflow;
    if (lock) document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      if (lock) document.body.style.overflow = prev;
    };
  }, [open]);

  if (!data) return null;
  const alerts = lineupAlerts(me);
  const badge = unread + alerts.filter((a) => a.urgent).length;
  const tabs: [string, string, Note[]][] = [
    ["all", "ყველა", notes],
    ["new", "ახალი", notes.filter(isUnread)],
    ...(me && !prefs.mineOnly ? [["mine", "ჩემი გუნდი", notes.filter(isMine)] as [string, string, Note[]]] : []),
    ...GROUPS.map((g) => [g.id, g.label, notes.filter((n) => g.kinds.includes(n.kind))] as [string, string, Note[]]),
  ];
  const visible = tabs.filter(([id, , l]) => id === "all" || l.length > 0);
  const [active, , shown] = visible.find(([id]) => id === filter) ?? visible[0];
  const groups: [string, Note[]][] = [];
  for (const n of shown) {
    const b = bucket(n.at);
    const g = groups.find(([k]) => k === b);
    if (g) g[1].push(n);
    else groups.push([b, [n]]);
  }

  return (
    <div ref={box} className="relative">
      <Button variant="outline" size="icon" className="relative h-9 w-9 rounded-xl bg-transparent" aria-label={`შეტყობინებები${badge ? `, ${badge} ახალი` : ""}`} aria-expanded={open} onClick={() => { setSettings(false); setOpen(!open); }}>
        <Bell className="h-4 w-4" />
        {badge > 0 && <span className="nt-badge tabular">{badge > 9 ? "9+" : badge}</span>}
      </Button>
      {open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label="შეტყობინებები" className="nt animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-top-2">
            <div className="nt-top">
              {settings && <button type="button" onClick={() => setSettings(false)} aria-label="უკან" className="nt-icon -ml-2"><ArrowLeft className="h-5 w-5" /></button>}
              <h2>{settings ? "რა გამოჩნდეს" : "შეტყობინებები"}</h2>
              <span className="ml-auto flex items-center gap-1">
                {!settings && unread > 0 && <button type="button" onClick={markAll} className="nt-read"><CheckCheck className="h-4 w-4" /> წავიკითხე</button>}
                {!settings && <button type="button" onClick={() => setSettings(true)} aria-label="პარამეტრები" className="nt-icon"><Settings2 className="h-[18px] w-[18px]" /></button>}
                <button type="button" onClick={() => setOpen(false)} aria-label="დახურვა" className="nt-icon"><X className="h-5 w-5" /></button>
              </span>
            </div>
            {settings ? <Preferences prefs={prefs} hasTeam={!!me} onChange={setPrefs} /> : (
              <>
                <div className="nt-tabs" role="group" aria-label="ფილტრი">
                  {visible.map(([id, label, l]) => (
                    <button key={id} type="button" aria-pressed={active === id} onClick={() => setFilter(id)}>{label}{id !== "all" && <span className="tabular">{l.length}</span>}</button>
                  ))}
                </div>
                <div className="nt-list">
                  {alerts.length > 0 && (active === "all" || active === "mine") && (
                    <section className="nt-alerts">
                      <h3>შენი შემადგენლობა ყურადღებას ითხოვს</h3>
                      {alerts.map((a) => (
                        <Link key={a.pid} to={`/player/${a.pid}`} onClick={() => setOpen(false)}>
                          <Face pid={a.pid} pro={a.pro} size={42} />
                          <span className="min-w-0 flex-1"><b className={a.urgent ? "text-loss" : "text-gold"}>{a.title}</b><span>{a.body}</span></span>
                        </Link>
                      ))}
                    </section>
                  )}
                  {shown.length === 0 ? <p className="px-5 py-16 text-center text-sm text-muted-foreground">ჯერ არაფერია.</p> : groups.map(([label, list]) => (
                    <section key={label}>
                      <h3 className="nt-day">{label}</h3>
                      {list.map((n) => <Item key={n.id} n={n} unread={isUnread(n)} onGo={(close) => { markRead(n.id); if (close) setOpen(false); }} />)}
                    </section>
                  ))}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
