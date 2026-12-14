/**
 * Batch 3 (14/12/2026): a task template can be limited to a date range (task_templates.active_from /
 * active_until, SQL 0037), e.g. "Ôn thi" with a Xưởng review app from the 15th to the 20th. Outside the
 * range the template is simply not scheduled, so it turns itself off after the end date. Both ends are
 * inclusive local dates (Asia/Ho_Chi_Minh); null = no limit (every template before 0037).
 */

import { isoWeekday } from "../time";

export interface DatedTemplate {
  active: boolean;
  /** 1 = Monday ... 7 = Sunday */
  weekdays: readonly number[];
  activeFrom?: string | null;
  activeUntil?: string | null;
}

/** Whether `date` (YYYY-MM-DD) is inside the template's date range (no range = always). */
export function inDateRange(
  t: Pick<DatedTemplate, "activeFrom" | "activeUntil">,
  date: string,
): boolean {
  if (t.activeFrom && date < t.activeFrom) return false;
  if (t.activeUntil && date > t.activeUntil) return false;
  return true;
}

/** Whether the template is scheduled on `date`: active, on that weekday and inside its date range. */
export function templateOnDate(t: DatedTemplate, date: string): boolean {
  return (
    t.active && t.weekdays.includes(isoWeekday(date)) && inDateRange(t, date)
  );
}

/** True once the range has ended before `today` (shown as "đã hết hạn" to the parent). */
export function rangeEnded(
  t: Pick<DatedTemplate, "activeUntil">,
  today: string,
): boolean {
  return Boolean(t.activeUntil && t.activeUntil < today);
}

/** A task_templates row read with select("*"): its range columns as activeFrom / activeUntil (absent before SQL 0037). */
export function withDateRange<T extends object>(
  row: T & { active_from?: string | null; active_until?: string | null },
): T & { activeFrom: string | null; activeUntil: string | null } {
  return {
    ...row,
    activeFrom: row.active_from ?? null,
    activeUntil: row.active_until ?? null,
  };
}
