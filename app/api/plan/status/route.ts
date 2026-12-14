import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_STATUSES, newestPatterns, templateItemId, type PlanPatternRow } from "@/lib/plan/day";
import { isoWeekday } from "@/lib/time";

const bodySchema = z.union([
  z.object({ itemId: z.uuid(), status: z.enum(PLAN_STATUSES) }),
  // P2 (14/12/2026): a week-template cell; the first mark saves it as a plan item of that day.
  z.object({
    cell: z.object({ childId: z.uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), starts: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
    status: z.enum(PLAN_STATUSES),
  }),
]);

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
  const db = await createClient();
  const now = new Date().toISOString();
  if ("cell" in parsed.data) return markCell(db, me.userId, me.profile.role, me.profile.family_id, parsed.data.cell, parsed.data.status, now);
  const { itemId, status } = parsed.data;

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

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Marks a week-template cell: finds the cell in the child's newest week template (read with the
 * caller's session, so a child only finds own cells), then saves it as a plan item of that day with
 * the status. Same rules as an item: a child only own "con" cells and never "dời".
 */
async function markCell(
  db: Db,
  userId: string,
  role: string,
  familyId: string,
  cell: { childId: string; date: string; starts: string },
  status: (typeof PLAN_STATUSES)[number],
  now: string,
) {
  if (role === "child" && cell.childId !== userId) return fail("Không tìm thấy mục này.", 404);
  const { data, error } = await db
    .from("plan_patterns")
    .select("import_id, child_id, pattern, weekday, shift, starts, ends, kind, subject, content, goal, slug, owner, can_yield, valid_from, valid_until, created_at")
    .eq("child_id", cell.childId)
    .eq("pattern", "week");
  if (error) {
    console.error("plan cell read failed", error.message);
    return fail("Không lưu được, thử lại sau.", 500);
  }
  const p = newestPatterns((data ?? []) as PlanPatternRow[], "week").find((x) => x.weekday === isoWeekday(cell.date) && x.starts.slice(0, 5) === cell.starts);
  if (!p) return fail("Không tìm thấy ô lịch mẫu này.", 404);
  if (role === "child" && p.owner !== "con") return fail("Mục này bố mẹ đánh dấu.", 403);
  if (role === "child" && status === "doi") return fail("Chỉ bố mẹ dời được việc.", 403);
  const row = {
    family_id: familyId,
    item_id: templateItemId(cell.date, cell.childId, cell.starts),
    child_id: cell.childId,
    import_id: p.import_id,
    local_date: cell.date,
    shift: p.shift,
    starts: p.starts,
    ends: p.ends,
    kind: p.kind,
    subject: p.subject,
    content: p.content,
    goal: p.goal ?? {},
    slug: p.slug,
    owner: p.owner,
    can_yield: p.can_yield,
    status,
    status_by: userId,
    status_at: now,
  };
  // A parent writes with own session (RLS); a child through the server after the checks above.
  const writer = role === "parent" ? db : createAdminClient();
  const { data: saved, error: werr } = await writer.from("plan_items").upsert(row, { onConflict: "family_id,item_id" }).select("id, status").single();
  if (werr || !saved) {
    console.error("plan cell save failed", werr?.message);
    return fail("Không lưu được, thử lại sau.", 500);
  }
  return NextResponse.json({ ok: true, status: saved.status, itemId: saved.id });
}
