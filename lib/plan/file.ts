/**
 * Lịch Hôm nay của cả nhà (14/12/2026): the plan file Xưởng ôn tập exports (format "phien_ban": 1,
 * letter of 14/12 §3). This module only READS and CHECKS a file: field names stay the file's own
 * Vietnamese keys, the output uses the Launcher's names. PURE: no I/O, no clock.
 *
 * Display only. Nothing in a plan changes lock/unlock, free time or the study log.
 */
import { z } from "zod";

export const PLAN_FILE_MAX_BYTES = 512 * 1024;
export const PLAN_MAX_ITEMS = 1000;
export const PLAN_MAX_PATTERNS = 500;

export const PLAN_KINDS = ["me", "xuong", "de", "gia_su", "online", "thi", "nghi", "ale"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  me: "Mẹ kèm",
  xuong: "Xưởng",
  de: "Đề",
  gia_su: "Gia sư",
  online: "Online",
  thi: "Thi",
  nghi: "Nghỉ",
  ale: "Học theo kỹ năng",
};
export type PlanOwner = "me" | "con";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;

const date = z.string().regex(DATE_RE, "ngày phải có dạng YYYY-MM-DD");
const clock = z.string().regex(CLOCK_RE, "giờ phải có dạng HH:MM");
const childKey = z.string().regex(KEY_RE, "mã con chỉ gồm chữ thường, số, - và _");
const text = (max: number) => z.string().max(max, `dài quá ${max} ký tự`);
const goal = z
  .object({ mo_ta: text(200).nullish(), so_cau: z.number().int().min(0).max(1000).nullish() })
  .partial()
  .nullish();
const pack = z.object({ slug: z.string().max(80) }).nullish();
// "thu": 2..7 = Thứ Hai..Thứ Bảy; Chủ nhật = 8 or 1 (also "cn"). Both spellings are in use.
const weekday = z.union([z.number().int().min(1).max(8), z.literal("cn"), z.literal("CN")]);

const itemSchema = z.object({
  id: z.string().min(1).max(80),
  ngay: date,
  con: childKey,
  bat_dau: clock,
  ket_thuc: clock,
  ca: z.number().int().min(1).max(12).nullish(),
  loai: z.enum(PLAN_KINDS),
  mon: text(40).nullish(),
  phu_trach: z.enum(["me", "con"]).nullish(),
  noi_dung: text(300).nullish(),
  dich: goal,
  goi: pack,
  bat_buoc: z.boolean().nullish(),
  co_the_nhuong: z.boolean().nullish(),
});

const repeatSchema = z.object({
  id: z.string().min(1).max(80),
  con: childKey,
  thu: weekday,
  bat_dau: clock,
  ket_thuc: clock,
  loai: z.enum(PLAN_KINDS),
  mon: text(40).nullish(),
  noi_dung: text(300).nullish(),
  phu_trach: z.enum(["me", "con"]).nullish(),
  tu: date.nullish(),
  den: date.nullish(),
});

const weekSchema = z.object({
  thu: weekday,
  con: childKey,
  ca: z.number().int().min(1).max(12).nullish(),
  bat_dau: clock,
  ket_thuc: clock,
  loai: z.enum(PLAN_KINDS),
  mon: text(40).nullish(),
  noi_dung: text(300).nullish(),
  phu_trach: z.enum(["me", "con"]).nullish(),
  dich: goal,
  goi: pack,
  co_the_nhuong: z.boolean().nullish(),
});

const mistakeSchema = z.object({
  id: z.string().min(1).max(80),
  con: childKey.nullish(),
  mon: text(40).nullish(),
  ten: text(200),
  loai_loi: z.number().int().nullish(),
});

const fileSchema = z.object({
  phien_ban: z.literal(1, "chỉ đọc được tệp phiên bản 1"),
  nguon: z.string().max(24).nullish(),
  tao_luc: z.string().max(40).nullish(),
  tu_ngay: date,
  den_ngay: date,
  lap_lai: z.array(repeatSchema).max(PLAN_MAX_PATTERNS).nullish(),
  muc: z.array(itemSchema).max(PLAN_MAX_ITEMS),
  mau_tuan: z.array(weekSchema).max(PLAN_MAX_PATTERNS).nullish(),
  loi: z.array(mistakeSchema).max(300).nullish(),
});

export interface PlanGoal {
  text: string | null;
  questions: number | null;
}

interface Timed {
  childKey: string;
  starts: string;
  ends: string;
  shift: number | null;
  kind: PlanKind;
  subject: string | null;
  content: string;
  owner: PlanOwner;
}

export interface PlanItem extends Timed {
  itemId: string;
  date: string;
  goal: PlanGoal;
  slug: string | null;
  required: boolean;
  canYield: boolean;
}

export interface PlanPattern extends Timed {
  pattern: "repeat" | "week";
  patternKey: string | null;
  weekday: number; // 1 = Monday ... 7 = Sunday
  goal: PlanGoal;
  slug: string | null;
  canYield: boolean;
  validFrom: string | null;
  validUntil: string | null;
}

export interface PlanMistake {
  id: string;
  childKey: string | null;
  subject: string | null;
  name: string;
  kind: number | null;
}

export interface PlanFile {
  source: string;
  createdAt: string | null;
  fromDate: string;
  toDate: string;
  items: PlanItem[];
  patterns: PlanPattern[];
  mistakes: PlanMistake[];
}

export type ParseResult = { ok: true; file: PlanFile } | { ok: false; error: string };

/** "thu" of the file (2..7, CN = 8 / 1 / "cn") → ISO weekday 1..7. */
export function weekdayFromThu(thu: number | string): number {
  if (typeof thu === "string") return 7;
  return thu === 1 || thu === 8 ? 7 : thu - 1;
}

