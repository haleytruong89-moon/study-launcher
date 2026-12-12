import { z } from "zod";
import { setChildPrograms } from "@/lib/ale/dal";
import { aleJson, withAle } from "@/lib/ale/route";
import { readJson } from "@/lib/admin/guard";

const schema = z.object({
  childId: z.uuid(),
  programIds: z.array(z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,63}$/)).max(10),
});

/** Owner sets exactly which programs a child studies (grants the student role when needed). */
export async function POST(request: Request) {
  return withAle("ale.enroll", async (_me, actor) => {
    const v = schema.safeParse(await readJson(request));
    if (!v.success) return aleJson({ error: "Thiếu hoặc sai thông tin." }, 400);
    await setChildPrograms(actor, v.data.childId, [...new Set(v.data.programIds)]);
    return aleJson({ ok: true });
  });
}
