import { useEffect, useMemo, useState } from "react";
import type { LeagueData, Manager } from "@/types";
import { clean } from "@/lib/format";
import { injuryLabel, outlookText, verdict } from "@/lib/injury";

/** შეტყობინებების ლენტი. წყაროები:
 *  - ESPN-ის აქტივობა (აყვანა, გაშვება, ტრეიდი) — ზუსტი დროით, სერვერიდან;
 *  - ტრავმები: ESPN-ის ბოლო ცნობა თავისი დროით (roster-ის outlook);
 *  - დაბრუნება და კვირის შედეგები: დროს არავინ გვაძლევს, ამიტომ ბრაუზერი იმახსოვრებს,
 *    რა იყო ბოლოს, და ცვლილებას იმ წამს აფიქსირებს, როცა შეამჩნია. */
export type NoteKind = "add" | "waiver" | "drop" | "trade" | "trade_review" | "injury" | "healthy" | "week";

export interface Note {
  id: string;
  kind: NoteKind;
  at: string;
  title: string;
  body?: string;
  /** ESPN-ის ცნობა, სიტყვასიტყვით (ინგლისურად) */
  quote?: string;
  to?: string;
  /** ვის ეხება: მოთამაშის ფოტო ან გუნდების ლოგოები */
  pid?: number;
  teams?: string[];
}

const READ_KEY = "wcf-notes-read-v3";
/** ძველი ვერსიების გასაღებები სხვა ფორმატით ("wcf-notes-seen"-ში თარიღი იწერებოდა): აღარ გამოიყენო, მხოლოდ იშლება */
const OLD_READ_KEYS = ["wcf-notes-read", "wcf-notes-seen"];
const PREFS_KEY = "wcf-notes-prefs";
const SNAP_KEY = "wcf-notes-snapshot";
const LOCAL_KEY = "wcf-notes-local";

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode */
  }
};

/** რა არის წაკითხული: 0 = სიაშია, რიცხვი = როდის შევამჩნიეთ, რომ სიიდან გაქრა.
 *  ESPN ხანდახან ნაწილს არ აბრუნებს, ამიტომ გამქრალს მაშინვე არ ვივიწყებთ: თორემ დაბრუნებისას ისევ ახალი იქნებოდა. */
type Seen = Record<string, number>;
const FORGET_MS = 2 * 864e5;

/** ბრაუზერში შენახული შეიძლება ძველი ვერსიის დაწერილი იყოს: ფორმა ყოველთვის მოწმდება, თორემ საიტი აღარ იხსნება */
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const readSeen = (): Seen | null => {
  const v = read<unknown>(READ_KEY, null);
  return isObject(v) ? (v as Seen) : null;
};
const readLocal = (): Note[] => {
  const v = read<unknown>(LOCAL_KEY, []);
  return Array.isArray(v) ? v.filter((n) => isObject(n) && typeof n.id === "string" && typeof n.at === "string") : [];
};
const readSnap = (): Snapshot | null => {
  const v = read<unknown>(SNAP_KEY, null);
  return isObject(v) && isObject(v.injuries) && Array.isArray(v.weeks) ? (v as Snapshot) : null;
};
const readPrefs = (): Prefs => {
  const v = read<unknown>(PREFS_KEY, null);
  return isObject(v) ? { off: Array.isArray(v.off) ? v.off : [], mineOnly: v.mineOnly === true } : { off: [], mineOnly: false };
};

const names = (list: { name: string }[]) => list.map((p) => p.name).join(", ");

type Snapshot = { injuries: Record<string, string>; weeks: number[] };

