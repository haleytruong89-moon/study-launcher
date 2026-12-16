import { addDays, isoWeekday } from "@/lib/time";
import { WORLDS, WORLD_ORDER, WORLD_START_MONTH, findThing, findWorld } from "./catalog";
import type { Animal, Icon, Move, Pillar, World } from "./types";
import { PILLARS } from "./types";

/**
 * R4 rules (docs/MAN_CHINH_MOI.md §4, parent decisions 07/11/2026). PURE.
 *
 * - One plant per area per finished day; what grew is stored (world_items), never recomputed.
 * - "Cách 2": the k-th plant of an area in the month is thing (k mod n) of that area's list, at
 *   growth level floor(k / n). So the first n plants bring n NEW things; the next ones make them
 *   grow and open their 2nd, then 3rd fact. Nothing wilts, nothing is lost, no streak.
 * - Animals come (and stay) once the month's plants have the tags they need.
 */

export const MAX_FACTS = 3;

export interface WorldRow {
  local_date: string;
  pillar: Pillar;
  world_key: string;
  item_key: string;
  variant: number;
}

/** "2026-11-07" → "2026-11" */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

const ym = (month: string) => ({ y: Number(month.slice(0, 4)), m: Number(month.slice(5, 7)) });

export function prevMonth(month: string): string {
  const { y, m } = ym(month);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function monthsBetween(a: string, b: string): number {
  const x = ym(a);
  const z = ym(b);
  return (z.y - x.y) * 12 + (z.m - x.m);
}

export function isMonth(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

/**
 * The world of a month when the child has not picked one: the first world (fixed order) that has
 * a pack and was not used in the 11 months before. null = no new pack yet: the month waits
 * ("sắp mở") instead of repeating a world — nothing is lost, the plants are made from the
 * stored milestones once the pack arrives.
 */
export function defaultWorld(month: string, used: readonly { month: string; worldKey: string }[]): string | null {
  return worldOptions(month, used)[0] ?? null;
}

/** Worlds the child may pick for a month (R4b): every world with a pack not used in the 11 months before. */
export function worldOptions(month: string, used: readonly { month: string; worldKey: string }[]): string[] {
  // Months on both sides count: an ended month never takes the world already picked for the next one.
  const near = used.filter((u) => u.month !== month && Math.abs(monthsBetween(u.month, month)) <= 11);
  return WORLD_ORDER.filter((k) => {
    const w = WORLDS[k];
    return w !== undefined && (w.from === undefined || month >= w.from) && !near.some((u) => u.worldKey === k);
  });
}

/**
 * The world of a month (R4b). Its plants' world if it has plants, else the child's pick. This
 * month with no pick and a real choice (2+ worlds): null — plants wait until An picks (nothing is
 * lost, they are made from the stored milestones). A month that has ended, or only one world
 * left: the default.
 */
export function worldOfMonth(
  month: string,
  current: boolean,
  known: { planted: ReadonlyMap<string, string>; picked: ReadonlyMap<string, string> },
): { key: string | null; choose: string[] } {
  const fixed = known.planted.get(month) ?? known.picked.get(month);
  if (fixed) return { key: fixed, choose: [] };
  const used = [...new Map([...known.picked, ...known.planted])].map(([m, worldKey]) => ({ month: m, worldKey }));
  const options = worldOptions(month, used);
  if (current && options.length >= 2) return { key: null, choose: options };
  return { key: options[0] ?? null, choose: [] };
}

/**
 * What the next plant of an area in this world's month is, given the item keys it already grew
 * this month (in that area): the thing grown the FEWEST times, first in the pack's order on a tie.
 * In a fresh month that is the pack in order, then again (as before 16/12/2026); when things are
 * added to a pack mid-month, the new ones grow next instead of repeating the old ones.
 */
export function pick(world: World, pillar: Pillar, grown: readonly string[]): { itemKey: string; variant: number } {
  const list = world.things[pillar];
  if (list.length === 0) throw new Error(`world ${world.key}: no ${pillar} list`);
  const count = new Map<string, number>();
  for (const k of grown) count.set(k, (count.get(k) ?? 0) + 1);
  let best = list[0]!;
  for (const t of list) if ((count.get(t.key) ?? 0) < (count.get(best.key) ?? 0)) best = t;
  return { itemKey: best.key, variant: Math.min(99, count.get(best.key) ?? 0) };
}

/**
 * New rows for finished areas that have no plant yet, in day order (then feel, study, skill,
 * play), all in `worldKey`. `existing` = this month's rows.
 */
export function plantsToAdd(done: readonly { date: string; pillar: Pillar }[], existing: readonly WorldRow[], worldKey: string): WorldRow[] {
  const world = findWorld(worldKey);
  if (!world) return [];
  const have = new Set(existing.map((r) => `${r.local_date}|${r.pillar}`));
  const grown: Record<Pillar, string[]> = { feel: [], study: [], skill: [], play: [] };
  for (const r of existing) grown[r.pillar].push(r.item_key);
  const todo = [...new Map(done.map((d) => [`${d.date}|${d.pillar}`, d])).values()]
    .filter((d) => !have.has(`${d.date}|${d.pillar}`))
    .sort((a, b) => (a.date === b.date ? PILLARS.indexOf(a.pillar) - PILLARS.indexOf(b.pillar) : a.date < b.date ? -1 : 1));
  return todo.map((d) => {
    const p = pick(world, d.pillar, grown[d.pillar]);
    grown[d.pillar].push(p.itemKey);
    return { local_date: d.date, pillar: d.pillar, world_key: worldKey, item_key: p.itemKey, variant: p.variant };
  });
}

// ---------------------------------------------------------------------------
// What the child sees (only the facts already opened leave the server)
// ---------------------------------------------------------------------------

export interface ThingView {
  key: string;
  name: string;
  icon: Icon;
  pillar: Pillar;
  /** How many times it grew this month (1 = new). */
  count: number;
  /** "05/11" */
  firstDate: string;
  /** R6b: its place in the scene (its index in the pack's area list: stable whatever grows first). */
  slot: number;
  /** 16/12/2026: how many things its area has in the pack (the scene spreads them over the width). */
  of: number;
  facts: string[];
  /** Facts still to open by growing it again. */
  closed: number;
  mission: string;
  teach: string;
  today: boolean;
}

export interface AnimalView {
  key: string;
  name: string;
  icon: Icon;
  because: string;
  arrived: string;
  /** R6b: its place and how it moves in the scene. */
  slot: number;
  move: Move;
  facts: string[];
  mission: string;
  teach: string;
  today: boolean;
}

/** R6b "Đang chờ dọn đến": a visitor not here yet, why it would come, how many things are still missing. */
export interface ComingView {
  key: string;
  name: string;
  icon: Icon;
  because: string;
  missing: number;
}

export interface MonthView {
  month: string;
  world: { key: string; name: string; emoji: string; sky: string; land: string; intro: string; visitorWord: string; dark: boolean; pillarNames: Record<Pillar, string> };
  things: ThingView[];
  animals: AnimalView[];
  /** Things of this world not grown yet (never named: a gentle "còn … đang chờ"). */
  waiting: number;
  /** R6b: the visitors closest to coming (at most 4), fewest missing first. Names only, no facts. */
  coming: ComingView[];
  plants: number;
  /** 18/11/2026: the study / skill plant still to come today, revealed task by task (see seedOf). */
  seeds: SeedView[];
}

/**
 * 18/11/2026 (An: finishing a whole part takes long before anything new appears): the plant a
 * part will grow today, revealed little by little as its tasks are done. Display only: what is
 * planted and when does not change (one plant per part, when the part is done).
 * - 1 task done: the seed and the name of the plant to come;
 * - each next task: one more of its facts (at most MAX_FACTS);
 * - from 2 tasks: the visitor this plant will bring, if any.
 */
export interface SeedView {
  pillar: "study" | "skill";
  done: number;
  total: number;
  name: string;
  icon: Icon;
  facts: string[];
  visitor: { name: string; icon: Icon } | null;
}

/** Tasks done / total per part today, as the child's own screen counts them. */
export type SeedProgress = Partial<Record<"study" | "skill", { done: number; total: number }>>;

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** How a visitor moves when its pack does not say: swims in the sea, floats in space, hops on land. */
export function moveOf(world: World, a: Animal): Move {
  return a.move ?? (world.key === "bien" ? "swim" : world.key === "vu_tru" ? "float" : "hop");
}

function animalReady(a: Animal, tagCount: Map<string, number>): boolean {
  return a.needs.every((n) => (tagCount.get(n.tag) ?? 0) >= n.n);
}

/** Rows in the order they grew: day by day, then feel, study, skill, play (a new array). */
function inGrowthOrder(rows: readonly WorldRow[]): WorldRow[] {
  return [...rows].sort((a, b) => (a.local_date === b.local_date ? PILLARS.indexOf(a.pillar) - PILLARS.indexOf(b.pillar) : a.local_date < b.local_date ? -1 : 1));
}

/** The month as the child sees it. Rows of another world (or unknown keys) are skipped, never break the page. */
export function monthView(month: string, worldKey: string, rows: readonly WorldRow[], today: string, progress: SeedProgress = {}): MonthView | null {
  const world = findWorld(worldKey);
  if (!world) return null;
  const mine = inGrowthOrder(rows.filter((r) => r.world_key === worldKey && monthOf(r.local_date) === month));
  const things = new Map<string, ThingView>();
  const tagged = new Map<string, Set<string>>();
  const animals: AnimalView[] = [];
  for (const r of mine) {
    const found = findThing(world, r.item_key);
    if (!found) continue;
    const { thing, pillar } = found;
    const v = things.get(thing.key);
    if (v) {
      v.count += 1;
      if (r.local_date === today) v.today = true;
    } else {
      things.set(thing.key, { key: thing.key, name: thing.name, icon: thing.icon, pillar, count: 1, firstDate: dm(r.local_date), slot: world.things[pillar].findIndex((t) => t.key === thing.key), of: world.things[pillar].length, facts: [], closed: 0, mission: thing.mission, teach: thing.teach, today: r.local_date === today });
    }
    for (const tag of thing.tags) {
      const set = tagged.get(tag) ?? new Set<string>();
      set.add(thing.key);
      tagged.set(tag, set);
    }
    const tagCount = new Map([...tagged].map(([t, s]) => [t, s.size]));
    for (const a of world.animals) {
      if (animals.some((x) => x.key === a.key) || !animalReady(a, tagCount)) continue;
      animals.push({ key: a.key, name: a.name, icon: a.icon, because: a.because, arrived: dm(r.local_date), slot: world.animals.indexOf(a), move: moveOf(world, a), facts: [...a.facts], mission: a.mission, teach: a.teach, today: r.local_date === today });
    }
  }
  for (const v of things.values()) {
    const all = findThing(world, v.key)?.thing.facts ?? [];
    const open = Math.min(MAX_FACTS, v.count, all.length);
    v.facts = all.slice(0, open);
    v.closed = all.length - open;
  }
  const total = PILLARS.reduce((n, p) => n + world.things[p].length, 0);
  const tagCount = new Map([...tagged].map(([t, s]) => [t, s.size]));
  const coming = world.animals
    .filter((a) => !animals.some((x) => x.key === a.key))
    .map((a, i) => ({ i, v: { key: a.key, name: a.name, icon: a.icon, because: a.because, missing: a.needs.reduce((n, need) => n + Math.max(0, need.n - (tagCount.get(need.tag) ?? 0)), 0) } }))
    .sort((x, y) => x.v.missing - y.v.missing || x.i - y.i)
    .slice(0, 4)
    .map((x) => x.v);
  return {
    month,
    world: { key: world.key, name: world.name, emoji: world.emoji, sky: world.sky, land: world.land, intro: world.intro, visitorWord: world.visitorWord, dark: world.dark === true, pillarNames: world.pillarNames },
    things: [...things.values()],
    animals,
    waiting: total - things.size,
    coming,
    plants: mine.length,
    seeds: monthOf(today) === month ? (["study", "skill"] as const).map((p) => seedOf(world, mine, p, today, progress[p], animals)).filter((x): x is SeedView => x !== null) : [],
  };
}

/** The seed of one part (null: nothing done yet, the part is done, or its plant already grew today). */
export function seedOf(world: World, mine: readonly WorldRow[], pillar: "study" | "skill", today: string, p: { done: number; total: number } | undefined, arrived: readonly { key: string }[]): SeedView | null {
  if (!p || p.done <= 0 || p.done >= p.total) return null;
  if (mine.some((r) => r.local_date === today && r.pillar === pillar)) return null;
  const { itemKey } = pick(world, pillar, mine.filter((r) => r.pillar === pillar).map((r) => r.item_key));
  const found = findThing(world, itemKey);
  if (!found) return null;
  const { thing } = found;
  // Which visitor this plant would bring: the tags of what grew this month, plus this plant's.
  let visitor: SeedView["visitor"] = null;
  if (p.done >= 2) {
    const tagged = new Map<string, Set<string>>();
    for (const r of mine) {
      const t = findThing(world, r.item_key)?.thing;
      for (const tag of t?.tags ?? []) tagged.set(tag, (tagged.get(tag) ?? new Set()).add(t!.key));
    }
    for (const tag of thing.tags) tagged.set(tag, (tagged.get(tag) ?? new Set()).add(thing.key));
    const counts = new Map([...tagged].map(([t, set]) => [t, set.size]));
    const a = world.animals.find((x) => !arrived.some((y) => y.key === x.key) && animalReady(x, counts));
    visitor = a ? { name: a.name, icon: a.icon } : null;
  }
  return { pillar, done: p.done, total: p.total, name: thing.name, icon: thing.icon, facts: thing.facts.slice(0, Math.min(MAX_FACTS, p.done - 1)), visitor };
}

/** What today's Góc bình yên visit grew, for the reward on the "Xong rồi" screen (R6a). */
export type FeelGrowth =
  | { kind: "grew"; name: string; icon: Icon; world: string; isNew: boolean; fact: string | null; animal: { name: string; icon: Icon } | null; again: boolean }
  | { kind: "choose" };

/**
 * Today's Góc bình yên plant in a month view (null if it has not grown, e.g. not synced yet).
 * `again`: it was not planted by this visit (one plant per area per day): nothing new opens.
 */
export function feelGrowthOf(view: MonthView, again = false): FeelGrowth | null {
  const thing = view.things.find((t) => t.pillar === "feel" && t.today);
  if (!thing) return null;
  const animal = view.animals.find((a) => a.today) ?? null;
  return {
    kind: "grew",
    name: thing.name,
    icon: thing.icon,
    world: view.world.name,
    isNew: thing.count === 1,
    // The fact this visit opened (the 1st on a new thing, the 2nd/3rd when it grows again).
    fact: !again && thing.count <= MAX_FACTS ? (thing.facts[thing.count - 1] ?? null) : null,
    animal: !again && animal ? { name: animal.name, icon: animal.icon } : null,
    again,
  };
}

export interface WorldChoice {
  key: string;
  name: string;
  emoji: string;
  intro: string;
  /** Three things the child will meet there, to help choose. */
  peek: { name: string; icon: Icon }[];
}

export interface WorldResponse {
  /** The month shown ("2026-12"). */
  month: string;
  view: MonthView | null;
  /** This month has no world yet: An picks one (R4b). */
  choose: WorldChoice[];
  current: boolean;
  album: { month: string; key: string; name: string; emoji: string; plants: number }[];
}

export function worldStarted(month: string): boolean {
  return month >= WORLD_START_MONTH;
}

// ---------------------------------------------------------------------------
// R7b: "Nhìn lại 7 ngày" (Góc bình yên's side column, An only)
// ---------------------------------------------------------------------------

export interface RecentItem {
  kind: "thing" | "animal";
  key: string;
  name: string;
  icon: Icon;
  /** The area that grew it (null for a visitor). */
  pillar: Pillar | null;
  /** The first time this thing grew in its month (a visitor is always new). */
  isNew: boolean;
  /** The fact this growth opened (the k-th growth of the month opens fact k, up to MAX_FACTS). */
  fact: string | null;
  /** "2026-11": the month (and so the world) it grew in. */
  month: string;
  /** The world's name ("Rừng nhiệt đới"). */
  world: string;
}

export interface RecentDay {
  date: string;
  items: RecentItem[];
}

/**
 * What grew (and who came) in the last `days` days up to `today`, newest day first; days with
 * nothing are left out. `rows` must hold every row of each month the window touches (from the
 * 1st), so a growth's rank in its month — and the fact it opened — is right. Only facts the
 * child has already opened are named. Rows of an unknown world or key are skipped.
 */
export function recentGrowth(rows: readonly WorldRow[], today: string, days = 7): RecentDay[] {
  const from = addDays(today, -(days - 1));
  const byDate = new Map<string, RecentItem[]>();
  const add = (date: string, item: RecentItem) => byDate.set(date, [...(byDate.get(date) ?? []), item]);
  const inWindow = (d: string) => d >= from && d <= today;

  // Each month the window touches, in the world its rows grew in.
  const groups = new Map<string, WorldRow[]>();
  for (const r of rows) {
    if (monthOf(r.local_date) < monthOf(from) || r.local_date > today) continue;
    const g = `${monthOf(r.local_date)}|${r.world_key}`;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  for (const [g, list] of groups) {
    const [month = "", worldKey = ""] = g.split("|");
    const world = findWorld(worldKey);
    if (!world) continue;
    const rank = new Map<string, number>();
    for (const r of inGrowthOrder(list)) {
      const found = findThing(world, r.item_key);
      if (!found) continue;
      const k = (rank.get(r.item_key) ?? 0) + 1;
      rank.set(r.item_key, k);
      if (!inWindow(r.local_date)) continue;
      const { thing, pillar } = found;
      add(r.local_date, { kind: "thing", key: thing.key, name: thing.name, icon: thing.icon, pillar, isNew: k === 1, fact: k <= MAX_FACTS ? (thing.facts[k - 1] ?? null) : null, month, world: world.name });
    }
    // Visitors: when each one came is worked out exactly as the month view does.
    const view = monthView(month, worldKey, list, today);
    for (const a of view?.animals ?? []) {
      const date = list.map((r) => r.local_date).find((d) => dm(d) === a.arrived && inWindow(d));
      if (date) add(date, { kind: "animal", key: a.key, name: a.name, icon: a.icon, pillar: null, isNew: true, fact: null, month, world: world.name });
    }
  }
  const order = (i: RecentItem) => (i.pillar ? PILLARS.indexOf(i.pillar) : PILLARS.length);
  return [...byDate]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, items]) => ({ date, items: items.map((item, i) => ({ item, i })).sort((x, y) => order(x.item) - order(y.item) || x.i - y.i).map((x) => x.item) }));
}

const WEEKDAY_VI = ["", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"] as const;

/** "Hôm nay", "Hôm qua", then "Thứ Năm 05/11". */
export function recentDayLabel(date: string, today: string): string {
  if (date === today) return "Hôm nay";
  if (date === addDays(today, -1)) return "Hôm qua";
  return `${WEEKDAY_VI[isoWeekday(date)] ?? ""} ${dm(date)}`;
}

/** "2/3" → { done: 2, total: 3 } (small whole numbers only), anything else → undefined. */
export function seedParam(raw: string | null): { done: number; total: number } | undefined {
  const m = raw ? /^(\d{1,2})\/(\d{1,2})$/.exec(raw) : null;
  if (!m) return undefined;
  const done = Number(m[1]);
  const total = Number(m[2]);
  return total > 0 && done <= total ? { done, total } : undefined;
}
