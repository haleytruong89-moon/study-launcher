import { xuongDoneDays, type PlanMark } from "./xuong";
import "server-only";
import { voiceFor } from "@/lib/binhYen/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, localDate } from "@/lib/time";
import type { ChildContext } from "@/lib/today/service";
import { findWorld } from "./catalog";
import { feelGrowthOf, monthOf, monthView, plantsToAdd, prevMonth, recentGrowth, worldOfMonth, worldStarted, type FeelGrowth, type MonthView, type RecentDay, type SeedProgress, type WorldChoice, type WorldResponse, type WorldRow } from "./rules";
import { PILLARS, type Pillar } from "./types";

/** The world of the month is An's (scientist voice). Nguyên gets her comic in R5. */
export function hasWorld(ctx: ChildContext): boolean {
  return voiceFor(ctx.grade) === "scientist";
}

const firstDay = (month: string) => `${month}-01`;
const lastDay = (month: string) => {
  const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

interface Known {
  planted: Map<string, string>;
  picked: Map<string, string>;
}

/** Which world each month is in: from its plants (fixed) and from An's picks (world_months). */
async function knownWorlds(childId: string): Promise<Known> {
  const admin = createAdminClient();
  const [items, picks] = await Promise.all([
    admin.from("world_items").select("local_date, world_key").eq("child_id", childId),
    admin.from("world_months").select("month, world_key").eq("child_id", childId),
  ]);
  if (items.error) throw new Error(`world.used: ${items.error.message}`);
  if (picks.error) throw new Error(`world.picks: ${picks.error.message}`);
  const planted = new Map<string, string>();
  for (const r of items.data ?? []) if (!planted.has(monthOf(r.local_date as string))) planted.set(monthOf(r.local_date as string), r.world_key as string);
  const picked = new Map<string, string>();
  for (const p of picks.data ?? []) picked.set(monthOf(p.month as string), p.world_key as string);
  return { planted, picked };
}

/**
 * Parent decision 22/11/2026: from this day, Học tập = school homework only and Kỹ năng = bài bổ
 * sung + skills (`lib/world/areas.ts`). Today's areas come from the day state (`todayAreas`); a
 * later day not planted in time falls back to the milestones, read so they never over-grow:
 * Học tập with Phần 1 done (homework is in it), Kỹ năng only with both parts done.
 */
export const WORLD_AREAS_FROM = "2026-11-22";

/** Finished areas from the durable records (milestones, finished Góc bình yên visits) between two dates. */
async function finishedAreas(
  ctx: ChildContext,
  from: string,
  to: string,
  today: string,
  todayAreas: readonly ("study" | "skill")[] | null,
): Promise<{ date: string; pillar: Pillar }[]> {
  const admin = createAdminClient();
  const [days, visits, plan] = await Promise.all([
    admin.from("day_sessions").select("local_date, part1_done_at, part2_done_at, free_started_at").eq("child_id", ctx.childId).gte("local_date", from).lte("local_date", to),
    admin.from("by_checkins").select("local_date").eq("child_id", ctx.childId).gte("local_date", from).lte("local_date", to),
    admin.from("plan_items").select("local_date, kind, owner, status").eq("child_id", ctx.childId).eq("kind", "xuong").gte("local_date", from).lte("local_date", to),
  ]);
  if (days.error) throw new Error(`world.days: ${days.error.message}`);
  const out: { date: string; pillar: Pillar }[] = [];
  for (const d of days.data ?? []) {
    const date = d.local_date as string;
    // Học tập / Kỹ năng only with a real milestone (a pass day grows only Vui chơi).
    if (date === today && todayAreas) {
      for (const pillar of todayAreas) out.push({ date, pillar });
    } else if (date >= WORLD_AREAS_FROM) {
      if (d.part1_done_at) out.push({ date, pillar: "study" });
      if (d.part1_done_at && d.part2_done_at) out.push({ date, pillar: "skill" });
    } else {
      if (d.part1_done_at) out.push({ date, pillar: "study" });
      if (d.part2_done_at) out.push({ date, pillar: "skill" });
    }
    if (d.free_started_at) out.push({ date, pillar: "play" });
  }
  if (visits.error) throw new Error(`world.visits: ${visits.error.message}`);
  for (const v of visits.data ?? []) out.push({ date: v.local_date as string, pillar: "feel" });
  // 16/12/2026: a day whose Xưởng rows of Lịch tối nay are all Xong grows Học tập too (display only).
  // A read error only waits for the next sync (the plan table is optional for the world).
  if (plan.error) console.error("world.plan", plan.error.message);
  for (const date of xuongDoneDays((plan.data ?? []) as PlanMark[])) out.push({ date, pillar: "study" });
  return out;
}

/**
 * Plants what grew since the last time (this month and the month before, so the evening of the
 * last day of a month is not lost). Idempotent: one row per (child, day, area) by the unique key;
 * two syncs at once simply skip the same rows.
 */
export async function syncWorld(ctx: ChildContext, now = new Date(), todayAreas: readonly ("study" | "skill")[] | null = null): Promise<WorldRow[]> {
  if (!hasWorld(ctx)) return [];
  const today = localDate(now);
  const month = monthOf(today);
  const months = [prevMonth(month), month].filter(worldStarted);
  if (months.length === 0) return [];
  const planted: WorldRow[] = [];
  const admin = createAdminClient();
  const known = await knownWorlds(ctx.childId);
  for (const m of months) {
    const to = m === month ? today : lastDay(m);
    const { data: existing, error } = await admin
      .from("world_items")
      .select("local_date, pillar, world_key, item_key, variant")
      .eq("child_id", ctx.childId)
      .gte("local_date", firstDay(m))
      .lte("local_date", lastDay(m));
    if (error) throw new Error(`world.items: ${error.message}`);
    // No world yet (An has not picked this month's, or no new pack): plant later from the stored milestones.
    const worldKey = worldOfMonth(m, m === month, known).key;
    if (!worldKey) continue;
    const add = plantsToAdd(await finishedAreas(ctx, firstDay(m), to, today, todayAreas), (existing ?? []) as WorldRow[], worldKey);
    if (add.length === 0) continue;
    // Only the rows this call inserted come back (a sync at the same time keeps its own).
    const { data: ins, error: insErr } = await admin
      .from("world_items")
      .upsert(add.map((r) => ({ ...r, family_id: ctx.familyId, child_id: ctx.childId })), { onConflict: "child_id,local_date,pillar", ignoreDuplicates: true })
      .select("local_date, pillar, world_key, item_key, variant");
    if (insErr) throw new Error(`world.plant: ${insErr.message}`);
    planted.push(...((ins ?? []) as WorldRow[]));
    if (!known.planted.has(m)) known.planted.set(m, worldKey);
  }
  return planted;
}

/** Best effort (e.g. right after a Góc bình yên visit): a failure only waits for the next sync (null). */
export async function syncWorldQuietly(ctx: ChildContext, now = new Date(), todayAreas: readonly ("study" | "skill")[] | null = null): Promise<WorldRow[] | null> {
  try {
    return await syncWorld(ctx, now, todayAreas);
  } catch (e) {
    console.error("world.sync", e instanceof Error ? e.message : e);
    return null;
  }
}

function choiceOf(key: string): WorldChoice | null {
  const w = findWorld(key);
  if (!w) return null;
  const peek = PILLARS.map((p) => w.things[p][0]).filter((t) => t !== undefined).slice(0, 3);
  return { key: w.key, name: w.name, emoji: w.emoji, intro: w.intro, peek: peek.map((t) => ({ name: t.name, icon: t.icon })) };
}

/** A month of the child's world (default: this month) + the album of months with plants (+ the choice, R4b). */
export async function readWorld(ctx: ChildContext, month: string | null, now = new Date(), progress: SeedProgress = {}): Promise<WorldResponse | null> {
  const today = localDate(now);
  const current = monthOf(today);
  const want = month ?? current;
  if (want > current || !worldStarted(want)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("world_items").select("local_date, pillar, world_key, item_key, variant").eq("child_id", ctx.childId).order("local_date");
  if (error) throw new Error(`world.read: ${error.message}`);
  const rows = (data ?? []) as WorldRow[];
  const byMonth = new Map<string, WorldRow[]>();
  for (const r of rows) byMonth.set(monthOf(r.local_date), [...(byMonth.get(monthOf(r.local_date)) ?? []), r]);
  if (want !== current && !byMonth.has(want)) return null;
  const known = await knownWorlds(ctx.childId);
  const album = [...byMonth]
    .filter(([m]) => m !== current)
    .map(([m, rs]) => {
      const w = findWorld(rs[0]?.world_key ?? "");
      return { month: m, key: w?.key ?? "", name: w?.name ?? "Thế giới cũ", emoji: w?.emoji ?? "🌍", plants: rs.length };
    })
    .sort((a, b) => (a.month < b.month ? 1 : -1));
  const { key, choose } = worldOfMonth(want, want === current, known);
  return {
    month: want,
    view: key ? monthView(want, key, byMonth.get(want) ?? [], today, progress) : null,
    choose: choose.map(choiceOf).filter((c): c is WorldChoice => c !== null),
    current: want === current,
    album,
  };
}

/**
 * R4b: An picks this month's world. Only a world on offer (a pack not used in the last 11
 * months), only while the month has no pick and no plants. Then what grew since the 1st is
 * planted at once. "already" also when the page was opened in another month (midnight).
 */
export async function chooseWorld(ctx: ChildContext, key: string, forMonth: string | undefined, now = new Date()): Promise<"ok" | "not_offered" | "already"> {
  const month = monthOf(localDate(now));
  if (forMonth !== undefined && forMonth !== month) return "already";
  // The month before gets its world first, so this month's choice never repeats it.
  await syncWorld(ctx, now);
  const known = await knownWorlds(ctx.childId);
  const { key: fixed, choose } = worldOfMonth(month, true, known);
  if (fixed) return "already";
  if (!choose.includes(key)) return "not_offered";
  const { error } = await createAdminClient().from("world_months").insert({ family_id: ctx.familyId, child_id: ctx.childId, month: `${month}-01`, world_key: key });
  if (error?.code === "23505") return "already";
  if (error) throw new Error(`world.choose: ${error.message}`);
  await syncWorld(ctx, now);
  return "ok";
}

/** "Table does not exist" (Postgres 42P01, PostgREST PGRST205) — never a missing column or anything else. */
function missingTable(e: { code?: string; message: string }): boolean {
  return e.code === "42P01" || e.code === "PGRST205" || /relation .* does not exist|could not find the table/i.test(e.message);
}

/** Before migration 0013 runs (the preview, until the parents merge) the tables do not exist. */
export async function worldReady(): Promise<boolean> {
  const { error } = await createAdminClient().from("world_items").select("id").limit(1);
  if (!error) return true;
  if (missingTable(error)) return false;
  throw new Error(`world.ready: ${error.message}`);
}

/** Before a migration adds a table or a column: "not ready yet", never a crash. */
function notReady(e: { code?: string; message: string }): boolean {
  return missingTable(e) || e.code === "42703" || e.code === "PGRST204";
}

export interface RecentResponse {
  /** The local date the 7 days end on (server clock, Asia/Ho_Chi_Minh). */
  today: string;
  /** This month's world (null while An has not picked it, or no pack yet). */
  view: MonthView | null;
  /** The last 7 days, newest first (days with nothing are left out). */
  days: RecentDay[];
  /** No world this month yet and An can pick one now (else "sắp mở"). */
  choose: boolean;
}

/**
 * R7b "Nhìn lại 7 ngày" (Góc bình yên, An only): what grew and who came in the last 7 days,
 * plus this month's world for the small scene. Plants what grew since last time first, best
 * effort. Reads every row of the months the window touches (from the 1st) so each growth's
 * fact is the right one. null = the tables or columns are not there yet.
 */
export async function readRecent(ctx: ChildContext, now = new Date()): Promise<RecentResponse | null> {
  await syncWorldQuietly(ctx, now);
  const today = localDate(now);
  const month = monthOf(today);
  const from = addDays(today, -6);
  const { data, error } = await createAdminClient()
    .from("world_items")
    .select("local_date, pillar, world_key, item_key, variant")
    .eq("child_id", ctx.childId)
    .gte("local_date", firstDay(monthOf(from)))
    .lte("local_date", today)
    .order("local_date");
  if (error) {
    if (notReady(error)) return null;
    throw new Error(`world.recent: ${error.message}`);
  }
  const rows = (data ?? []) as WorldRow[];
  let view: MonthView | null = null;
  let choose = false;
  if (worldStarted(month)) {
    const of = worldOfMonth(month, true, await knownWorlds(ctx.childId));
    view = of.key ? monthView(month, of.key, rows, today) : null;
    choose = !of.key && of.choose.length > 0;
  }
  return { today, view, days: recentGrowth(rows, today), choose };
}

/** Best effort: null when there is no world for this child, the tables are not there yet, or anything fails. */
/** `planted`: what the sync right before planted (null if it failed): the visit's own plant is "new today". */
export async function feelGrowthToday(ctx: ChildContext, planted: readonly WorldRow[] | null, now = new Date()): Promise<FeelGrowth | null> {
  if (!hasWorld(ctx)) return null;
  try {
    const today = localDate(now);
    const month = monthOf(today);
    if (!worldStarted(month)) return null;
    const known = await knownWorlds(ctx.childId);
    const { key, choose } = worldOfMonth(month, true, known);
    if (!key) return choose.length > 0 ? { kind: "choose" } : null;
    const { data, error } = await createAdminClient()
      .from("world_items")
      .select("local_date, pillar, world_key, item_key, variant")
      .eq("child_id", ctx.childId)
      .gte("local_date", firstDay(month))
      .lte("local_date", lastDay(month));
    if (error) throw new Error(`world.growth: ${error.message}`);
    const view = monthView(month, key, (data ?? []) as WorldRow[], today);
    const mine = planted?.some((r) => r.pillar === "feel" && r.local_date === today) ?? true;
    return view ? feelGrowthOf(view, !mine) : null;
  } catch (e) {
    console.error("world.growth", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * 22/11/2026: plant today's Học tập / Kỹ năng as soon as the day state says the area is done (read
 * on every /api/today), so the plant is stored even if An never opens the world that day. One
 * cheap read when nothing is new; best effort.
 */
export async function plantTodayQuietly(ctx: ChildContext, today: string, areas: readonly ("study" | "skill")[], now = new Date()): Promise<void> {
  if (!hasWorld(ctx) || areas.length === 0) return;
  try {
    const { data, error } = await createAdminClient().from("world_items").select("pillar").eq("child_id", ctx.childId).eq("local_date", today);
    if (error) return;
    const have = new Set((data ?? []).map((r) => r.pillar as string));
    if (areas.every((a) => have.has(a))) return;
    await syncWorld(ctx, now, areas);
  } catch (e) {
    console.error("world.plantToday", e instanceof Error ? e.message : e);
  }
}
