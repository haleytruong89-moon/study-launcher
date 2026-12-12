import { z } from "zod";
import { criteriaForAttempt, recordCheck } from "@/lib/ale/dal";
import { validateCheck } from "@/lib/ale/rules";
import { aleJson, withAle } from "@/lib/ale/route";
import { readJson } from "@/lib/admin/guard";

const schema = z.object({ scores: z.record(z.string(), z.number().nullable()) });

/** The child's self-check of their own answer against the released solution (never counts as mastery). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAle("ale.self", async (_me, actor) => {
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return aleJson({ error: "Không tìm thấy bài làm." }, 404);
    const v = schema.safeParse(await readJson(request));
    if (!v.success) return aleJson({ error: "Thiếu hoặc sai thông tin." }, 400);
    const check = validateCheck(await criteriaForAttempt(actor, id.data), v.data.scores);
    if (!check.ok) return aleJson({ error: check.error }, 400);
    await recordCheck(actor, id.data, "self", check.scores, check.total, null);
    return aleJson({ ok: true });
  });
}
