import { daySummary, entryStatus, statusLabel, type DaySummary } from "@/lib/desk/provenance";
import type { LogSource, Provenance, StudyLogEntry, StudyLogReview } from "@/lib/desk/types";

/**
 * "Nhật ký học" (H2c, spec §5): one section per child for a day — the summary by who vouches
 * for the minutes, and each line with its label. PURE: the page reads, this shapes.
 */
export const SOURCE_NAME: Record<LogSource, string> = {
  english: "English OS",
  tutor: "Gia sư AI Toán",
  xuong: "Xưởng ôn tập",
  school: "Bài trên lớp",
  parent: "Việc bố mẹ giao",
  self: "Con tự ghi",
};

export interface DbLine {
  id: string;
  child_id: string;
  source: string;
  report_key: string;
  work_ref: string | null;
  title: string;
  subject: string | null;
  active_minutes: number;
  result: string | null;
  passed: boolean | null;
  provenance: string;
  local_date: string;
  occurred_at: string;
}
export interface DbReview {
  log_id: string;
  decision: string;
  created_at: string;
}

export const toEntry = (r: DbLine): StudyLogEntry => ({
  id: r.id,
  childId: r.child_id,
  source: r.source as LogSource,
  reportKey: r.report_key,
  workRef: r.work_ref,
  title: r.title,
  subject: r.subject,
  activeMinutes: r.active_minutes,
  result: r.result,
  passed: r.passed,
  provenance: r.provenance as Provenance,
  localDate: r.local_date,
  occurredAt: r.occurred_at,
});
export const toReview = (r: DbReview): StudyLogReview => ({
  logId: r.log_id,
  decision: r.decision === "rejected" ? "rejected" : "confirmed",
  createdAt: r.created_at,
});

export interface StudyRow {
  id: string;
  time: string; // HH:MM, Vietnam
  title: string;
  source: string;
  minutes: number;
  result: string | null;
  label: string;
  tone: "ok" | "wait" | "no";
  pending: boolean;
}
export interface ChildStudyDay {
  childId: string;
  name: string;
  color: string | null;
  summary: DaySummary;
  rows: StudyRow[];
}

const vnTime = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(11, 16);

export function studyLogDay(
  children: readonly { id: string; display_name: string; color: string | null }[],
  entries: readonly StudyLogEntry[],
  reviews: readonly StudyLogReview[],
  date: string,
): ChildStudyDay[] {
  return children.map((c) => {
    const rows = entries
      .filter((e) => e.childId === c.id && e.localDate === date)
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0))
      .map((e): StudyRow => {
        const st = entryStatus(e, reviews);
        return {
          id: e.id,
          time: vnTime(e.occurredAt),
          title: e.title,
          source: SOURCE_NAME[e.source] ?? e.source,
          minutes: e.activeMinutes,
          result: e.result,
          label: statusLabel(e, st),
          tone: st === "rejected" ? "no" : st === "pending" ? "wait" : "ok",
          pending: st === "pending",
        };
      });
    return { childId: c.id, name: c.display_name, color: c.color, summary: daySummary(entries, reviews, c.id, date), rows };
  });
}

/** The child's own notes ("Con tự ghi") still waiting for a parent, oldest first. */
export function pendingOwnNotes(entries: readonly StudyLogEntry[], reviews: readonly StudyLogReview[], limit = 5): StudyLogEntry[] {
  return entries
    .filter((e) => e.source === "self" && entryStatus(e, reviews) === "pending")
    .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
    .slice(0, limit);
}

/** `?ngay=YYYY-MM-DD`: a real date not after today; anything else is today. */
export function parseDay(raw: string | undefined, today: string): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return today;
  return raw > today ? today : raw;
}
