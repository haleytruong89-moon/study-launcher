import { addDays, isoWeekday } from "@/lib/time";
import { timeToMinutes, type PlanKind, type PlanStatus, type RecurringRow, type TemplateRow } from "./file";

/**
 * One day of lịch "Hôm nay của cả nhà" (P1, 14/12/2026), built from what the Launcher already has
 * (tutor sessions in extra_classes, homework from the teachers) plus the uploaded plan file.
 * Pure: the server loads rows, this decides what shows, in which order, and what is "now".
 * Display only: nothing here feeds lock / unlock (CLAUDE.md "Server quyết định").
 */

export interface StoredItem {
  item_id: string;
  child_id: string;
  ngay: string;
  bat_dau: string;
  ket_thuc: string;
  ca: number | null;
  loai: PlanKind;
  mon: string | null;
  noi_dung: string;
  dich: { mo_ta?: string | null; so_cau?: number | null } | null;
  slug: string | null;
  phu_trach: "me" | "con";
  co_the_nhuong: boolean;
  trang_thai: PlanStatus;
  carried_from: string | null;
  /** True for rows that came from an uploaded file (not a template tick, not a "dời" copy). */
  from_file: boolean;
}

export interface StoredFile {
  tu_ngay: string;
  den_ngay: string;
  recurring: (RecurringRow & { child_id: string })[];
  template: (TemplateRow & { child_id: string })[];
}

export interface TutorClass {
  child_id: string;
  subject: string;
  place: string;
  sessions: { day: number; start: string; end: string }[];
}

export interface OpenHomework {
  id: string;
  child_id: string;
  subject: string;
  due_date: string;
  note: string | null;
}

export type EntrySource = "plan" | "mau" | "lap_lai" | "gia_su" | "bai";

export interface Entry {
  key: string;
  childId: string;
  source: EntrySource;
  start: string | null;
  end: string | null;
  kind: PlanKind | "bai";
  subject: string | null;
  title: string;
  goal: string | null;
  slug: string | null;
  /** null = no status (tutor sessions, recurring classes, homework keep their own flows). */
  status: PlanStatus | null;
  /** Who may change the status: "me" = parents only. */
  owner: "me" | "con" | null;
  fromYesterday: boolean;
  /** Set on the first yieldable slot when the child has teacher homework (L6d), never automatic. */
  yieldFor: string | null;
  note: string | null;
}

export interface ChildDay {
  childId: string;
  name: string;
  entries: Entry[];
  currentKey: string | null;
  next: { start: string; inMinutes: number } | null;
}

export interface DayView {
  date: string;
  hasFile: boolean;
  children: ChildDay[];
  /** Set when no item of the uploaded plan covers this date: the week template is shown. */
  template: { expiredSince: string | null } | null;
  /** Days left until den_ngay when 0..2 (L6c), else null. */
  expiresInDays: number | null;
  /** English homework still open at 21:00 on the day before the class (L6e). */
  englishLate: { childId: string; name: string; subject: string }[];
}

export interface DayInput {
  date: string;
  /** Minutes since 00:00 now, when `date` is today; null for another day. */
  nowMinutes: number | null;
  children: { id: string; name: string }[];
  items: StoredItem[];
  file: StoredFile | null;
  classes: TutorClass[];
  homework: OpenHomework[];
  /** True when the child can open /on-tap/<slug> (an active study app for the child or the family). */
  canOpen: (childId: string, slug: string) => boolean;
}

export const ENGLISH_RE = /anh|english/i;
const NOT_YIELDABLE: ReadonlySet<string> = new Set(["me", "de", "gia_su", "thi", "online"]);

/** Key of a week-template slot once ticked (stored as a family_plan_items row with this id). */
export function templateKey(date: string, childId: string, start: string): string {
  return `mau-${date}-${childId}-${start.replace(":", "")}`;
}

