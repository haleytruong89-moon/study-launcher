import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { AleError, getActor, type AleActor } from "@/lib/ale/dal";

const HEADERS = { "Cache-Control": "private, no-store" };

export function aleJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

/**
 * Route wrapper for /api/ale/*: signed-in user + their ALE grants (server-derived, never from the
 * body). AleError becomes its status with a Vietnamese message; anything else is a 500 without details.
 */
export async function withAle(where: string, fn: (me: CurrentUser, actor: AleActor) => Promise<Response>): Promise<Response> {
  try {
    const me = await getCurrentUser();
    if (!me?.profile) return aleJson({ error: "Bạn chưa đăng nhập." }, 401);
    const actor = await getActor(me);
    if (!actor) return aleJson({ error: "Bạn chưa đăng nhập." }, 401);
    return await fn(me, actor);
  } catch (e) {
    if (e instanceof AleError) return aleJson({ error: e.message }, e.status);
    console.error(`${where} failed`, e instanceof Error ? e.message : e);
    return aleJson({ error: "Máy chủ đang lỗi, thử lại sau ít phút." }, 500);
  }
}
