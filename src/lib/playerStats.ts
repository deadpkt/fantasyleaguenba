import type { LeagueData, PlayerCard } from "@/types";
import { clean, fmt } from "@/lib/format";
import { ownedPlayers } from "@/components/league/ThisSeason";

export type Game = PlayerCard["games"][number];

const WEEKDAY = ["კვ", "ორშ", "სამ", "ოთხ", "ხუთ", "პარ", "შაბ"];
const MONTH = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const MONTH_FULL = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
/** თამაშის დღე ამერიკული დროით (თბილისში ღამის თამაში შემდეგ დღეზე გადადის) */
const usDate = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - 5 * 3600_000) : null);
export const usDay = (iso: string | null, weekday = true) => {
  const d = usDate(iso);
  return d ? `${weekday ? `${WEEKDAY[d.getUTCDay()]}, ` : ""}${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}` : "";
};
export const tbilisi = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" }) : "");

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sum = (gs: Game[], k: string) => gs.reduce((n, g) => n + (g.line[k as keyof Game["line"]] ?? 0), 0);
const doubles = (g: Game) => [g.line.PTS, g.line.REB, g.line.AST, g.line.STL, g.line.BLK].filter((v) => v >= 10).length;
const fps = (gs: Game[]) => gs.map((g) => g.fpts);

export type Split = { label: string; gp: number; fpts: number; line: Record<string, number> };
export function split(label: string, gs: Game[]): Split {
  const n = gs.length || 1;
  const line: Record<string, number> = {};
  for (const k of ["PTS", "REB", "AST", "STL", "BLK", "3PM", "TO", "MIN"]) line[k] = sum(gs, k) / n;
  line["FG%"] = sum(gs, "FGA") ? sum(gs, "FGM") / sum(gs, "FGA") : 0;
  line["FT%"] = sum(gs, "FTA") ? sum(gs, "FTM") / sum(gs, "FTA") : 0;
  return { label, gp: gs.length, fpts: mean(fps(gs)), line };
}

/** მეორე თამაში ზედიზედ ორ დღეში */
export const backToBacks = (gs: Game[]) => gs.filter((g) => gs.some((o) => o.sp === g.sp - 1));

/** ჭრილები: ფორმა, სახლში/გასვლაზე, შედეგი, დატვირთვა, თვეები */
export function splits(gs: Game[]): Split[] {
  const months = [...new Set(gs.map((g) => usDate(g.date)?.getUTCMonth()).filter((m): m is number => m != null))];
  return [
    split("მთელი სეზონი", gs),
    ...[5, 10, 15].filter((n) => gs.length > n).map((n) => split(`ბოლო ${n}`, gs.slice(0, n))),
    split("სახლში", gs.filter((g) => g.home === true)),
    split("გასვლაზე", gs.filter((g) => g.home === false)),
    split("მოგებულ თამაშებში", gs.filter((g) => g.won === true)),
    split("წაგებულ თამაშებში", gs.filter((g) => g.won === false)),
    split("ზედიზედ მეორე დღეს", backToBacks(gs)),
    ...months.map((m) => split(MONTH_FULL[m], gs.filter((g) => usDate(g.date)?.getUTCMonth() === m))),
  ].filter((s) => s.gp > 0);
}

export function opponents(gs: Game[]) {
  return [...new Set(gs.map((g) => g.opp).filter((o): o is string => !!o))]
    .map((opp) => {
      const list = gs.filter((g) => g.opp === opp);
      return { opp, ...split(opp, list), best: Math.max(...fps(list)) };
    })
    .sort((a, b) => b.fpts - a.fpts);
}

/** სეზონის რეკორდი თითო კატეგორიაში */
export function highs(gs: Game[]) {
  if (!gs.length) return [];
  const by = (label: string, get: (g: Game) => number) => {
    const g = gs.reduce((b, x) => (get(x) > get(b) ? x : b));
    return { label, value: get(g), game: g };
  };
  return [
    by("ფანტაზი", (g) => g.fpts),
    ...(["PTS", "REB", "AST", "STL", "BLK", "3PM", "MIN"] as const).map((k) => by(k, (g) => g.line[k])),
  ];
}

