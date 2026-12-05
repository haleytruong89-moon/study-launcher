import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isValidStudyAppSlug } from "@/lib/studyApps";
import { PROGRESS_MAX_STORED, parseProgressBody, sortProgressEvents } from "@/lib/studyAppProgress";

export const dynamic = "force-dynamic";

/**
 * Đồng bộ tiến độ ôn tập (H6a, SQL 0035): a review app at /on-tap/<slug> reads and adds its
 * progress events here, with the Launcher session (cookie). The app page's CSP allows this path
 * and nothing else of the Launcher (lib/studyApps.ts). Only an app the person may open (RLS of
 * study_apps, same as the page) is served; anything else is 404, so a slug says nothing.
 *   GET  → {slug, events: [...]} sorted by ts — the person's own events only.
 *   POST {events: [...]} → {nhan, moi, bo}: valid events received, new ones stored, bad ones dropped.
 * Writes go through service_role (the person has no insert right); a resent event is a no-op.
 */

const HEADERS = { "Cache-Control": "private, no-store" };
const NOT_FOUND = "Không tìm thấy app ôn tập này (có thể bố mẹ đã tắt).";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

function fail(error: string, status: number) {
  return json({ error }, status);
}

type Ctx = { profileId: string; familyId: string };

/** Signed in, a profile, a well-formed slug, and an app this person may open. */
async function guard(slug: string): Promise<{ ok: true; ctx: Ctx } | { ok: false; response: NextResponse }> {
  const me = await getCurrentUser();
  if (!me) return { ok: false, response: fail("Bạn chưa đăng nhập.", 401) };
  if (!me.profile || !isValidStudyAppSlug(slug)) return { ok: false, response: fail(NOT_FOUND, 404) };
  const db = await createClient();
  const { data: app, error } = await db
    .from("study_apps")
    .select("slug")
    .eq("family_id", me.profile.family_id)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!app) return { ok: false, response: fail(NOT_FOUND, 404) };
  return { ok: true, ctx: { profileId: me.profile.id, familyId: me.profile.family_id } };
}

function serverError(where: string, e: unknown) {
  console.error(`${where} failed`, e instanceof Error ? e.message : e);
  return fail("Máy chủ đang lỗi, thử lại sau ít phút.", 500);
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const g = await guard(slug);
    if (!g.ok) return g.response;
    // The person's own session: RLS (own_select) agrees with the filter.
    const db = await createClient();
    const { data, error } = await db
      .from("study_app_progress")
      .select("event_id, ts, ev")
      .eq("profile_id", g.ctx.profileId)
      .eq("slug", slug)
      .order("ts", { ascending: true })
      .order("event_id", { ascending: true })
      .limit(PROGRESS_MAX_STORED);
    if (error) throw new Error(error.message);
    const rows = sortProgressEvents((data ?? []).map((r) => ({ ...r, ts: Number(r.ts) })));
    return json({ slug, events: rows.map((r) => r.ev) });
  } catch (e) {
    return serverError("on_tap.progress.get", e);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    // Only the app page itself (same origin) sends; another site cannot, even with the cookie.
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return fail("Không được gửi từ trang khác.", 403);
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
      return fail("Cần gửi JSON (Content-Type: application/json).", 415);
    }
    const g = await guard(slug);
    if (!g.ok) return g.response;

    const parsed = parseProgressBody(await request.text(), Date.now());
    if (!parsed.ok) return fail(parsed.error, parsed.status);
    if (parsed.events.length === 0) return json({ nhan: 0, moi: 0, bo: parsed.dropped });

    const admin = createAdminClient();
    const { count, error: countError } = await admin
      .from("study_app_progress")
      .select("event_id", { count: "exact", head: true })
      .eq("profile_id", g.ctx.profileId)
      .eq("slug", slug);
    if (countError) throw new Error(countError.message);
    if ((count ?? 0) + parsed.events.length > PROGRESS_MAX_STORED) {
      return fail(`Tiến độ của app này đã đầy (${PROGRESS_MAX_STORED} sự kiện). Nhờ bố mẹ xem giúp.`, 429);
    }

    const rows = parsed.events.map((e) => ({
      family_id: g.ctx.familyId,
      profile_id: g.ctx.profileId,
      slug,
      event_id: e.id,
      ts: e.ts,
      ev: e.ev,
    }));
    // ON CONFLICT DO NOTHING ... RETURNING: only the rows really added come back.
    const { data, error } = await admin
      .from("study_app_progress")
      .upsert(rows, { onConflict: "profile_id,slug,event_id", ignoreDuplicates: true })
      .select("event_id");
    if (error) throw new Error(error.message);
    return json({ nhan: parsed.events.length, moi: data?.length ?? 0, bo: parsed.dropped });
  } catch (e) {
    return serverError("on_tap.progress.post", e);
  }
}