/** Id of the copy that "dời" creates on the next day. */
export function carriedKey(itemId: string, nextDate: string): string {
  const base = itemId.split(">")[0] ?? itemId;
  return `${base}>${nextDate}`.slice(0, 120);
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  timeToMinutes(aStart) < timeToMinutes(bEnd) && timeToMinutes(bStart) < timeToMinutes(aEnd);

function goalText(d: StoredItem["dich"]): string | null {
  if (!d) return null;
  if (d.mo_ta) return d.mo_ta;
  if (d.so_cau) return `Làm ${d.so_cau} câu`;
  return null;
}

/** Next date (after `date`, within 7 days) with an English class for the child, from extra_classes. */
export function nextEnglishClass(date: string, childId: string, classes: TutorClass[]): string | null {
  const days = new Set<number>();
  for (const c of classes) if (c.child_id === childId && ENGLISH_RE.test(c.subject)) for (const s of c.sessions) days.add(s.day);
  if (days.size === 0) return null;
  for (let i = 1; i <= 7; i++) {
    const d = addDays(date, i);
    if (days.has(isoWeekday(d))) return d;
  }
  return null;
}

export function buildDay(input: DayInput): DayView {
  const { date, nowMinutes, file } = input;
  const iso = isoWeekday(date);
  const fileCovers = input.items.some((i) => i.from_file && i.ngay === date);
  const useTemplate = !fileCovers && file !== null;
  const template = useTemplate ? { expiredSince: file && date > file.den_ngay ? addDays(file.den_ngay, 1) : null } : null;
  const daysLeft = file ? Math.round((Date.parse(file.den_ngay) - Date.parse(date)) / 86_400_000) : null;
  const expiresInDays = daysLeft !== null && daysLeft >= 0 && daysLeft <= 2 ? daysLeft : null;
  const englishLate: DayView["englishLate"] = [];

  const children = input.children.map((child): ChildDay => {
    const mine = input.items.filter((i) => i.child_id === child.id && i.ngay === date);
    const byKey = new Map(mine.map((i) => [i.item_id, i]));
    const slug = (s: string | null) => (s && input.canOpen(child.id, s) ? s : null);
    const entries: Entry[] = [];

    // Homework due today or tomorrow, plus English homework the day before the next English class.
    const englishClass = nextEnglishClass(date, child.id, input.classes);
    for (const h of input.homework.filter((x) => x.child_id === child.id)) {
      const english = ENGLISH_RE.test(h.subject);
      const soon = h.due_date <= addDays(date, 1);
      const beforeClass = english && englishClass === addDays(date, 1) && h.due_date <= englishClass;
      if (!soon && !beforeClass) continue;
      const title = english && beforeClass ? "Làm bài tiếng Anh cô giao, mai có buổi học" : `Bài cô giao: ${h.subject}`;
      entries.push({
        key: `bai-${h.id}`,
        childId: child.id,
        source: "bai",
        start: null,
        end: null,
        kind: "bai",
        subject: h.subject,
        title,
        goal: h.note,
        slug: null,
        status: null,
        owner: null,
        fromYesterday: false,
        yieldFor: null,
        note: h.due_date === date ? "Hạn hôm nay" : h.due_date === addDays(date, 1) ? "Hạn ngày mai" : `Hạn ${h.due_date.slice(8, 10)}/${h.due_date.slice(5, 7)}`,
      });
      if (english && beforeClass && nowMinutes !== null && nowMinutes >= 21 * 60) englishLate.push({ childId: child.id, name: child.name, subject: h.subject });
    }

    // Tutor sessions and online classes the Launcher already has (timetable): shown once, as they are.
    const tutor: { start: string; end: string }[] = [];
    for (const c of input.classes.filter((x) => x.child_id === child.id)) {
      for (const s of c.sessions.filter((x) => x.day === iso)) {
        tutor.push({ start: s.start, end: s.end });
        entries.push({
          key: `gs-${c.subject}-${s.start}`,
          childId: child.id,
          source: "gia_su",
          start: s.start,
          end: s.end,
          kind: c.place === "online" ? "online" : "gia_su",
          subject: c.subject,
          title: c.place === "online" ? `Lớp online: ${c.subject}` : `Gia sư: ${c.subject}`,
          goal: null,
          slug: null,
          status: null,
          owner: null,
          fromYesterday: false,
          yieldFor: null,
          note: null,
        });
      }
    }

    // Recurring rows of the file (only what the timetable does not have): a clash with a tutor session is dropped.
    for (const r of file?.recurring ?? []) {
      if (r.child_id !== child.id || r.iso !== iso) continue;
      if ((r.tu && date < r.tu) || (r.den && date > r.den)) continue;
      if (tutor.some((t) => overlaps(t.start, t.end, r.bat_dau, r.ket_thuc))) continue;
      entries.push({
        key: `lap-${r.loai}-${r.bat_dau}`,
        childId: child.id,
        source: "lap_lai",
        start: r.bat_dau,
        end: r.ket_thuc,
        kind: r.loai,
        subject: r.mon,
        title: r.noi_dung || (r.loai === "online" ? "Lớp online" : "Lịch lặp lại"),
        goal: null,
        slug: null,
        status: null,
        owner: null,
        fromYesterday: false,
        yieldFor: null,
        note: null,
      });
    }

    const fromRow = (i: StoredItem, source: EntrySource): Entry => ({
      key: i.item_id,
      childId: child.id,
      source,
      start: i.bat_dau,
      end: i.ket_thuc,
      kind: i.loai,
      subject: i.mon,
      title: i.noi_dung,
      goal: goalText(i.dich),
      slug: slug(i.slug),
      status: i.trang_thai,
      owner: i.phu_trach,
      fromYesterday: i.carried_from !== null,
      yieldFor: null,
      note: null,
    });

    // Items moved from an earlier day ("dời") always show, first.
    for (const i of mine.filter((x) => x.carried_from !== null)) entries.push(fromRow(i, "plan"));

    if (useTemplate) {
      for (const t of file?.template ?? []) {
        if (t.child_id !== child.id || t.iso !== iso) continue;
        const key = templateKey(date, child.id, t.bat_dau);
        const ticked = byKey.get(key);
        entries.push({
          key,
          childId: child.id,
          source: "mau",
          start: t.bat_dau,
          end: t.ket_thuc,
          kind: t.loai,
          subject: t.mon,
          title: t.noi_dung,
          goal: goalText(t.dich),
          slug: slug(t.slug),
          status: ticked?.trang_thai ?? "chua",
          owner: t.phu_trach,
          fromYesterday: false,
          yieldFor: null,
          note: null,
        });
      }
    } else {
      for (const i of mine.filter((x) => x.carried_from === null)) entries.push(fromRow(i, "plan"));
    }

    // L6d: teacher homework → suggest the first yieldable slot still to come (a hint, never automatic).
    const homework = entries.find((e) => e.source === "bai");
    if (homework) {
      const candidate = entries
        .filter((e) => (e.source === "plan" || e.source === "mau") && e.status === "chua" && e.start && !NOT_YIELDABLE.has(e.kind))
        .filter((e) => {
          const row = byKey.get(e.key);
          const yieldable = row ? row.co_the_nhuong : (file?.template.find((t) => templateKey(date, child.id, t.bat_dau) === e.key)?.co_the_nhuong ?? false);
          return yieldable && (nowMinutes === null || timeToMinutes(e.end ?? "23:59") > nowMinutes);
        })
        .sort((a, b) => timeToMinutes(a.start ?? "00:00") - timeToMinutes(b.start ?? "00:00"))[0];
      if (candidate) candidate.yieldFor = homework.subject ?? "bài cô giao";
    }

    const rank = (e: Entry) => (e.fromYesterday ? 0 : e.source === "bai" ? 1 : 2);
    entries.sort((a, b) => rank(a) - rank(b) || timeToMinutes(a.start ?? "00:00") - timeToMinutes(b.start ?? "00:00"));

    let currentKey: string | null = null;
    let next: ChildDay["next"] = null;
    if (nowMinutes !== null) {
      const timed = entries.filter((e) => e.start && e.end && e.status !== "bo" && e.status !== "doi");
      currentKey = timed.find((e) => timeToMinutes(e.start!) <= nowMinutes && nowMinutes < timeToMinutes(e.end!))?.key ?? null;
      const upcoming = timed.filter((e) => timeToMinutes(e.start!) > nowMinutes).sort((a, b) => timeToMinutes(a.start!) - timeToMinutes(b.start!))[0];
      if (upcoming?.start) next = { start: upcoming.start, inMinutes: timeToMinutes(upcoming.start) - nowMinutes };
    }
    return { childId: child.id, name: child.name, entries, currentKey, next };
  });

  return { date, hasFile: file !== null, children, template, expiresInDays, englishLate };
}
