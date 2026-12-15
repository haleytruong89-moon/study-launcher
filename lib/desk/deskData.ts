import { studyLogDay, toEntry, toReview, type DbLine, type DbReview } from "@/lib/parent/studyLog";
import { localDate } from "@/lib/time";
import type { ChildContext } from "@/lib/today/service";
import type { DeskApp } from "./deskView";

export type DeskRow = { id: string; time: string; title: string; source: string; minutes: number; label: string; tone: "ok" | "wait" | "no" };
export type DeskSummary = { appMinutes: number; parentMinutes: number; selfMinutes: number; pending: number };
export type DeskData = { enabled: false } | { enabled: true; apps: DeskApp[]; summary: DeskSummary | null; rows: DeskRow[] };

/**
 * H2b "Bàn làm việc": what the band on Góc học tập needs besides the day state — the family
 * switch (0034), the child's Xưởng apps (RLS: active, for this child or the family) and today's
 * study-log lines with their labels (RLS: own lines). Read with the child's own session, both by
 * GET /api/desk and by the /today page itself (so the band is in the first paint, no pop-in).
 */
export async function readDesk(ctx: ChildContext): Promise<DeskData> {
  const { data: fs } = await ctx.db.from("family_settings").select("desk_enabled").maybeSingle();
  if (fs?.desk_enabled !== true) return { enabled: false };
  const today = localDate(new Date());
  const [apps, lines] = await Promise.all([
    ctx.db.from("study_apps").select("slug, title").eq("active", true).order("title"),
    ctx.db
      .from("study_log")
      .select("id, child_id, source, report_key, work_ref, title, subject, active_minutes, result, passed, provenance, local_date, occurred_at")
      .eq("child_id", ctx.childId)
      .eq("local_date", today)
      .order("occurred_at"),
  ]);
  const ids = (lines.data ?? []).map((l) => l.id as string);
  const reviews = ids.length > 0 ? await ctx.db.from("study_log_reviews").select("log_id, decision, created_at").in("log_id", ids) : { data: [] };
  const [day] = studyLogDay(
    [{ id: ctx.childId, display_name: ctx.displayName, color: ctx.color }],
    ((lines.data ?? []) as DbLine[]).map(toEntry),
    ((reviews.data ?? []) as DbReview[]).map(toReview),
    today,
  );
  return {
    enabled: true,
    apps: (apps.data ?? []) as DeskApp[],
    summary: day?.summary ?? null,
    rows: (day?.rows ?? []).map(({ id, time, title, source, minutes, label, tone }) => ({ id, time, title, source, minutes, label, tone })),
  };
}
