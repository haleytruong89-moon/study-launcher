import { z } from "zod";
import { nextQuestionPayload, submitAttempt } from "@/lib/ale/dal";
import { parseResponse } from "@/lib/ale/rules";
import { aleJson, withAle } from "@/lib/ale/route";
import { readJson } from "@/lib/admin/guard";

const schema = z.object({
  programId: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,63}$/),
  versionId: z.string().min(1).max(80),
  clientKey: z.string().regex(/^[a-z0-9-]{8,64}$/),
  response: z.object({ text: z.string().optional(), option_id: z.string().max(8).optional() }),
  startedAt: z.iso.datetime().nullable().optional(),
});

/**
 * The child submits one answer. Stored once per clientKey (a resend returns the same result), then the
 * solution of THIS question is released for the self-check; choice items are marked by the server.
 */
export async function POST(request: Request) {
  return withAle("ale.attempt", async (_me, actor) => {
    const v = schema.safeParse(await readJson(request));
    if (!v.success) return aleJson({ error: "Thiếu hoặc sai thông tin." }, 400);
    const q = await nextQuestionPayload(actor, v.data.programId, v.data.versionId);
    const parsed = parseResponse(q, v.data.response);
    if (!parsed.ok) return aleJson({ error: parsed.error }, 400);
    const r = await submitAttempt(actor, {
      programId: v.data.programId,
      versionId: v.data.versionId,
      clientKey: v.data.clientKey,
      response: parsed.response,
      startedAt: v.data.startedAt ?? null,
    });
    return aleJson(r);
  });
}
