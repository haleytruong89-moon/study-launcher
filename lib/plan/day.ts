/**
 * Lịch Hôm nay của cả nhà (14/12/2026): one child's plan for one day, from the saved plan (SQL 0038)
 * and what the Launcher already has (Lịch học = extra classes, bài cô giao = homework_items).
 * PURE: the caller loads the rows and passes the clock. Display only: nothing here changes
 * lock/unlock, free time or the study log.
 *
 * Order of sources (letter of Xưởng 14/12, L6 / L6b / L6d):
 * - dated items of the day; when there are none, the newest week template of that weekday;
 * - plus the newest repeat rows that apply on the day;
 * - a gia_su / online row that falls on an extra class of the child shows once: the extra class;
 * - on top: homework due today or tomorrow ("Bài cô giao"), then items moved ("dời") from earlier days.
 */
import { addDays, isoWeekday } from "@/lib/time";
import type { ExtraClass } from "@/lib/schedule/rules";
import { PLAN_KIND_LABEL, type PlanKind, type PlanOwner } from "./file";
import { extraTwin } from "./preview";

export const PLAN_STATUSES = ["chua", "dang", "xong", "doi"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = { chua: "Chưa làm", dang: "Đang làm", xong: "Xong", doi: "Đã dời" };
/** One tap: chưa làm → đang làm → xong → chưa làm. "Dời" has its own button. */
export const NEXT_STATUS: Record<PlanStatus, PlanStatus> = { chua: "dang", dang: "xong", xong: "chua", doi: "chua" };
/** How far back a moved item is still shown on top of the day. */
export const DEFERRED_DAYS = 14;

export interface PlanItemRow {
  id: string;
  item_id: string;
  child_id: string;
  local_date: string;
  shift: number | null;
  starts: string; // "HH:MM" or "HH:MM:SS"
  ends: string;
  kind: PlanKind;
  subject: string | null;
  content: string;
  goal: { text?: string; questions?: number } | null;
  slug: string | null;
  owner: PlanOwner;
  can_yield: boolean;
  status: PlanStatus;
}

export interface PlanPatternRow {
  import_id: string;
  child_id: string;
  pattern: "repeat" | "week";
  weekday: number;
  shift: number | null;
  starts: string;
  ends: string;
  kind: PlanKind;
  subject: string | null;
  content: string;
  goal: { text?: string; questions?: number } | null;
  slug: string | null;
  owner: PlanOwner;
  can_yield: boolean;
  valid_from: string | null;
  valid_until: string | null;
  created_at: string;
}

export interface HomeworkRow {
  id: string;
  child_id: string;
  subject: string;
  due_date: string;
  note: string | null;
}

export type RowSource = "item" | "repeat" | "week" | "extra";

export interface DayRow {
  key: string;
  /** plan_items.id when the row can be marked (dated items only). */
  itemId: string | null;
  source: RowSource;
  starts: string; // "HH:MM"
  ends: string;
  shift: number | null;
  kind: PlanKind;
  kindLabel: string;
  subject: string | null;
  content: string;
  goal: string | null;
  slug: string | null;
  owner: PlanOwner;
  status: PlanStatus | null;
  /** May give way to something more urgent ("Nhường, dời sang mai"). */
  canYield: boolean;
  /** A week-template cell: the first mark saves it as a plan item (P2, 14/12/2026). */
  templateStarts: string | null;
}

export interface TopCard {
  key: string;
  tag: "Bài cô giao" | "Từ hôm trước";
  meta: string;
  text: string;
  /** A moved plan item can still be marked. */
  itemId: string | null;
  status: PlanStatus | null;
  owner: PlanOwner | null;
  slug: string | null;
  /** From 21:00: English homework for tomorrow's English class, still open (red). */
  alert: boolean;
}

export interface ChildDay {
  childId: string;
  rows: DayRow[];
  top: TopCard[];
  /** True when the day has no dated item and the week template is shown. */
  usingTemplate: boolean;
  /** Tracked items done / tracked items (dated items of the day). */
  done: number;
  tracked: number;
}

export interface DayInput {
  childId: string;
  date: string;
  items: readonly PlanItemRow[]; // the child's items of this date (any status)
  deferred: readonly PlanItemRow[]; // the child's items with status "doi", earlier dates
  patterns: readonly PlanPatternRow[]; // the child's patterns (all imports)
  extras: readonly ExtraClass[];
  homework: readonly HomeworkRow[]; // open homework of the child
  /** Slug of the study app to open for a template "xuong" row without one (nearest assigned). */
  fallbackSlug: string | null;
  /** Minutes since 00:00 Vietnam time, for the 21:00 English alert; omitted = no alert. */
  nowMin?: number;
}

/** A plan item saved from a week-template cell (first mark): "mau-<date>-<child id>-<HHMM>". */
export function templateItemId(date: string, childId: string, starts: string): string {
  return `mau-${date}-${childId}-${starts.slice(0, 2)}${starts.slice(3, 5)}`;
}
export const isTemplateItem = (itemId: string) => itemId.startsWith("mau-");
/** 21:00: from then, open English homework for tomorrow's English class turns red (P2, 14/12/2026). */
export const ENGLISH_ALERT_MIN = 21 * 60;

const hhmm = (t: string) => t.slice(0, 5);
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function goalText(g: PlanItemRow["goal"]): string | null {
  if (!g) return null;
  if (g.text) return g.text;
  return typeof g.questions === "number" && g.questions > 0 ? `Làm đủ ${g.questions} câu` : null;
}

/** The newest import's rows of one kind (an import without that kind leaves the older set in use). */
export function newestPatterns(patterns: readonly PlanPatternRow[], kind: "repeat" | "week"): PlanPatternRow[] {
  const own = patterns.filter((p) => p.pattern === kind);
  if (own.length === 0) return [];
  const newest = own.reduce((a, b) => (b.created_at > a.created_at ? b : a));
  return own.filter((p) => p.import_id === newest.import_id);
}

export const isEnglish = (subject: string) => /(^|\s)(anh|tiếng anh|english)(\s|$)/i.test(subject.trim());

export function childDay(input: DayInput): ChildDay {
  const { childId, date, items, deferred, patterns, extras, homework, fallbackSlug, nowMin } = input;
  const wd = isoWeekday(date);
  const rows: DayRow[] = [];

  const fromItem = (it: PlanItemRow, source: RowSource): DayRow => ({
    key: `i:${it.id}`,
    itemId: it.id,
    source,
    starts: hhmm(it.starts),
    ends: hhmm(it.ends),
    shift: it.shift,
    kind: it.kind,
    kindLabel: PLAN_KIND_LABEL[it.kind],
    subject: it.subject,
    content: it.content,
    goal: goalText(it.goal),
    slug: it.slug,
    owner: it.owner,
    status: it.status,
    canYield: it.can_yield,
    templateStarts: null,
  });
  const fileItems = items.filter((i) => !isTemplateItem(i.item_id));
  const savedCells = new Map(items.filter((i) => isTemplateItem(i.item_id)).map((i) => [hhmm(i.starts), i]));
  const weekToday = fileItems.length === 0 ? newestPatterns(patterns, "week").filter((p) => p.weekday === wd) : [];
  const usingTemplate = weekToday.length > 0;
  for (const it of fileItems) {
    if (extraTwin({ kind: it.kind, starts: hhmm(it.starts), ends: hhmm(it.ends) }, childId, wd, extras)) continue;
    rows.push(fromItem(it, "item"));
  }
  const fromPattern = (p: PlanPatternRow, i: number): DayRow => ({
    key: `${p.pattern}:${p.import_id}:${i}`,
    itemId: null,
    source: p.pattern,
    starts: hhmm(p.starts),
    ends: hhmm(p.ends),
    shift: p.shift,
    kind: p.kind,
    kindLabel: PLAN_KIND_LABEL[p.kind],
    subject: p.subject,
    content: p.content,
    goal: goalText(p.goal),
    slug: p.slug ?? (p.pattern === "week" && p.kind === "xuong" ? fallbackSlug : null),
    owner: p.owner,
    status: null,
    canYield: p.can_yield,
    templateStarts: p.pattern === "week" && p.kind !== "nghi" ? hhmm(p.starts) : null,
  });
  weekToday.forEach((p, i) => {
    if (extraTwin({ kind: p.kind, starts: hhmm(p.starts), ends: hhmm(p.ends) }, childId, wd, extras)) return;
    const saved = savedCells.get(hhmm(p.starts));
    // A cell marked before: the saved item carries the status (and the slug picked then).
    rows.push(saved ? { ...fromItem(saved, "week"), key: `week:${p.import_id}:${i}` } : fromPattern(p, i));
  });
  newestPatterns(patterns, "repeat")
    .filter((p) => p.weekday === wd && (!p.valid_from || p.valid_from <= date) && (!p.valid_until || date <= p.valid_until))
    .forEach((p, i) => {
      if (extraTwin({ kind: p.kind, starts: hhmm(p.starts), ends: hhmm(p.ends) }, childId, wd, extras)) return;
      // A dated item at the same time and kind already says it (the file repeats itself): show once.
      if (rows.some((r) => r.source === "item" && r.kind === p.kind && r.starts === hhmm(p.starts))) return;
      rows.push(fromPattern(p, i));
    });
  for (const e of extras) {
    if (!e.active || e.childId !== childId) continue;
    e.sessions
      .filter((s) => s.day === wd)
      .forEach((s, i) =>
        rows.push({
          key: `extra:${e.id}:${i}`,
          itemId: null,
          source: "extra",
          starts: s.start,
          ends: s.end,
          shift: null,
          kind: e.place === "online" ? "online" : "gia_su",
          kindLabel: e.place === "online" ? PLAN_KIND_LABEL.online : PLAN_KIND_LABEL.gia_su,
          subject: e.subject,
          content: e.note || `Học thêm ${e.subject}`,
          goal: null,
          slug: null,
          owner: "con",
          status: null,
          canYield: false,
          templateStarts: null,
        }),
      );
  }
  rows.sort((a, b) => toMin(a.starts) - toMin(b.starts) || toMin(a.ends) - toMin(b.ends));

  // Top: homework due today / tomorrow, then items moved from earlier days.
  const tomorrow = addDays(date, 1);
  const englishTomorrow = extras.some((e) => e.active && e.childId === childId && isEnglish(e.subject) && e.sessions.some((s) => s.day === isoWeekday(tomorrow)));
  const top: TopCard[] = homework
    .filter((h) => h.child_id === childId && (h.due_date === date || h.due_date === tomorrow))
    .sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0))
    .map((h) => ({
      alert: nowMin !== undefined && nowMin >= ENGLISH_ALERT_MIN && h.due_date === tomorrow && englishTomorrow && isEnglish(h.subject),
      key: `hw:${h.id}`,
      tag: "Bài cô giao" as const,
      meta: `${h.subject} · hạn ${h.due_date === date ? "hôm nay" : "mai"}`,
      text:
        h.due_date === tomorrow && englishTomorrow && isEnglish(h.subject)
          ? `Làm bài tiếng Anh cô giao, mai có buổi học${h.note ? `: ${h.note}` : ""}`
          : h.note || `Bài ${h.subject}`,
      itemId: null,
      status: null,
      owner: null,
      slug: null,
    }));
  const since = addDays(date, -DEFERRED_DAYS);
  for (const d of [...deferred].sort((a, b) => (a.local_date < b.local_date ? -1 : 1))) {
    if (d.child_id !== childId || d.status !== "doi" || d.local_date >= date || d.local_date < since) continue;
    top.push({
      key: `doi:${d.id}`,
      tag: "Từ hôm trước",
      meta: `Dời từ ${dm(d.local_date)} · ${PLAN_KIND_LABEL[d.kind]}${d.subject ? ` · ${d.subject}` : ""}`,
      text: `${d.content}${goalText(d.goal) ? ` (${goalText(d.goal)})` : ""}`,
      itemId: d.id,
      status: d.status,
      owner: d.owner,
      slug: d.slug,
      alert: false,
    });
  }

  const trackedRows = rows.filter((r) => (r.itemId || r.templateStarts) && r.kind !== "nghi");
  return { childId, rows, top, usingTemplate, done: trackedRows.filter((r) => r.status === "xong").length, tracked: trackedRows.length };
}