/** ტრავმები და კვირის შედეგები: წინა მდგომარეობასთან შედარება */
function detectChanges(data: LeagueData): Note[] {
  const now = new Date().toISOString();
  const saved = readSnap();
  const first = saved == null;
  const snap = saved ?? { injuries: {}, weeks: [] };
  // ტრავმებს ახლა სერვერი გვაძლევს ზუსტი დროით
  const local = readLocal().filter((n) => n.kind !== "injury");
  const fresh: Note[] = [];

  const injuries: Record<string, string> = {};
  const owner: Record<string, { name: string; team: string }> = {};
  for (const m of data.managers)
    for (const p of m.roster) {
      owner[p.pid] = { name: p.name, team: clean(m.team) };
      if (p.injury) injuries[p.pid] = p.injury;
    }
  if (!first) {
    for (const [pid, s] of Object.entries(snap.injuries))
      if (!injuries[pid] && owner[pid])
        fresh.push({
          id: `ok-${pid}-${now.slice(0, 10)}`,
          kind: "healthy",
          at: now,
          title: `${owner[pid].name} დაბრუნდა`,
          body: `${owner[pid].team}. ადრე: ${injuryLabel(s)}`,
          to: `/player/${pid}`,
          pid: Number(pid),
        });
  }

  // დასრულებული კვირები
  const done = [...new Set(data.current.schedule.filter((g) => g.done).map((g) => g.p))];
  for (const w of done)
    if (!snap.weeks.includes(w)) {
      const games = data.current.schedule.filter((g) => g.p === w && g.done);
      fresh.push({
        id: `week-${data.current.label}-${w}`,
        kind: "week",
        // პირველ გახსნაზე ძველი კვირები "წაკითხულად" ჩაითვლება
        at: first ? new Date(0).toISOString() : now,
        title: `კვირა ${w} დასრულდა`,
        body: games.map((g) => (g.hs >= g.as ? `${clean(g.h)} ${g.hs}:${g.as} ${clean(g.a)}` : `${clean(g.a)} ${g.as}:${g.hs} ${clean(g.h)}`)).join(" · "),
        to: "/standings",
      });
    }

  write(SNAP_KEY, { injuries, weeks: done });
  if (!fresh.length) return local;
  const ids = new Set(local.map((n) => n.id));
  const merged = [...fresh.filter((n) => !ids.has(n.id)), ...local].slice(0, 40);
  write(LOCAL_KEY, merged);
  return merged;
}

/** რა ჯგუფები არსებობს: ფილტრიც ესაა და ჩართვა/გამორთვაც */
export const GROUPS: { id: string; label: string; about: string; kinds: NoteKind[] }[] = [
  { id: "injury", label: "ტრავმები", about: "ვინ დაშავდა და ვინ დაბრუნდა", kinds: ["injury", "healthy"] },
  { id: "trade", label: "ტრეიდები", about: "შემდგარი და განხილვაში მყოფი", kinds: ["trade", "trade_review"] },
  { id: "roster", label: "აყვანა და გაშვება", about: "ვინ ვინ აიყვანა ან გაუშვა", kinds: ["add", "waiver", "drop"] },
  { id: "week", label: "კვირის შედეგები", about: "როცა კვირა დასრულდება", kinds: ["week"] },
];

export type Prefs = { off: string[]; mineOnly: boolean };

