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
