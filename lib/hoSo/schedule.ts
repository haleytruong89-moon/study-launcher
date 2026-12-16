import { FIGURES, type Figure, type Shelf } from "./figures";

/**
 * When each fact of Hồ sơ nhân vật opens (16/12/2026). One new fact a day from HO_SO_START;
 * a figure's 3 facts open on 3 days in a row, and figures from the 3 shelves take turns so
 * every few days is a new kind of person. A day the child does not look is not lost: every
 * fact up to today stays open. Display only: nothing is stored, nothing changes the day.
 */
export const HO_SO_START = "2026-12-17";

/** The baker and thinker shelves open with their best-known names (parents' draft, 15/12). */
const FIRST: Partial<Record<Shelf, readonly string[]>> = {
  baker: ["holmes", "conan_doyle"],
  thinker: ["epictetus", "marcus_aurelius"],
};

function shelfOrder(shelf: Shelf): Figure[] {
  const all = FIGURES.filter((f) => f.shelf === shelf);
  const first = (FIRST[shelf] ?? []).map((k) => all.find((f) => f.key === k)).filter((f): f is Figure => !!f);
  return [...first, ...all.filter((f) => !first.includes(f))];
}

/** Figures in the order they come onto the shelf: each shelf spread evenly over the 30 turns. */
export const FIGURE_ORDER: readonly Figure[] = (() => {
  const shelves: Shelf[] = ["world", "baker", "thinker"];
  const slots = shelves.flatMap((sh, s) => {
    const list = shelfOrder(sh);
    return list.map((f, i) => ({ f, at: (i + 0.5) / list.length, s }));
  });
  return slots.sort((a, b) => a.at - b.at || a.s - b.s).map((x) => x.f);
})();

export const TOTAL_FACTS = FIGURE_ORDER.length * 3;

const dayMs = 86_400_000;
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** How many facts are open on `localDate` (YYYY-MM-DD, the server's day): 1 on the first day. */
export function openCount(localDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return 1;
  const n = Math.floor((utc(localDate) - utc(HO_SO_START)) / dayMs) + 1;
  return Math.max(1, Math.min(TOTAL_FACTS, n));
}

export interface OpenFact {
  figure: Figure;
  index: 0 | 1 | 2;
  /** 1-based day of the 90. */
  day: number;
}

/** Every open fact, oldest first. */
export function openFacts(localDate: string): OpenFact[] {
  const n = openCount(localDate);
  const out: OpenFact[] = [];
  for (let d = 0; d < n; d++) out.push({ figure: FIGURE_ORDER[Math.floor(d / 3)]!, index: (d % 3) as 0 | 1 | 2, day: d + 1 });
  return out;
}

/** Today's fact: the newest open one. */
export function todayFact(localDate: string): OpenFact {
  return openFacts(localDate).at(-1)!;
}

/** Figures on the shelf (at least one fact open), with how many of their facts are open. */
export function shelfFigures(localDate: string): { figure: Figure; open: number }[] {
  const n = openCount(localDate);
  return FIGURE_ORDER.slice(0, Math.ceil(n / 3)).map((figure, i) => ({ figure, open: Math.min(3, n - i * 3) }));
}