/** რას მოითხოვს ჩემი გუნდი ახლავე: ვინ უნდა შეიცვალოს შემადგენლობაში */
export type Alert = { id: string; pid: number; pro: string | null; title: string; body: string; urgent: boolean };
export function lineupAlerts(me?: Manager): Alert[] {
  if (!me) return [];
  const out: Alert[] = [];
  for (const p of me.roster) {
    const o = p.outlook;
    if (!o) continue;
    const base = { id: `alert-${p.pid}-${p.slot === "IR" ? "ir" : "out"}`, pid: p.pid, pro: p.pro };
    if (p.slot === "IR") {
      if (!o.status) out.push({ ...base, urgent: true, title: `${p.name} ჯანმრთელია`, body: "IR-ში ზის და ქულა არ ითვლება. გადმოიყვანე შემადგენლობაში." });
      continue;
    }
    if (!p.slot || p.slot === "BE" || o.chance == null || o.chance >= 0.75) continue;
    const pct = `${Math.round(o.chance * 100)}%`;
    out.push({ ...base, urgent: o.chance < 0.35, title: `${p.name}: ${verdict(o.chance)}`, body: `სასტარტოში გყავს (${p.slot}). ${outlookText(o)}. შანსი ${pct}.` });
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

export function useNotifications(data?: LeagueData, myTid?: number | null) {
  const [seen, setSeen] = useState<Seen | null>(() => readSeen());
  const [prefs, setPrefsState] = useState<Prefs>(readPrefs);
  const [local, setLocal] = useState<Note[]>(() => readLocal().filter((n) => n.kind !== "injury"));

  useEffect(() => {
    if (data) setLocal(detectChanges(data));
  }, [data]);

  const all = useMemo(() => {
    const out: Note[] = [...local];
    for (const a of data?.activity ?? []) {
      if (a.kind === "trade" || a.kind === "trade_review") {
        const [x, y] = a.sides ?? [];
        if (!x || !y) continue;
        out.push({
          id: a.id,
          kind: a.kind,
          at: a.date,
          title: a.kind === "trade" ? `ტრეიდი: ${clean(x.team)} ↔ ${clean(y.team)}` : `ტრეიდი განხილვაშია: ${clean(x.team)} ↔ ${clean(y.team)}`,
          body: `${clean(x.team)} გასცა ${names(x.gives)}, ${clean(y.team)} გასცა ${names(y.gives)}`,
          to: "/trades",
          teams: [x.team, y.team],
        });
      } else {
        const team = clean(a.team ?? "");
        const added = a.added ?? [];
        const dropped = a.dropped ?? [];
        out.push({
          id: a.id,
          kind: a.kind,
          at: a.date,
          title: added.length ? `${team} აიყვანა ${names(added)}` : `${team} გაუშვა ${names(dropped)}`,
          body: added.length && dropped.length ? `გაუშვა ${names(dropped)}` : a.kind === "waiver" ? "waiver-იდან" : undefined,
          to: added[0] ? `/player/${added[0].pid}` : a.tid != null ? `/team/${a.tid}` : undefined,
          pid: (added[0] ?? dropped[0])?.pid,
          teams: a.team ? [a.team] : undefined,
        });
      }
    }
    for (const m of data?.managers ?? [])
      for (const p of m.roster) {
        const o = p.outlook;
        if (!o?.status || !o.date) continue;
        const at = new Date(o.date).toISOString();
        out.push({
          // დრო id-ში არ უნდა იყოს: ESPN იმავე ტრავმის ცნობას ყოველდღე თავიდან წერს
          id: `inj-${p.pid}-${o.status}${o.season ? "-season" : ""}`,
          kind: "injury",
          at,
          title: `${p.name}: ${injuryLabel(o.status)}`,
          body: [outlookText(o), o.chance != null && !o.season ? `შემდეგი თამაში: ${verdict(o.chance)}` : ""].filter(Boolean).join(". "),
          quote: o.note ?? undefined,
          to: `/player/${p.pid}`,
          pid: p.pid,
          teams: [m.team],
        });
      }
    const unique = new Map(out.map((n) => [n.id, n]));
    return [...unique.values()].sort((a, b) => b.at.localeCompare(a.at));
  }, [local, data?.activity, data?.managers]);

  const me = data?.managers.find((x) => x.tid === myTid);
  const isMine = useMemo(() => {
    const pids = new Set(me?.roster.map((p) => p.pid));
    return (n: Note) => !!me && ((n.teams ?? []).some((t) => clean(t) === clean(me.team)) || (n.pid != null && pids.has(n.pid)));
  }, [me]);
  const alerts = useMemo(() => lineupAlerts(me), [me]);
  const notes = all.slice(0, 80).filter((n) => !GROUPS.some((g) => prefs.off.includes(g.id) && g.kinds.includes(n.kind)) && (!prefs.mineOnly || !me || isMine(n)));

  // ყოველთვის ბრაუზერში შენახულიდან ვიწყებთ, რომ სხვა ჩანართში წაკითხული არ დაიკარგოს
  const mark = (ids: string[]) => {
    const next: Seen = { ...readSeen(), ...Object.fromEntries(ids.map((id) => [id, 0])) };
    write(READ_KEY, next);
    setSeen(next);
  };
  useEffect(() => {
    if (!data || !all.length) return;
    const saved = readSeen();
    const next: Seen = {};
    if (!saved) {
      // პირველად შემოსულს ძველი ამბები ახლად არ ეჩვენება
      for (const n of all) next[n.id] = 0;
      try {
        OLD_READ_KEYS.forEach((k) => localStorage.removeItem(k));
      } catch {
        /* private mode */
      }
    } else {
      const present = new Set([...all, ...alerts].map((n) => n.id));
      const now = Date.now();
      for (const [id, gone] of Object.entries(saved))
        if (present.has(id)) next[id] = 0;
        else if (!gone || now - gone < FORGET_MS) next[id] = gone || now;
    }
    write(READ_KEY, next);
    setSeen(next);
  }, [data, all, alerts]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === READ_KEY && setSeen(readSeen());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // at = 0: კვირები, რომლებიც პირველ გახსნამდე დასრულდა
  const isUnread = (n: Note) => !!seen && !(n.id in seen) && new Date(n.at).getTime() > 0;
  const unreadAlerts = alerts.filter((a) => a.urgent && !(a.id in (seen ?? {}))).length;
  return {
    notes,
    me,
    isMine,
    isUnread,
    alerts,
    unread: notes.filter(isUnread).length + unreadAlerts,
    markRead: (id: string) => mark([id]),
    markAll: () => mark([...all, ...alerts].map((n) => n.id)),
    prefs,
    setPrefs: (p: Prefs) => {
      write(PREFS_KEY, p);
      setPrefsState(p);
    },
  };
}