const toGoal = (d: z.infer<typeof goal>): PlanGoal => ({ text: d?.mo_ta?.trim() || null, questions: d?.so_cau ?? null });
const trimOrNull = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
/** The slug as written; lib/plan/preview.ts keeps it only when the family has that study app. */
const toSlug = (g: z.infer<typeof pack>) => (g?.slug.trim() ? g.slug.trim().slice(0, 48) : null);
/** Who may mark it: the file's phu_trach, else the parent for "Mẹ kèm" and the child for the rest. */
const toOwner = (o: PlanOwner | null | undefined, kind: PlanKind): PlanOwner => o ?? (kind === "me" ? "me" : "con");

function issuePath(path: PropertyKey[]): string {
  const [list, index, field] = path;
  const where: Record<string, string> = { muc: "mục", lap_lai: "lịch lặp", mau_tuan: "tuần mẫu", loi: "lỗi" };
  if (typeof list === "string" && typeof index === "number") return `${where[list] ?? list} thứ ${index + 1}${field ? ` (${String(field)})` : ""}`;
  return path.map(String).join(".");
}

/** Reads the text of an uploaded file. Never throws: a bad file gives one short Vietnamese error. */
export function parsePlanFile(raw: string): ParseResult {
  if (new TextEncoder().encode(raw).length > PLAN_FILE_MAX_BYTES) return { ok: false, error: "Tệp lớn quá 512 KB." };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Tệp không phải JSON hợp lệ." };
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue ? `Tệp chưa đúng mẫu: ${issuePath(issue.path)}: ${issue.message}.` : "Tệp chưa đúng mẫu." };
  }
  const f = parsed.data;
  if (f.tu_ngay > f.den_ngay) return { ok: false, error: "Ngày bắt đầu (tu_ngay) sau ngày kết thúc (den_ngay)." };

  const seen = new Set<string>();
  for (const m of f.muc) {
    if (seen.has(m.id)) return { ok: false, error: `Mã mục bị lặp: ${m.id}.` };
    seen.add(m.id);
  }
  const all: { label: string; starts: string; ends: string }[] = [
    ...f.muc.map((m) => ({ label: `mục ${m.id}`, starts: m.bat_dau, ends: m.ket_thuc })),
    ...(f.lap_lai ?? []).map((r) => ({ label: `lịch lặp ${r.id}`, starts: r.bat_dau, ends: r.ket_thuc })),
    ...(f.mau_tuan ?? []).map((w, i) => ({ label: `tuần mẫu thứ ${i + 1}`, starts: w.bat_dau, ends: w.ket_thuc })),
  ];
  const backwards = all.find((t) => t.starts >= t.ends);
  if (backwards) return { ok: false, error: `Giờ kết thúc phải sau giờ bắt đầu: ${backwards.label}.` };

  const items: PlanItem[] = f.muc.map((m) => ({
    itemId: m.id,
    date: m.ngay,
    childKey: m.con,
    starts: m.bat_dau,
    ends: m.ket_thuc,
    shift: m.ca ?? null,
    kind: m.loai,
    subject: trimOrNull(m.mon),
    content: m.noi_dung?.trim() ?? "",
    owner: toOwner(m.phu_trach, m.loai),
    goal: toGoal(m.dich),
    slug: toSlug(m.goi),
    required: m.bat_buoc ?? true,
    canYield: m.co_the_nhuong ?? false,
  }));
  const patterns: PlanPattern[] = [
    ...(f.lap_lai ?? []).map((r) => ({
      pattern: "repeat" as const,
      patternKey: r.id,
      weekday: weekdayFromThu(r.thu),
      childKey: r.con,
      starts: r.bat_dau,
      ends: r.ket_thuc,
      shift: null,
      kind: r.loai,
      subject: trimOrNull(r.mon),
      content: r.noi_dung?.trim() ?? "",
      owner: toOwner(r.phu_trach, r.loai),
      goal: { text: null, questions: null },
      slug: null,
      canYield: false,
      validFrom: r.tu ?? null,
      validUntil: r.den ?? null,
    })),
    ...(f.mau_tuan ?? []).map((w) => ({
      pattern: "week" as const,
      patternKey: null,
      weekday: weekdayFromThu(w.thu),
      childKey: w.con,
      starts: w.bat_dau,
      ends: w.ket_thuc,
      shift: w.ca ?? null,
      kind: w.loai,
      subject: trimOrNull(w.mon),
      content: w.noi_dung?.trim() ?? "",
      owner: toOwner(w.phu_trach, w.loai),
      goal: toGoal(w.dich),
      slug: toSlug(w.goi),
      canYield: w.co_the_nhuong ?? false,
      validFrom: null,
      validUntil: null,
    })),
  ];
  const mistakes: PlanMistake[] = (f.loi ?? []).map((l) => ({
    id: l.id,
    childKey: l.con ?? null,
    subject: trimOrNull(l.mon),
    name: l.ten.trim(),
    kind: l.loai_loi ?? null,
  }));
  return {
    ok: true,
    file: { source: f.nguon?.trim() || "xuong", createdAt: f.tao_luc ?? null, fromDate: f.tu_ngay, toDate: f.den_ngay, items, patterns, mistakes },
  };
}

/** Every child key a file uses (items, patterns, mistakes), sorted. */
export function childKeysOf(file: PlanFile): string[] {
  const keys = new Set<string>([...file.items.map((i) => i.childKey), ...file.patterns.map((p) => p.childKey)]);
  for (const m of file.mistakes) if (m.childKey) keys.add(m.childKey);
  return [...keys].sort();
}
