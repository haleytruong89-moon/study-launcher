import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PlanError, type PlanActor } from "./server";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Signed-in parent or child of a family; errors become short Vietnamese sentences. */
export async function withPlanActor(where: string, fn: (actor: PlanActor) => Promise<unknown>): Promise<Response> {
  try {
    const me = await getCurrentUser();
    if (!me?.profile) return json({ error: "Bạn chưa đăng nhập." }, 401);
    return json(await fn({ userId: me.userId, familyId: me.profile.family_id, role: me.profile.role }));
  } catch (e) {
    if (e instanceof PlanError) return json({ error: e.message }, e.status);
    console.error(`${where} failed`, e instanceof Error ? e.message : e);
    return json({ error: "Máy chủ đang lỗi, thử lại sau ít phút." }, 500);
  }
}
