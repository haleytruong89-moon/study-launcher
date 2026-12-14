import { z } from "zod";
import { approveSkill } from "@/lib/ale/dal";
import { aleJson, withAle } from "@/lib/ale/route";
import { readJson } from "@/lib/admin/guard";

const schema = z.object({
  programId: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,63}$/),
  skillId: z.string().min(1).max(64),
  note: z.string().max(500).nullable().optional(),
});

/** Reviewer approves and opens a skill's questions as a group (held ones stay blocked). */
export async function POST(request: Request) {
  return withAle("ale.approve", async (_me, actor) => {
    const v = schema.safeParse(await readJson(request));
    if (!v.success) return aleJson({ error: "Thiếu hoặc sai thông tin." }, 400);
    const r = await approveSkill(actor, v.data.programId, v.data.skillId, v.data.note ?? null);
    return aleJson({ ok: true, ...r });
  });
}
