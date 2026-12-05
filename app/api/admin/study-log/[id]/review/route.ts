import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, readJson, requireParent } from "@/lib/admin/guard";

const bodySchema = z.object({ decision: z.enum(["confirmed", "rejected"]) });

/**
 * "Nhật ký học" (H2c): a parent confirms ("Xác nhận") or rejects ("Không đúng") a study-log line.
 * Appends a review (the latest wins); the line itself never changes. Parent's own session: RLS
 * lets a parent read only the family's lines and insert reviews only for them (SQL 0032).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireParent();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError("Không tìm thấy dòng này.", 404);
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Thiếu lựa chọn.", 400);

  const { data: line, error } = await ctx.db.from("study_log").select("id, family_id").eq("id", id.data).maybeSingle();
  if (error) return jsonError("Không đọc được.", 500);
  if (!line) return jsonError("Không tìm thấy dòng này.", 404);
  const { error: insertError } = await ctx.db
    .from("study_log_reviews")
    .insert({ family_id: line.family_id, log_id: line.id, decision: parsed.data.decision });
  if (insertError) {
    console.error("study_log.review failed", insertError.message);
    return jsonError("Không lưu được.", 500);
  }
  return NextResponse.json({ ok: true });
}
