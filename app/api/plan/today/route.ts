import { NextResponse } from "next/server";
import { requireChild } from "@/lib/today/service";
import { loadPlanDays } from "@/lib/plan/load";
import { localDate } from "@/lib/time";

/**
 * GET (child, 14/12/2026): today's evening plan of the signed-in child only (RLS: own rows). Display
 * only. `{ hasPlan: false }` when nothing was ever imported, so the card stays hidden.
 */
export async function GET() {
  const guard = await requireChild();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const now = new Date();
  const date = localDate(now);
  const plan = await loadPlanDays(ctx.db, [ctx.childId], date);
  return NextResponse.json({ date, serverNow: now.toISOString(), hasPlan: plan.hasPlan, lastDate: plan.lastDate, day: plan.days[0] ?? null });
}
