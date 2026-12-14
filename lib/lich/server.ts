import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, localDate } from "@/lib/time";
import { buildDay, carriedKey, templateKey, type DayView, type OpenHomework, type StoredFile, type StoredItem, type TutorClass } from "./day";
import { PLAN_ITEM_ID_RE, PLAN_STATUSES, type ParsedPlan, type PlanStatus } from "./file";

/**
 * Server side of lịch "Hôm nay của cả nhà". Reads and writes with service_role, ALWAYS with an
 * explicit family filter taken from the caller's own profile (the route / page checked the session).
 * Browsers can only SELECT these tables (SQL 0038); the plan file is never sent to a child.
 */

export interface PlanActor {
  userId: string;
  familyId: string;
  role: "parent" | "child";
}

export class PlanError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 = 400,
  ) {
    super(message);
  }
}

const db = () => createAdminClient();
const ITEM_COLS =
  "item_id, child_id, ngay, bat_dau, ket_thuc, ca, loai, mon, noi_dung, dich, slug, phu_trach, co_the_nhuong, trang_thai, carried_from, file_id";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

export async function latestFile(familyId: string): Promise<(StoredFile & { id: string; child_keys: Record<string, string>; created_at: string }) | null> {
  const res = await db()
    .from("family_plan_files")
    .select("id, tu_ngay, den_ngay, recurring, week_template, child_keys, created_at")
    .eq("family_id", familyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const f = must(res, "plan file") as {
    id: string;
    tu_ngay: string;
    den_ngay: string;
    recurring: StoredFile["recurring"];
    week_template: StoredFile["template"];
    child_keys: Record<string, string>;
    created_at: string;
  } | null;
  return f ? { id: f.id, tu_ngay: f.tu_ngay, den_ngay: f.den_ngay, recurring: f.recurring, template: f.week_template, child_keys: f.child_keys, created_at: f.created_at } : null;
}

/** The day for the whole family (parent) or for one child (child's screen: own column only). */
export async function loadDay(familyId: string, now: Date, onlyChild: string | null = null, date = localDate(now)): Promise<DayView> {
  const a = db();
  let kids = a.from("profiles").select("id, display_name").eq("family_id", familyId).eq("role", "child").order("created_at");
  let items = a.from("family_plan_items").select(ITEM_COLS).eq("family_id", familyId).eq("ngay", date);
  let classes = a.from("extra_classes").select("child_id, subject, place, sessions").eq("family_id", familyId).eq("active", true);
  let homework = a
    .from("homework_items")
    .select("id, child_id, subject, due_date, note")
    .eq("family_id", familyId)
    .is("done_at", null)
    .is("archived_at", null)
    .gte("due_date", date)
    .lte("due_date", addDays(date, 8));
  if (onlyChild) {
    kids = kids.eq("id", onlyChild);
    items = items.eq("child_id", onlyChild);
    classes = classes.eq("child_id", onlyChild);
    homework = homework.eq("child_id", onlyChild);
  }
  const [k, i, c, h, apps, file] = await Promise.all([
    kids,
    items,
    classes,
    homework,
    a.from("study_apps").select("slug, child_id").eq("family_id", familyId).eq("active", true),
    latestFile(familyId),
  ]);
  const appRows = must(apps, "study apps") as { slug: string; child_id: string | null }[];
  const today = localDate(now);
  const nowMinutes = date === today ? Math.floor(((now.getTime() + 7 * 3600_000) % 86_400_000) / 60_000) : null;
  return buildDay({
    date,
    nowMinutes,
    children: (must(k, "children") as { id: string; display_name: string }[]).map((x) => ({ id: x.id, name: x.display_name })),
    items: (must(i, "plan items") as (Omit<StoredItem, "from_file"> & { file_id: string | null })[]).map((x) => ({ ...x, from_file: x.file_id !== null && x.carried_from === null })),
    file,
    classes: must(c, "extra classes") as TutorClass[],
    homework: must(h, "homework") as OpenHomework[],
    canOpen: (childId, slug) => appRows.some((r) => r.slug === slug && (r.child_id === null || r.child_id === childId)),
  });
}

/**
 * One tap on an item: chưa / đang / xong / dời / bỏ. A child may only change own items whose
 * owner is "con". "Dời" also puts a copy on the next day (once). A week-template slot is stored
 * the first time it is ticked.
 */
export async function setStatus(actor: PlanActor, input: { date: string; key: string; status: string }, now: Date): Promise<void> {
  if (!(PLAN_STATUSES as readonly string[]).includes(input.status)) throw new PlanError("Trạng thái không hợp lệ.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !PLAN_ITEM_ID_RE.test(input.key)) throw new PlanError("Mục không hợp lệ.");
  const today = localDate(now);
  if (input.date < addDays(today, -7) || input.date > addDays(today, 1)) throw new PlanError("Chỉ đổi được việc trong tuần này.");
  const status = input.status as PlanStatus;
  const view = await loadDay(actor.familyId, now, actor.role === "child" ? actor.userId : null, input.date);
  const entry = view.children.flatMap((c) => c.entries).find((e) => e.key === input.key);
  if (!entry || entry.status === null || !entry.start || !entry.end) throw new PlanError("Không tìm thấy việc này.", 404);
  if (actor.role === "child" && (entry.childId !== actor.userId || entry.owner !== "con")) throw new PlanError("Việc này do bố mẹ đánh dấu.", 403);
  if (actor.role === "child" && (status === "doi" || status === "bo")) throw new PlanError("Chỉ bố mẹ dời hoặc bỏ việc.", 403);

  const a = db();
  const stamp = { trang_thai: status, status_by: actor.userId, status_at: now.toISOString(), updated_at: now.toISOString() };
  if (entry.source === "mau") {
    const file = await latestFile(actor.familyId);
    const t = file?.template.find((x) => templateKey(input.date, entry.childId, x.bat_dau) === entry.key);
    if (!t) throw new PlanError("Không tìm thấy việc này.", 404);
    const res = await a.from("family_plan_items").upsert(
      {
        family_id: actor.familyId,
        item_id: entry.key,
        child_id: entry.childId,
        file_id: null,
        ngay: input.date,
        bat_dau: t.bat_dau,
        ket_thuc: t.ket_thuc,
        ca: t.ca,
        loai: t.loai,
        mon: t.mon,
        noi_dung: t.noi_dung,
        dich: t.dich,
        slug: t.slug,
        phu_trach: t.phu_trach,
        co_the_nhuong: t.co_the_nhuong,
        ...stamp,
      },
      { onConflict: "family_id,item_id" },
    );
    must(res, "tick template");
  } else {
    const res = await a.from("family_plan_items").update(stamp).eq("family_id", actor.familyId).eq("item_id", entry.key);
    must(res, "set status");
  }

  if (status === "doi") {
    const src = must(await a.from("family_plan_items").select("*").eq("family_id", actor.familyId).eq("item_id", entry.key).single(), "moved item") as Record<string, unknown>;
    const next = addDays(input.date, 1);
    const copy = {
      ...src,
      item_id: carriedKey(entry.key, next),
      ngay: next,
      file_id: null,
      trang_thai: "chua",
      status_by: null,
      status_at: null,
      carried_from: entry.key,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };
    must(await a.from("family_plan_items").upsert(copy, { onConflict: "family_id,item_id", ignoreDuplicates: true }), "carry item");
  }
}

export interface ImportSummary {
  perChild: { childId: string; count: number }[];
  added: number;
  updated: number;
  keptDone: number;
  unknownSlugs: string[];
}

/** Writes a parsed plan: a new file row, items upserted by id; every status already set is kept. */
export async function importPlan(
  actor: PlanActor,
  plan: ParsedPlan,
  keys: Record<string, string>,
  commit: boolean,
  now: Date,
): Promise<ImportSummary> {
  if (actor.role !== "parent") throw new PlanError("Chỉ phụ huynh mới tải được lịch.", 403);
  const a = db();
  const kids = must(await a.from("profiles").select("id").eq("family_id", actor.familyId).eq("role", "child"), "children") as { id: string }[];
  const kidIds = new Set(kids.map((k) => k.id));
  for (const key of plan.keys) {
    const id = keys[key];
    if (!id || !kidIds.has(id)) throw new PlanError(`Chưa chọn con cho khoá "${key}".`);
  }
  const apps = must(await a.from("study_apps").select("slug").eq("family_id", actor.familyId), "study apps") as { slug: string }[];
  const slugs = new Set(apps.map((x) => x.slug));
  const unknownSlugs = [...new Set([...plan.items, ...plan.template].map((x) => x.slug).filter((s): s is string => !!s && !slugs.has(s)))].sort();

  const ids = plan.items.map((i) => i.item_id);
  const existing = new Map<string, { trang_thai: string; status_by: string | null; status_at: string | null }>();
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const rows = must(
      await a.from("family_plan_items").select("item_id, trang_thai, status_by, status_at").eq("family_id", actor.familyId).in("item_id", part),
      "existing items",
    ) as { item_id: string; trang_thai: string; status_by: string | null; status_at: string | null }[];
    for (const r of rows) existing.set(r.item_id, r);
  }
  const perChild = [...kidIds].map((childId) => ({ childId, count: plan.items.filter((i) => keys[i.key] === childId).length })).filter((x) => x.count > 0);
  const summary: ImportSummary = {
    perChild,
    added: ids.filter((id) => !existing.has(id)).length,
    updated: ids.filter((id) => existing.has(id)).length,
    keptDone: ids.filter((id) => existing.get(id)?.trang_thai === "xong").length,
    unknownSlugs,
  };
  if (!commit) return summary;

  const file = must(
    await a
      .from("family_plan_files")
      .insert({
        family_id: actor.familyId,
        uploaded_by: actor.userId,
        tu_ngay: plan.tuNgay,
        den_ngay: plan.denNgay,
        tao_luc: plan.taoLuc && !Number.isNaN(Date.parse(plan.taoLuc)) ? plan.taoLuc : null,
        child_keys: keys,
        recurring: plan.recurring.map((r) => ({ ...r, child_id: keys[r.key] })),
        week_template: plan.template.map((t) => ({ ...t, child_id: keys[t.key] })),
        errors: plan.errors.map((e) => ({ ...e, child_id: e.key ? (keys[e.key] ?? null) : null })),
        item_count: plan.items.length,
      })
      .select("id")
      .single(),
    "plan file insert",
  ) as { id: string };

  const rows = plan.items.map((i) => {
    const old = existing.get(i.item_id);
    return {
      family_id: actor.familyId,
      item_id: i.item_id,
      child_id: keys[i.key],
      file_id: file.id,
      ngay: i.ngay,
      bat_dau: i.bat_dau,
      ket_thuc: i.ket_thuc,
      ca: i.ca,
      loai: i.loai,
      mon: i.mon,
      noi_dung: i.noi_dung,
      dich: i.dich,
      slug: i.slug,
      phu_trach: i.phu_trach,
      bat_buoc: i.bat_buoc,
      co_the_nhuong: i.co_the_nhuong,
      trang_thai: old?.trang_thai ?? "chua",
      status_by: old?.status_by ?? null,
      status_at: old?.status_at ?? null,
      updated_at: now.toISOString(),
    };
  });
  for (let i = 0; i < rows.length; i += 200) {
    must(await a.from("family_plan_items").upsert(rows.slice(i, i + 200), { onConflict: "family_id,item_id" }), "plan items upsert");
  }
  return summary;
}