/** How late the previous row must run before a yield is suggested (P2, parent decision 14/12/2026). */
export const YIELD_AFTER_MIN = 5;

/**
 * "Nhường, dời sang mai" (P2): rows that may give way because the row right before them ran late. A
 * row qualifies when it is a Xưởng row (or marked co_the_nhuong), not started (chưa làm), not over yet,
 * and the row just before it (ending at most YIELD_AFTER_MIN minutes before it starts, so it runs into
 * this row) is markable and still not done YIELD_AFTER_MIN minutes after its end. A morning row left
 * unmarked does not count for an evening row (fix 15/12/2026). Only a suggestion: the parent taps to
 * move it; nothing moves by itself.
 */
export function yieldHints(rows: readonly DayRow[], statusOf: (r: DayRow) => PlanStatus | null, nowMin: number): Map<string, number> {
  const out = new Map<string, number>();
  const markable = (r: DayRow) => (r.itemId !== null || r.templateStarts !== null) && r.kind !== "nghi";
  for (const r of rows) {
    if (!markable(r) || !(r.kind === "xuong" || r.canYield)) continue;
    if ((statusOf(r) ?? "chua") !== "chua" || nowMin >= toMin(r.ends)) continue;
    // The row just before: any row (also from Lịch học or a break) that starts earlier, latest end first.
    const prev = rows.filter((p) => p !== r && toMin(p.starts) < toMin(r.starts)).sort((a, b) => toMin(b.ends) - toMin(a.ends))[0];
    if (!prev || !markable(prev) || toMin(r.starts) - toMin(prev.ends) > YIELD_AFTER_MIN) continue;
    const late = nowMin - toMin(prev.ends);
    const prevStatus = statusOf(prev) ?? "chua";
    if (late >= YIELD_AFTER_MIN && (prevStatus === "chua" || prevStatus === "dang")) out.set(r.key, late);
  }
  return out;
}

