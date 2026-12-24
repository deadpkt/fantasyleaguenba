import type { LivePlayer, Outlook } from "@/types";

/** სტატუსები, რომლითაც მიმდინარე მატჩის პროგნოზში მოთამაშე არ უნდა ჩაითვალოს. */
const OUT = new Set(["OUT", "INJURY_RESERVE", "SUSPENSION"]);
const DAY_TO_DAY = new Set(["DAY_TO_DAY", "DAYTODAY", "DTD", "D2D"]);

const normalize = (injury?: string | null) => (injury ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");

export const isOut = (injury?: string | null) => OUT.has(normalize(injury));
export const isUnavailableNow = (injury?: string | null) => isOut(injury) || DAY_TO_DAY.has(normalize(injury));

/** მოკლე წარწერა: DAY_TO_DAY → DTD, INJURY_RESERVE → IR */
export const injuryLabel = (injury: string) => {
  const status = normalize(injury);
  return ({ DAY_TO_DAY: "DTD", DAYTODAY: "DTD", DTD: "DTD", D2D: "DTD", INJURY_RESERVE: "IR", QUESTIONABLE: "Q", SUSPENSION: "SUSP" })[status] ?? status.replace(/_/g, " ");
};

/* ───────── ვინ როდის ბრუნდება (api/_lib/injuries.py) ───────── */

const PARTS: Record<string, string> = {
  achilles: "აქილევსი", ankle: "კოჭი", back: "ზურგი", "lower back": "წელი", knee: "მუხლი", hamstring: "ბარძაყის უკანა კუნთი", quadriceps: "ბარძაყის კუნთი", quad: "ბარძაყის კუნთი",
  groin: "საზარდული", hip: "თეძო", calf: "წვივი", foot: "ტერფი", toe: "ფეხის თითი", hand: "ხელის მტევანი", wrist: "მაჯა", finger: "თითი", thumb: "ცერი", shoulder: "მხარი", elbow: "იდაყვი",
  arm: "ხელი", leg: "ფეხი", shin: "წვივი", thigh: "ბარძაყი", heel: "ქუსლი", rib: "ნეკნი", ribs: "ნეკნი", chest: "გულმკერდი", neck: "კისერი", head: "თავი", concussion: "ტვინის შერყევა", nose: "ცხვირი", eye: "თვალი", face: "სახე",
  abdomen: "მუცლის კუნთი", abdominal: "მუცლის კუნთი", oblique: "მუცლის ირიბი კუნთი", illness: "ავადმყოფობა", personal: "პირადი მიზეზი", rest: "დასვენება", suspension: "დისკვალიფიკაცია",
};
const MONTHS = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];

/** 2026-12-29 → 29 დეკ */
export const dayMonth = (iso?: string | null) => {
  const [, m, d] = (iso ?? "").slice(0, 10).split("-").map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : "";
};
const partLabel = (part?: string | null) => (part ? PARTS[part.toLowerCase()] ?? part : "");

/** ერთი სიტყვით: ითამაშებს თუ არა შემდეგ თამაშში */
export const verdict = (chance: number | null) =>
  chance == null ? "უცნობია" : chance >= 0.75 ? "სავარაუდოდ ითამაშებს" : chance >= 0.35 ? "საეჭვოა" : "არ ითამაშებს";

/** "კოჭი, ბრუნდება ~29 დეკ" */
export function outlookText(o: Outlook) {
  if (!o.status) return "ჯანმრთელია";
  if (o.season) return [partLabel(o.part), "სეზონი დაასრულა"].filter(Boolean).join(", ");
  return [partLabel(o.part), o.ret && `ბრუნდება ~${dayMonth(o.ret)}`].filter(Boolean).join(", ");
}

/** შანსი, რომ ამ დღეს ითამაშებს და ქულა გუნდს დაეწერება (0–1). null: თამაში არ აქვს */
export function chanceOn(p: LivePlayer, sp: number): number | null {
  const g = p.games?.[String(sp)];
  if (!g) return null;
  if (p.slot === "IR") return 0;
  return g[2] ?? (isUnavailableNow(p.injury) ? 0 : 1);
}
