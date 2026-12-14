import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_STATUSES } from "@/lib/plan/day";

const bodySchema = z.object({
  itemId: z.uuid(),
  status: z.enum(PLAN_STATUSES),
});

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * POST (14/12/2026, Lịch Hôm nay của cả nhà): mark one plan item chưa làm / đang làm / xong / dời.
 * - A parent: any item of the family, with the parent's own session (RLS parent_all, SQL 0038).
 * - A child: only own items the child is in charge of (owner "con"), and never "dời"; written by the
 *   server (service_role) after this check, since the child has SELECT only.
 * Display only: a mark never changes lock/unlock, free time or the study log.
 */
export async function POST(request: Request) {
  const me = await getCurrentUser();
  if (!me?.profile) return fail("Bạn chưa đăng nhập.", 401);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Thông tin chưa đúng.", 400);
  const { itemId, status } = parsed.data;
  const db = await createClient();
  const now = new Date().toISOString();

  if (me.profile.role === "parent") {
    const { data, error } = await db
      .from("plan_items")
      .update({ status, status_by: me.userId, status_at: now })
      .eq("id", itemId)
      .select("id, status")
      .maybeSingle();
    if (error) {
      console.error("plan status (parent) failed", error.message);
      return fail("Không lưu được, thử lại sau.", 500);
    }
    if (!data) return fail("Không tìm thấy mục này.", 404);
    return NextResponse.json({ ok: true, status: data.status });
  }

  // Child: read through RLS (own rows only), then write as the server.
  const { data: row } = await db.from("plan_items").select("id, child_id, owner").eq("id", itemId).maybeSingle();
  if (!row || row.child_id !== me.userId) return fail("Không tìm thấy mục này.", 404);
  if (row.owner !== "con") return fail("Mục này bố mẹ đánh dấu.", 403);
  if (status === "doi") return fail("Chỉ bố mẹ dời được việc.", 403);
  const { error } = await createAdminClient()
    .from("plan_items")
    .update({ status, status_by: me.userId, status_at: now })
    .eq("id", itemId)
    .eq("child_id", me.userId)
    .eq("owner", "con");
  if (error) {
    console.error("plan status (child) failed", error.message);
    return fail("Không lưu được, thử lại sau.", 500);
  }
  return NextResponse.json({ ok: true, status });
}
