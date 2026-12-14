import { z } from "zod";
import { STUDY_APP_SLUG_RE } from "@/lib/studyApps";

/**
 * The plan file that Xưởng exports and a parent uploads (lịch "Hôm nay của cả nhà", P1 14/12/2026).
 * Format: Xưởng letter §3 (/mnt/project-files/lich-hoc/THU_GUI_STUDY_LAUNCHER_lich-hom-nay.md).
 * Pure: no I/O, so the preview and the write share one parser.
 */

export const PLAN_MAX_BYTES = 512 * 1024;
export const PLAN_MAX_ITEMS = 1000;
export const PLAN_KINDS = ["me", "xuong", "de", "gia_su", "online", "thi", "nghi", "ale"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_STATUSES = ["chua", "dang", "xong", "doi", "bo"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
export const PLAN_ITEM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:~>-]{0,119}$/;

const time = z.string().regex(TIME_RE, "Giờ phải dạng HH:MM");
const date = z.string().regex(DATE_RE, "Ngày phải dạng YYYY-MM-DD");
const childKey = z.string().regex(/^[a-z0-9_-]{1,20}$/, "Khoá con chỉ gồm a-z, 0-9");
const text = (max: number) => z.string().max(max);
const goal = z
  .object({ mo_ta: text(200).nullish(), so_cau: z.number().int().min(1).max(500).nullish() })
  .nullish()
  .transform((d) => ({ mo_ta: d?.mo_ta ?? null, so_cau: d?.so_cau ?? null }));
const pack = z
  .object({ slug: z.string().regex(STUDY_APP_SLUG_RE, "Slug gói không hợp lệ") })
  .nullish()
  .transform((g) => g?.slug ?? null);
/** Thứ in the file: 2..7 = Thứ Hai..Thứ Bảy, 8 (or 1) = Chủ nhật. */
const thu = z.number().int().min(1).max(8);

const item = z.object({
  id: z.string().regex(PLAN_ITEM_ID_RE, "id mục chỉ gồm chữ, số và - _ . :"),
  ngay: date,
  con: childKey,
  bat_dau: time,
  ket_thuc: time,
  ca: z.number().int().min(0).max(20).nullish(),
  loai: z.enum(PLAN_KINDS),
  mon: text(30).nullish(),
  phu_trach: z.enum(["me", "con"]).nullish(),
  noi_dung: text(300).nullish(),
  dich: goal,
  goi: pack,
  bat_buoc: z.boolean().nullish(),
  co_the_nhuong: z.boolean().nullish(),
});

const recurring = z.object({
  id: z.string().regex(PLAN_ITEM_ID_RE).nullish(),
  con: childKey,
  thu,
  bat_dau: time,
  ket_thuc: time,
  loai: z.enum(PLAN_KINDS),
  mon: text(30).nullish(),
  noi_dung: text(300).nullish(),
  tu: date.nullish(),
  den: date.nullish(),
});

const template = z.object({
  thu,
  con: childKey,
  ca: z.number().int().min(0).max(20).nullish(),
  bat_dau: time,
  ket_thuc: time,
  loai: z.enum(PLAN_KINDS),
  mon: text(30).nullish(),
  phu_trach: z.enum(["me", "con"]).nullish(),
  noi_dung: text(300).nullish(),
  dich: goal,
  goi: pack,
  co_the_nhuong: z.boolean().nullish(),
});

const mistake = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/),
  con: childKey.nullish(),
  mon: text(30).nullish(),
  ten: text(120),
  loai_loi: z.number().int().nullish(),
});

const planFile = z.object({
  phien_ban: z.literal(1),
  nguon: z.string().max(40).nullish(),
  tao_luc: z.string().max(40).nullish(),
  tu_ngay: date,
  den_ngay: date,
  lap_lai: z.array(recurring).max(200).nullish(),
  muc: z.array(item).max(PLAN_MAX_ITEMS).nullish(),
  mau_tuan: z.array(template).max(300).nullish(),
  loi: z.array(mistake).max(300).nullish(),
});

