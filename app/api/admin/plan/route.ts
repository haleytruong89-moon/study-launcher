import { NextResponse } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { firstIssue, jsonError, readJson, requireParent, writeAudit } from "@/lib/admin/guard";
import { loadChildren } from "@/lib/admin/page";
import { loadExtras } from "@/lib/schedule/load";
import { PLAN_FILE_MAX_BYTES, parsePlanFile } from "@/lib/plan/file";
import { buildImportPayload, buildPreview } from "@/lib/plan/preview";

const bodySchema = z.object({
  text: z.string().min(1, "Chọn tệp kế hoạch.").max(PLAN_FILE_MAX_BYTES + 1024, "Tệp lớn quá 512 KB."),
  /** key of the file → child id, as the parent picked it on the preview screen. */
  keyMap: z.record(z.string(), z.string()).default({}),
  save: z.boolean().default(false),
});

/** Active study apps by child (a family-wide app counts for every child). */
async function loadSlugs(db: SupabaseClient, childIds: readonly string[]) {
  const { data } = await db.from("study_apps").select("slug, child_id").eq("active", true);
  const out = new Map<string, Set<string>>(childIds.map((id) => [id, new Set<string>()]));
  for (const r of (data ?? []) as { slug: string; child_id: string | null }[]) {
    for (const id of r.child_id ? [r.child_id] : childIds) out.get(id)?.add(r.slug);
  }
  return out;
}

async function loadExisting(db: SupabaseClient, itemIds: readonly string[]) {
  const out = new Map<string, { status: string }>();
  for (let i = 0; i < itemIds.length; i += 200) {
    const { data, error } = await db.from("plan_items").select("item_id, status").in("item_id", itemIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as { item_id: string; status: string }[]) out.set(r.item_id, { status: r.status });
  }
  return out;
}

/**
 * Lịch Hôm nay của cả nhà (14/12/2026): the parent uploads a plan file from Xưởng ôn tập.
 * `save: false` → the preview (counts + warnings). `save: true` → saves the child keys and the file
 * in one transaction (public.plan_import, SQL 0038). Parents write with their own session (RLS).
 * Display only: nothing here changes lock/unlock or free time.
 */
export async function POST(request: Request) {
  const guard = await requireParent();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;

  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success) return jsonError(firstIssue(body.error), 400);
  const parsed = parsePlanFile(body.data.text);
  if (!parsed.ok) return jsonError(parsed.error, 400);
  const file = parsed.file;

  const children = await loadChildren(ctx.db);
  const childNames = new Map(children.map((c) => [c.id, c.display_name]));
  const ids = children.map((c) => c.id);
  const { data: savedKeys } = await ctx.db.from("plan_child_keys").select("key, child_id");
  const keyMap: Record<string, string> = {};
  for (const r of (savedKeys ?? []) as { key: string; child_id: string }[]) keyMap[r.key] = r.child_id;
  for (const [k, v] of Object.entries(body.data.keyMap)) if (childNames.has(v)) keyMap[k] = v;

  let existing: Map<string, { status: string }>;
  try {
    existing = await loadExisting(ctx.db, file.items.map((i) => i.itemId));
  } catch (e) {
    console.error("plan_items read failed", e instanceof Error ? e.message : e);
    return jsonError("Không đọc được lịch đã lưu.", 500);
  }
  const [slugsByChild, extras] = await Promise.all([loadSlugs(ctx.db, ids), loadExtras(ctx.db, ids)]);
  const preview = buildPreview({ file, keyMap, childNames, slugsByChild, extras, existing });
  const children_ = children.map((c) => ({ id: c.id, name: c.display_name }));

  if (!body.data.save) return NextResponse.json({ ok: true, preview, keyMap, children: children_ });
  if (!preview.canSave) return jsonError(`Chọn con cho mã ${preview.unmappedKeys.join(", ")} trước khi ghi.`, 400);

  const usedKeys = preview.childKeys.filter((k) => keyMap[k]);
  if (usedKeys.length) {
    const { error } = await ctx.db
      .from("plan_child_keys")
      .upsert(usedKeys.map((k) => ({ family_id: ctx.familyId, key: k, child_id: keyMap[k], updated_at: new Date().toISOString() })));
    if (error) {
      console.error("plan_child_keys upsert failed", error.message);
      return jsonError("Không lưu được mã con.", 500);
    }
  }
  const payload = buildImportPayload({ file, keyMap, slugsByChild });
  const { data, error } = await ctx.db.rpc("plan_import", { p_meta: payload.meta, p_patterns: payload.patterns, p_items: payload.items });
  if (error || !data) {
    console.error("plan_import failed", error?.message);
    return jsonError("Không ghi được lịch. Chưa có gì thay đổi.", 500);
  }
  const result = data as { import_id: string; inserted: number; updated: number };
  // Audit: counts only, never the plan's content.
  await writeAudit(ctx, "plan.import", { import_id: result.import_id, from: file.fromDate, to: file.toDate, inserted: result.inserted, updated: result.updated, patterns: payload.patterns.length });
  return NextResponse.json({ ok: true, preview, saved: { ...result, keptDone: preview.keptDoneCount } });
}
