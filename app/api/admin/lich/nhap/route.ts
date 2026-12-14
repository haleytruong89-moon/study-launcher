import { z } from "zod";
import { writeAudit } from "@/lib/admin/guard";
import { createClient } from "@/lib/supabase/server";
import { PLAN_MAX_BYTES, parsePlanFile } from "@/lib/lich/file";
import { withPlanActor } from "@/lib/lich/route";
import { PlanError, importPlan } from "@/lib/lich/server";

const body = z.object({
  text: z.string().max(PLAN_MAX_BYTES + 1024),
  keys: z.record(z.string().max(20), z.uuid()).default({}),
  commit: z.boolean().default(false),
});

/**
 * Parent uploads the plan file of Xưởng (lịch "Hôm nay của cả nhà", L4): commit=false = preview
 * (counts, unknown packs, which child each key is), commit=true = write. Statuses already set stay.
 */
export async function POST(request: Request) {
  return withPlanActor("plan import", async (actor) => {
    if (actor.role !== "parent") throw new PlanError("Chỉ phụ huynh mới tải được lịch.", 403);
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new PlanError("Không đọc được dữ liệu gửi lên.");
    const plan = parsePlanFile(parsed.data.text);
    if (!plan.ok) throw new PlanError(plan.error);
    const now = new Date();
    const keysChosen = plan.plan.keys.every((k) => parsed.data.keys[k]);
    const summary = keysChosen ? await importPlan(actor, plan.plan, parsed.data.keys, parsed.data.commit, now) : null;
    if (parsed.data.commit && summary) {
      await writeAudit({ userId: actor.userId, familyId: actor.familyId, db: await createClient() }, "plan_import", {
        tu_ngay: plan.plan.tuNgay,
        den_ngay: plan.plan.denNgay,
        items: plan.plan.items.length,
      });
    }
    return {
      tuNgay: plan.plan.tuNgay,
      denNgay: plan.plan.denNgay,
      keys: plan.plan.keys,
      items: plan.plan.items.length,
      recurring: plan.plan.recurring.length,
      template: plan.plan.template.length,
      warnings: plan.plan.warnings.slice(0, 20),
      summary,
      saved: parsed.data.commit && summary !== null,
    };
  });
}