export function shape(gs: Game[]) {
  const xs = fps(gs);
  const avg = mean(xs);
  const sorted = [...xs].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.round((sorted.length - 1) * q)] ?? 0;
  const run = (ok: (g: Game) => boolean) => {
    const i = gs.findIndex((g) => !ok(g));
    return i < 0 ? gs.length : i;
  };
  return {
    avg,
    sd: Math.sqrt(mean(xs.map((x) => (x - avg) ** 2))),
    floor: at(0.2),
    ceiling: at(0.8),
    above: gs.filter((g) => g.fpts >= avg).length,
    dd: gs.filter((g) => doubles(g) >= 2).length,
    td: gs.filter((g) => doubles(g) >= 3).length,
    ddRun: run((g) => doubles(g) >= 2),
    aboveRun: run((g) => g.fpts >= avg),
  };
}

/** საიდან მოდის ფანტაზი ქულა: საშუალოდ თამაშზე, ლიგის ქულების წესით */
export function sources(p: PlayerCard, data: LeagueData) {
  const w = Object.fromEntries((data.settings?.scoring ?? []).map((s) => [s.abbr, s.points]));
  const gs = p.games;
  if (!gs.length || !Object.keys(w).length) return [];
  const per = (k: string, stat = k) => (w[k] ?? 0) * (sum(gs, stat) / gs.length);
  // შეტევითი მოხსნა და სამიანის მცდელობა ჟურნალში არ არის — სეზონის ჯამიდან
  const t = p.career?.totals;
  const cell = (r: { stats: string[] }, k: string) => Number((r.stats[t!.labels.indexOf(k)] ?? "0").split("-").pop()) || 0;
  const rows = t?.rows.filter((r) => r.season === p.season.label) ?? [];
  const target = sum(gs, "PTS");
  const options = [...rows.map((r) => [r]), rows].filter((o) => o.length);
  const best = options.sort((a, b) => Math.abs(a.reduce((n, r) => n + cell(r, "PTS"), 0) - target) - Math.abs(b.reduce((n, r) => n + cell(r, "PTS"), 0) - target))[0] ?? [];
  const extra = (k: string, abbr: string) => ((w[abbr] ?? 0) * best.reduce((n, r) => n + cell(r, k), 0)) / gs.length;
  const s = shape(gs);
  return [
    { label: "სროლა", value: per("PTS") + per("FGM") + per("FTM") + per("3PM") + extra("3PT", "3PA") },
    { label: "მოხსნა", value: per("REB") + extra("OR", "OREB") },
    { label: "პასი", value: per("AST") },
    { label: "ჩაჭრა", value: per("STL") },
    { label: "ბლოკი", value: per("BLK") },
    { label: "დაბლ/ტრიპლ-დაბლი", value: ((w.DD ?? 0) * s.dd + (w.TD ?? 0) * s.td) / gs.length },
    { label: "დაკარგვა", value: per("TO") },
  ].filter((x) => Math.abs(x.value) >= 0.05);
}

/** ადგილი ლიგის გუნდებში მყოფ მოთამაშეებს შორის */
export function leagueRank(p: PlayerCard, data: LeagueData) {
  const all = ownedPlayers(data).filter((x) => (x.gp ?? 0) > 0 && x.pid !== p.pid);
  if (!p.season.gp) return null;
  const regular = all.filter((x) => (x.gp ?? 0) >= 5);
  return {
    total: 1 + all.filter((x) => (x.total ?? 0) > p.season.total).length,
    avg: 1 + regular.filter((x) => x.avg > p.season.avg).length,
    of: all.length + 1,
  };
}

const diff = (d: number) => `${Math.abs(d).toFixed(1)}-ით ${d >= 0 ? "მეტი" : "ნაკლები"}`;
export const lineText = (g: Game) =>
  [`${g.line.PTS} PTS`, `${g.line.REB} REB`, `${g.line.AST} AST`, g.line.STL ? `${g.line.STL} STL` : "", g.line.BLK ? `${g.line.BLK} BLK` : ""].filter(Boolean).join(", ");

