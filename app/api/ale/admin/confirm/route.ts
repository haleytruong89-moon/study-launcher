import { z } from "zod";
import { criteriaForAttempt, recordCheck, requireRole } from "@/lib/ale/dal";
import { validateCheck } from "@/lib/ale/rules";
import { aleJson, withAle } from "@/lib/ale/route";
import { readJson } from "@/lib/admin/guard";

const schema = z.object({
  attemptId: z.uuid(),
  scores: z.record(z.string(), z.number().nullable()),
  note: z.string().max(1000).nullable().optional(),
});

/** Reviewer confirms (or corrects) a child's answer, criterion by criterion. A new revision each time. */
export async function POST(request: Request) {
  return withAle("ale.confirm", async (_me, actor) => {
    requireRole(actor, "reviewer");
    const v = schema.safeParse(await readJson(request));
    if (!v.success) return aleJson({ error: "Thiếu hoặc sai thông tin." }, 400);
    const check = validateCheck(await criteriaForAttempt(actor, v.data.attemptId), v.data.scores);
    if (!check.ok) return aleJson({ error: check.error }, 400);
    await recordCheck(actor, v.data.attemptId, "parent", check.scores, check.total, v.data.note ?? null);
    return aleJson({ ok: true });
  });
}
