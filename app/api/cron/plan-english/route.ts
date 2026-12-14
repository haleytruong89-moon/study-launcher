import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ENGLISH_ALERT_MIN, toMin } from "@/lib/plan/day";
import { loadPlanDays } from "@/lib/plan/load";
import { planEnglishMessage } from "@/lib/push/messages";
import { notifyParents, vapidConfig } from "@/lib/push/send";
import { inEveningWindow } from "@/lib/push/window";
import { createAdminClient } from "@/lib/supabase/admin";
import { localDate } from "@/lib/time";
import { vnTime } from "@/lib/today/view";

export const dynamic = "force-dynamic";

/**
 * Evening plan P2 (parent decision 14/12/2026, "Màn hình + thông báo iPhone"): once an evening at
 * 21:00 (Vercel Cron, vercel.json 14:00 UTC → fires within 21:00–21:59 Vietnam), push the parents
 * when a child's English homework for tomorrow's English class is still open. The same check turns
 * the card red on the parent's Hôm nay (lib/plan/day.ts). Nothing is sent before 21:00 or outside
 * 20:00–23:00, whoever calls. Display + push only: never changes lock/unlock.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const now = new Date();
  const nowMin = toMin(vnTime(now.toISOString()));
  if (!inEveningWindow(now) || nowMin < ENGLISH_ALERT_MIN) return NextResponse.json({ ok: true, skipped: "outside_window" });
  if (!vapidConfig()) return NextResponse.json({ ok: true, skipped: "push not configured" });

  try {
    const admin = createAdminClient();
    const date = localDate(now);
    const kids = await admin.from("profiles").select("id, family_id, display_name").eq("role", "child").order("created_at");
    if (kids.error) throw new Error(kids.error.message);
    const byFamily = new Map<string, { id: string; name: string }[]>();
    for (const k of kids.data ?? []) {
      const list = byFamily.get(k.family_id as string) ?? [];
      list.push({ id: k.id as string, name: k.display_name as string });
      byFamily.set(k.family_id as string, list);
    }
    let sent = 0;
    for (const [familyId, list] of byFamily) {
      const plan = await loadPlanDays(admin, list.map((k) => k.id), date, nowMin);
      const names = list.filter((k) => plan.days.some((d) => d.childId === k.id && d.top.some((t) => t.alert))).map((k) => k.name);
      const message = planEnglishMessage(names);
      if (!message) continue;
      sent += (await notifyParents(familyId, message)).sent;
    }
    return NextResponse.json({ ok: true, sent });
  } catch (e) {
    console.error("cron plan-english failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
