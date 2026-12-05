import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { homeworkTitle, reviewFor, runLine, type LogLine } from "./runLine";
import { SELF_REPORTS_PER_DAY } from "./selfReport";

/**
 * Writes the study log (public.study_log, SQL 0032) with service_role. A line is written once:
 * insert ... on conflict (child_id, source, report_key) do nothing. logRun never throws: logging
 * must never break finishing or grading a task.
 */
type Admin = ReturnType<typeof createAdminClient>;

export async function insertLine(admin: Admin, familyId: string, childId: string, line: LogLine): Promise<string | null> {
  const row = {
    family_id: familyId,
    child_id: childId,
    source: line.source,
    report_key: line.reportKey,
    work_ref: line.workRef,
    title: line.title,
    subject: line.subject,
    active_minutes: line.activeMinutes,
    result: line.result,
    provenance: line.provenance,
    local_date: line.localDate,
    occurred_at: line.occurredAt,
  };
  const { error } = await admin.from("study_log").upsert(row, { onConflict: "child_id,source,report_key", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const { data, error: readError } = await admin
    .from("study_log")
    .select("id")
    .eq("child_id", childId)
    .eq("source", line.source)
    .eq("report_key", line.reportKey)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  return (data?.id as string | undefined) ?? null;
}

/** The finished run's line (once) and, when a parent graded it, a review. Never throws. */
export async function logRun(runId: string, review?: { by: string; verdict: "ok" | "not_ok" | null }): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: run, error } = await admin
      .from("task_runs")
      .select("id, family_id, child_id, source, local_date, started_at, done_at, confirmed_by, homework_item_id, template_id")
      .eq("id", runId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!run?.done_at) return;
    let title = "Việc";
    let subject: string | null = null;
    let workRef: string | null = null;
    if (run.source === "homework" && run.homework_item_id) {
      const { data: hw } = await admin.from("homework_items").select("subject, note").eq("id", run.homework_item_id).maybeSingle();
      if (hw) {
        title = homeworkTitle(hw.subject as string, (hw.note as string | null) ?? null);
        subject = hw.subject as string;
      }
      workRef = `homework:${run.homework_item_id as string}`;
    } else if (run.template_id) {
      const { data: tpl } = await admin.from("task_templates").select("title, subject").eq("id", run.template_id).maybeSingle();
      if (tpl) {
        title = tpl.title as string;
        subject = (tpl.subject as string | null) ?? null;
      }
      workRef = `template:${run.template_id as string}`;
    }
    const line = runLine({
      id: run.id as string,
      source: run.source as "homework" | "template",
      localDate: run.local_date as string,
      startedAt: (run.started_at as string | null) ?? null,
      doneAt: run.done_at as string,
      confirmedBy: (run.confirmed_by as string | null) ?? null,
      title,
      subject,
      workRef,
    });
    const logId = await insertLine(admin, run.family_id as string, run.child_id as string, line);
    const decision = review ? reviewFor(review.verdict) : null;
    if (review && logId && decision) {
      const { error: revError } = await admin
        .from("study_log_reviews")
        .insert({ family_id: run.family_id, log_id: logId, decision, created_by: review.by });
      if (revError) throw new Error(revError.message);
    }
  } catch (e) {
    console.error("study_log.run failed", e instanceof Error ? e.message : e);
  }
}

/** A self-report line, at most SELF_REPORTS_PER_DAY per child per day. */
export async function logSelf(ctx: { childId: string; familyId: string }, line: LogLine): Promise<"ok" | "limit"> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("study_log")
    .select("id", { count: "exact", head: true })
    .eq("child_id", ctx.childId)
    .eq("source", "self")
    .eq("local_date", line.localDate);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= SELF_REPORTS_PER_DAY) return "limit";
  await insertLine(admin, ctx.familyId, ctx.childId, line);
  return "ok";
}
