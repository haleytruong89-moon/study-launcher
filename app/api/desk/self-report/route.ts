import { NextResponse } from "next/server";
import { logSelf } from "@/lib/desk/log";
import { selfLine, selfReportSchema } from "@/lib/desk/selfReport";
import { jsonError, requireChild, serverError } from "@/lib/today/service";

/**
 * "Tự ghi việc ngoài app" (H2a): the child notes study the Launcher cannot see. Written by the
 * server as a Tự khai line; a parent confirms it later. Never reaches the wallet (N3).
 */
export async function POST(request: Request) {
  const guard = await requireChild();
  if (!guard.ok) return guard.response;
  const parsed = selfReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Thiếu hoặc sai thông tin.", 400);
  try {
    const result = await logSelf(guard.ctx, selfLine(parsed.data, new Date()));
    if (result === "limit") return jsonError("Hôm nay con đã tự ghi nhiều rồi. Nhờ bố mẹ ghi giúp nhé.", 429);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError("desk.self_report", e);
  }
}
