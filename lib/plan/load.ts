import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inDateRange } from "@/lib/dayState/templateDates";
import { loadExtras } from "@/lib/schedule/load";
import { addDays } from "@/lib/time";
import { DEFERRED_DAYS, childDay, type ChildDay, type HomeworkRow, type PlanItemRow, type PlanPatternRow } from "./day";

const ITEM_COLS = "id, item_id, child_id, local_date, shift, starts, ends, kind, subject, content, goal, slug, owner, can_yield, status";
const PATTERN_COLS = "import_id, child_id, pattern, weekday, shift, starts, ends, kind, subject, content, goal, slug, owner, can_yield, valid_from, valid_until, created_at";

export interface PlanDays {
  days: ChildDay[];
  /** The last date with a dated item (the plan's end), or null when nothing was imported. */
  lastDate: string | null;
  /** False when nothing was ever imported: the block stays hidden. */
  hasPlan: boolean;
}

/** /on-tap/<slug> of the nearest-ending review app assigned to each child (bài bổ sung with a range). */
async function fallbackSlugs(db: SupabaseClient, childIds: readonly string[], date: string): Promise<Map<string, string>> {
  const [{ data }, apps] = await Promise.all([
    db.from("task_templates").select("*").in("child_id", [...childIds]).eq("active", true).like("deep_link", "%/on-tap/%"),
    db.from("study_apps").select("slug").eq("active", true),
  ]);
  // 16/12/2026: never point a row at an app the parent turned off.
  const live = apps.error ? null : new Set(((apps.data ?? []) as { slug: string }[]).map((r) => r.slug));
  const out = new Map<string, { slug: string; until: string }>();
  for (const t of (data ?? []) as { child_id: string; deep_link: string | null; active_from?: string | null; active_until?: string | null }[]) {
    if (!inDateRange({ activeFrom: t.active_from ?? null, activeUntil: t.active_until ?? null }, date)) continue;
    const slug = /\/on-tap\/([a-z0-9][a-z0-9-]{1,47})(?:[/?#]|$)/.exec(t.deep_link ?? "")?.[1];
    if (!slug || (live && !live.has(slug))) continue;
    const until = t.active_until ?? "9999-12-31";
    const cur = out.get(t.child_id);
    if (!cur || until < cur.until) out.set(t.child_id, { slug, until });
  }
  return new Map([...out].map(([k, v]) => [k, v.slug]));
}

/**
 * One day of the evening plan for some children, with the CALLER's session: a parent reads the
 * family, a child only own rows (RLS, SQL 0038). Read errors give an empty plan (display only).
 */
export async function loadPlanDays(db: SupabaseClient, childIds: readonly string[], date: string, nowMin?: number): Promise<PlanDays> {
  const empty: PlanDays = { days: [], lastDate: null, hasPlan: false };
  if (childIds.length === 0) return empty;
  const ids = [...childIds];
  try {
    const [itemsRes, deferredRes, patternsRes, lastRes, homeworkRes, extras, fallback] = await Promise.all([
      db.from("plan_items").select(ITEM_COLS).in("child_id", ids).eq("local_date", date).order("starts"),
      db.from("plan_items").select(ITEM_COLS).in("child_id", ids).eq("status", "doi").gte("local_date", addDays(date, -DEFERRED_DAYS)).lt("local_date", date),
      db.from("plan_patterns").select(PATTERN_COLS).in("child_id", ids).order("created_at", { ascending: false }).limit(2000),
      // The plan's end: dated items of a file, not cells saved from the week template.
      db.from("plan_items").select("local_date").in("child_id", ids).not("item_id", "like", "mau-%").order("local_date", { ascending: false }).limit(1),
      db
        .from("homework_items")
        .select("id, child_id, subject, due_date, note")
        .in("child_id", ids)
        .is("done_at", null)
        .is("archived_at", null)
        .gte("due_date", date)
        .lte("due_date", addDays(date, 1)),
      loadExtras(db, ids),
      fallbackSlugs(db, ids, date),
    ]);
    const err = itemsRes.error ?? deferredRes.error ?? patternsRes.error ?? lastRes.error;
    if (err) {
      console.error("plan read failed", err.message);
      return empty;
    }
    const items = (itemsRes.data ?? []) as PlanItemRow[];
    const deferred = (deferredRes.data ?? []) as PlanItemRow[];
    const patterns = (patternsRes.data ?? []) as PlanPatternRow[];
    const lastDate = ((lastRes.data ?? [])[0] as { local_date: string } | undefined)?.local_date ?? null;
    const hasPlan = lastDate !== null || patterns.length > 0;
    if (!hasPlan) return empty;
    const homework = (homeworkRes.data ?? []) as HomeworkRow[];
    const days = ids.map((childId) =>
      childDay({
        childId,
        date,
        items: items.filter((i) => i.child_id === childId),
        deferred: deferred.filter((i) => i.child_id === childId),
        patterns: patterns.filter((p) => p.child_id === childId),
        extras: extras.filter((e) => e.childId === childId),
        homework: homework.filter((h) => h.child_id === childId),
        fallbackSlug: fallback.get(childId) ?? null,
        nowMin,
      }),
    );
    return { days, lastDate, hasPlan };
  } catch (e) {
    console.error("plan read failed", e instanceof Error ? e.message : e);
    return empty;
  }
}
