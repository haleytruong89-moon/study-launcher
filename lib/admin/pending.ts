import type { SupabaseClient } from "@supabase/supabase-js";
import { photoSince } from "@/lib/parent/inbox";
import { localDate } from "@/lib/time";

/**
 * What the children are waiting for (parent's red badge): "Xin mở trang" requests plus
 * today's "Nhờ bố mẹ xem trực tiếp", today's pending "Con quên bấm Bắt đầu?" (0020) and, since
 * the "Duyệt" page gathers them (13/12/2026), photos of today and yesterday not marked yet. Read
 * with the parent's session (RLS: own family).
 */
export async function pendingForParent(db: SupabaseClient): Promise<number> {
  const today = localDate(new Date());
  const [unlock, confirm, reports, photos] = await Promise.all([
    db.from("unlock_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db
      .from("task_runs")
      .select("id", { count: "exact", head: true })
      .eq("local_date", localDate(new Date()))
      .not("confirm_requested_at", "is", null)
      .is("done_at", null),
    db.from("task_run_reports").select("id", { count: "exact", head: true }).eq("local_date", localDate(new Date())).eq("status", "pending"),
    db
      .from("task_runs")
      .select("id", { count: "exact", head: true })
      .gte("local_date", photoSince(today))
      .not("done_at", "is", null)
      .is("parent_verdict", null)
      .neq("proof_paths", "{}"),
  ]);
  // Before migration 0006 / 0020 those queries fail: count only what can be read then (a badge).
  return (unlock.count ?? 0) + (confirm.error ? 0 : (confirm.count ?? 0)) + (reports.error ? 0 : (reports.count ?? 0)) + (photos.error ? 0 : (photos.count ?? 0));
}
