import { z } from "zod";
import { withPlanActor } from "@/lib/lich/route";
import { PlanError, setStatus } from "@/lib/lich/server";

const body = z.object({ date: z.string().max(10), key: z.string().max(120), status: z.string().max(10) });

/** One tap on an item of today's plan (parent: any item; child: own items marked "con"). Display only. */
export async function POST(request: Request) {
  return withPlanActor("plan status", async (actor) => {
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new PlanError("Không đọc được dữ liệu gửi lên.");
    await setStatus(actor, parsed.data, new Date());
    return { ok: true };
  });
}