/** "Thứ" of the file → ISO weekday (1 = Monday ... 7 = Sunday). */
export function thuToIso(t: number): number {
  return t === 1 || t === 8 ? 7 : t - 1;
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const timeToMinutes = minutes;

/** Who may tick an item: the parent for "Mẹ kèm" (and timed tests), the child otherwise. */
export function defaultOwner(kind: PlanKind): "me" | "con" {
  return kind === "me" || kind === "de" || kind === "thi" ? "me" : "con";
}

export interface PlanItemInput {
  item_id: string;
  key: string;
  ngay: string;
  bat_dau: string;
  ket_thuc: string;
  ca: number | null;
  loai: PlanKind;
  mon: string | null;
  noi_dung: string;
  dich: { mo_ta: string | null; so_cau: number | null };
  slug: string | null;
  phu_trach: "me" | "con";
  bat_buoc: boolean;
  co_the_nhuong: boolean;
}

export interface RecurringRow {
  key: string;
  iso: number;
  bat_dau: string;
  ket_thuc: string;
  loai: PlanKind;
  mon: string | null;
  noi_dung: string;
  tu: string | null;
  den: string | null;
}

export interface TemplateRow {
  key: string;
  iso: number;
  ca: number | null;
  bat_dau: string;
  ket_thuc: string;
  loai: PlanKind;
  mon: string | null;
  noi_dung: string;
  dich: { mo_ta: string | null; so_cau: number | null };
  slug: string | null;
  phu_trach: "me" | "con";
  co_the_nhuong: boolean;
}

export interface ParsedPlan {
  tuNgay: string;
  denNgay: string;
  taoLuc: string | null;
  keys: string[];
  items: PlanItemInput[];
  recurring: RecurringRow[];
  template: TemplateRow[];
  errors: { id: string; key: string | null; mon: string | null; ten: string }[];
  warnings: string[];
}

export type ParseResult = { ok: true; plan: ParsedPlan } | { ok: false; error: string };

/** Reads and checks a plan file. Errors are short Vietnamese sentences for the parent. */
export function parsePlanFile(raw: string): ParseResult {
  if (new TextEncoder().encode(raw).length > PLAN_MAX_BYTES) return { ok: false, error: "Tệp lớn hơn 512 KB." };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Tệp không phải JSON hợp lệ." };
  }
  const parsed = planFile.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (ở ${issue.path.join(".")})` : "";
    return { ok: false, error: `Tệp kế hoạch sai định dạng${where}: ${issue?.message ?? "không rõ"}.` };
  }
  const f = parsed.data;
  if (f.den_ngay < f.tu_ngay) return { ok: false, error: "den_ngay đứng trước tu_ngay." };

  const warnings: string[] = [];
  const seen = new Set<string>();
  const items: PlanItemInput[] = [];
  for (const m of f.muc ?? []) {
    if (seen.has(m.id)) return { ok: false, error: `Mục trùng id: ${m.id}.` };
    seen.add(m.id);
    if (minutes(m.ket_thuc) <= minutes(m.bat_dau)) return { ok: false, error: `Mục ${m.id}: giờ kết thúc phải sau giờ bắt đầu.` };
    if (m.ngay < f.tu_ngay || m.ngay > f.den_ngay) warnings.push(`Mục ${m.id} có ngày ${m.ngay} nằm ngoài ${f.tu_ngay}–${f.den_ngay}.`);
    items.push({
      item_id: m.id,
      key: m.con,
      ngay: m.ngay,
      bat_dau: m.bat_dau,
      ket_thuc: m.ket_thuc,
      ca: m.ca ?? null,
      loai: m.loai,
      mon: m.mon ?? null,
      noi_dung: m.noi_dung ?? "",
      dich: m.dich,
      slug: m.goi,
      phu_trach: m.phu_trach ?? defaultOwner(m.loai),
      bat_buoc: m.bat_buoc ?? true,
      co_the_nhuong: m.co_the_nhuong ?? false,
    });
  }
  const recurringRows: RecurringRow[] = (f.lap_lai ?? []).map((r) => ({
    key: r.con,
    iso: thuToIso(r.thu),
    bat_dau: r.bat_dau,
    ket_thuc: r.ket_thuc,
    loai: r.loai,
    mon: r.mon ?? null,
    noi_dung: r.noi_dung ?? "",
    tu: r.tu ?? null,
    den: r.den ?? null,
  }));
  const templateRows: TemplateRow[] = (f.mau_tuan ?? []).map((t) => ({
    key: t.con,
    iso: thuToIso(t.thu),
    ca: t.ca ?? null,
    bat_dau: t.bat_dau,
    ket_thuc: t.ket_thuc,
    loai: t.loai,
    mon: t.mon ?? null,
    noi_dung: t.noi_dung ?? "",
    dich: t.dich,
    slug: t.goi,
    phu_trach: t.phu_trach ?? defaultOwner(t.loai),
    co_the_nhuong: t.co_the_nhuong ?? (t.loai === "xuong" || t.loai === "ale"),
  }));
  const keys = [...new Set([...items.map((i) => i.key), ...recurringRows.map((r) => r.key), ...templateRows.map((t) => t.key)])].sort();
  return {
    ok: true,
    plan: {
      tuNgay: f.tu_ngay,
      denNgay: f.den_ngay,
      taoLuc: f.tao_luc ?? null,
      keys,
      items,
      recurring: recurringRows,
      template: templateRows,
      errors: (f.loi ?? []).map((l) => ({ id: l.id, key: l.con ?? null, mon: l.mon ?? null, ten: l.ten })),
      warnings,
    },
  };
}
