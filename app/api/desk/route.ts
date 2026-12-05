import { NextResponse } from "next/server";
import { studyLogDay, toEntry, toReview, type DbLine, type DbReview } from "@/lib/parent/studyLog";
import { localDate } from "@/lib/time";
import { requireChild, serverError } from "@/lib/today/service";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * H2b "Bàn làm việc": what the band on Góc học tập needs besides the day state — the family
 * switch (0034), the child's Xưởng apps (RLS: active, for this child or the family) and today's
 * study-log lines with their labels (RLS: own lines). Child's own session only.
 */
export async function GET() {
  const guard = await requireChild();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  try {
    const { data: fs } = await ctx.db.from("family_settings").select("desk_enabled").maybeSingle();
    if (fs?.desk_enabled !== true) return NextResponse.json({ enabled: false }, { headers: NO_STORE });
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
    return NextResponse.json(
      {
        enabled: true,
        apps: (apps.data ?? []) as { slug: string; title: string }[],
        summary: day?.summary ?? null,
        rows: (day?.rows ?? []).map(({ id, time, title, source, minutes, label, tone }) => ({ id, time, title, source, minutes, label, tone })),
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return serverError("desk.get", e);
  }
}