/** პოდკასტის თემები: მზა ფაქტები, მხოლოდ რეალური მონაცემებიდან */
export function talkingPoints(p: PlayerCard, data: LeagueData): { topic: string; text: string }[] {
  const gs = p.games;
  const out: { topic: string; text: string }[] = [];
  const add = (topic: string, text: string) => out.push({ topic, text });
  const s = shape(gs);
  const avg = p.season.avg;
  const rank = leagueRank(p, data);
  if (rank) add("ადგილი ლიგაში", `${fmt(p.season.total)} ფანტაზი ქულა, ჯამით #${rank.total}. თამაშზე ${avg}, საშუალოთი #${rank.avg}${p.season.gp < 5 ? " (ჯერ ცოტა თამაშია)" : ""}. ითვლება ლიგის გუნდებში მყოფი მოთამაშეები.`);
  if (gs.length > 7) {
    const r = mean(fps(gs.slice(0, 5)));
    const min = mean(gs.slice(0, 5).map((g) => g.line.MIN)) - mean(gs.map((g) => g.line.MIN));
    add("ფორმა", `ბოლო 5 თამაშში საშუალოდ ${r.toFixed(1)}: სეზონის საშუალოზე ${diff(r - avg)}.${Math.abs(min) >= 2 ? ` წუთებიც ${diff(min)} აქვს.` : ""}`);
  }
  if (s.aboveRun >= 3) add("სერია", `ზედიზედ ${s.aboveRun} თამაშია თავის საშუალოზე მეტს აგროვებს.`);
  if (p.last_season?.gp && p.season.gp >= 5) add("შარშანთან შედარებით", `შარშან თამაშზე ${p.last_season.avg} ფანტაზი ქულა ჰქონდა, წელს ${avg}: ${diff(avg - p.last_season.avg)}.`);
  if (p.projection?.avg && p.season.gp >= 5) add("პროგნოზთან შედარებით", `ESPN თამაშზე ${p.projection.avg} ფანტაზი ქულას ელოდა, რეალურად ${diff(avg - p.projection.avg)} აქვს.`);
  if (gs.length > 1) {
    const best = gs.reduce((b, g) => (g.fpts > b.fpts ? g : b));
    const worst = gs.reduce((b, g) => (g.fpts < b.fpts ? g : b));
    add("საუკეთესო თამაში", `${best.fpts} ფანტაზი ქულა, ${usDay(best.date, false)}, მეტოქე ${best.opp}: ${lineText(best)}.`);
    add("ყველაზე სუსტი თამაში", `${worst.fpts} ფანტაზი ქულა, ${usDay(worst.date, false)}, მეტოქე ${worst.opp}: ${lineText(worst)}.`);
  }
  if (s.dd) add("დაბლ-დაბლი", `${gs.length} თამაშში ${s.dd} დაბლ-დაბლი${s.td ? `, აქედან ${s.td} ტრიპლ-დაბლი` : ""}.${s.ddRun >= 3 ? ` ახლა ${s.ddRun}-თამაშიანი სერია აქვს.` : ""}`);
  if (gs.length >= 10) add("სტაბილურობა", `თამაშების უმეტესობა ${s.floor} და ${s.ceiling} ქულას შორისაა. საშუალოს ${gs.length} თამაშიდან ${s.above}-ში მიაღწია.`);
  const home = gs.filter((g) => g.home === true);
  const away = gs.filter((g) => g.home === false);
  if (home.length >= 4 && away.length >= 4) add("სახლში და გასვლაზე", `სახლში ${mean(fps(home)).toFixed(1)} (${home.length} თამაში), გასვლაზე ${mean(fps(away)).toFixed(1)} (${away.length} თამაში).`);
  const b2b = backToBacks(gs);
  if (b2b.length >= 3) add("ზედიზედ მეორე დღეს", `${b2b.length} ასეთ თამაშში საშუალოდ ${mean(fps(b2b)).toFixed(1)}: ჩვეულებრივზე ${diff(mean(fps(b2b)) - avg)}.`);
  const opp = opponents(gs).filter((o) => o.gp >= 2);
  if (opp.length >= 2) add("საყვარელი მეტოქე", `${opp[0].opp}: ${opp[0].gp} თამაშში საშუალოდ ${opp[0].fpts.toFixed(1)}. ყველაზე მეტად ${opp[opp.length - 1].opp} უჭირს: ${opp[opp.length - 1].fpts.toFixed(1)}.`);
  const draft = p.drafts.find((d) => d.season === p.season.label);
  if (draft && rank) add("დრაფტის ფასი", `${clean(draft.team)}: რაუნდი ${draft.round}, საერთო პიკი ${draft.n}. ახლა ქულებით #${rank.total}.`);
  const owner = data.managers.find((m) => m.tid === p.owner?.tid);
  const teamTotal = owner?.roster.reduce((n, x) => n + (x.total ?? 0), 0) ?? 0;
  if (owner && teamTotal && p.season.total) add("წილი გუნდში", `${clean(owner.team)}: ახლანდელი როსტერის სეზონის ქულების ${((p.season.total / teamTotal) * 100).toFixed(0)}% მისია.`);
  const top = p.ranks.filter((r) => r.rank <= 25);
  if (top.length) add("ადგილი NBA-ში", top.map((r) => `${r.key} ${r.value} (#${r.rank})`).join(", ") + ".");
  return out;
}