export interface NowView {
  /** The rows happening now, per child id. */
  current: Map<string, DayRow>;
  /** The next row to start (any child) and minutes until it. */
  next: { row: DayRow; childId: string; inMinutes: number } | null;
  /** Shift number in progress, if a current row has one. */
  shift: number | null;
}

export function nowView(days: readonly ChildDay[], nowMin: number): NowView {
  const current = new Map<string, DayRow>();
  let next: NowView["next"] = null;
  let shift: number | null = null;
  for (const d of days) {
    for (const r of d.rows) {
      const s = toMin(r.starts);
      const e = toMin(r.ends);
      if (s <= nowMin && nowMin < e && !current.has(d.childId)) {
        current.set(d.childId, r);
        if (r.shift !== null && shift === null) shift = r.shift;
      }
      if (s > nowMin && (!next || s - nowMin < next.inMinutes)) next = { row: r, childId: d.childId, inMinutes: s - nowMin };
    }
  }
  return { current, next, shift };
}

/** "Lịch Xưởng còn N ngày": from 2 days before the last dated item; null otherwise (L6c). */
export function endingSoon(lastDate: string | null, date: string): string | null {
  if (!lastDate || lastDate < date) return null;
  for (let n = 0; n <= 2; n++) {
    if (addDays(date, n) === lastDate) {
      return n === 0
        ? `Lịch Xưởng hết hôm nay (${dm(lastDate)}), nhờ Xưởng soạn lịch tuần sau.`
        : `Lịch Xưởng còn ${n} ngày (đến ${dm(lastDate)}), nhờ Xưởng soạn lịch tuần sau.`;
    }
  }
  return null;
}

/** "Đang dùng lịch mẫu, lịch chi tiết hết hạn từ dd/mm" when a day falls after the last dated item. */
export function templateNote(lastDate: string | null, date: string): string | null {
  if (!lastDate) return "Đang dùng lịch mẫu, chưa có lịch chi tiết.";
  return lastDate < date ? `Đang dùng lịch mẫu, lịch chi tiết hết hạn từ ${dm(addDays(lastDate, 1))}.` : "Hôm nay chưa có lịch chi tiết, đang dùng lịch mẫu.";
}

export const minutesText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60}′` : ""}` : `${m}′`);
