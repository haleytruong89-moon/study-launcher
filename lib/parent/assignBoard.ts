/**
 * "Giao bài theo con" (audit 14/12/2026, prototype approved): PURE helpers for the per-child board.
 * Splits a child's task templates into Xưởng review assignments (link to /on-tap/) and weekly tasks,
 * finds what needs the parent's attention, and sums the minutes per day of the current week.
 */

import { templateOnDate } from "@/lib/dayState/templateDates";
import { addDays, weekStart } from "@/lib/time";

export interface BoardTemplate {
  id: string;
  child_id: string;
  part: "extra" | "skill";
  title: string;
  subject: string | null;
  app_slot_id: string | null;
  weekdays: number[];
  min_minutes: number | null;
  deep_link: string | null;
  sort: number;
  active: boolean;
  activeFrom: string | null;
  activeUntil: string | null;
}

export interface BoardHomework {
  id: string;
  child_id: string;
  subject: string;
  due_date: string;
  done_at: string | null;
}

const isXuong = (t: BoardTemplate) =>
  Boolean(t.deep_link && /\/on-tap\/[a-z0-9-]+\/?$/.test(t.deep_link));

/** Days between two local dates (b - a). */
export function daysBetweenDates(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000,
  );
}

/** A child's active templates: Xưởng assignments still running (not ended) and the weekly tasks. */
export function splitTemplates(
  templates: readonly BoardTemplate[],
  today: string,
): { xuong: BoardTemplate[]; weekly: BoardTemplate[] } {
  const live = templates.filter(
    (t) => t.active && !(t.activeUntil && t.activeUntil < today),
  );
  return {
    xuong: live.filter(isXuong),
    weekly: live.filter((t) => !isXuong(t)),
  };
}

/** Homework that needs the parent: overdue, due today or tomorrow (not done). */
export function homeworkAttention(
  h: BoardHomework,
  today: string,
): { label: string; tone: "late" | "wait" } | null {
  if (h.done_at) return null;
  const d = daysBetweenDates(today, h.due_date);
  if (d < 0) return { label: `Trễ ${-d} ngày`, tone: "late" };
  if (d === 0) return { label: "Nộp hôm nay", tone: "wait" };
  if (d === 1) return { label: "Nộp mai", tone: "wait" };
  return null;
}

/** A Xưởng assignment ending today or tomorrow. */
export function xuongEndingSoon(
  t: BoardTemplate,
  today: string,
): string | null {
  if (!t.activeUntil) return null;
  const d = daysBetweenDates(today, t.activeUntil);
  if (d === 0) return "Ôn hết hạn hôm nay";
  if (d === 1) return "Ôn hết hạn mai";
  return null;
}

/** "còn 3 ngày" and how much of the range has passed (0–100) for a Xưởng assignment. */
export function rangeProgress(
  t: BoardTemplate,
  today: string,
): { left: string; pct: number } | null {
  if (!t.activeUntil) return null;
  const from = t.activeFrom ?? today;
  const total = daysBetweenDates(from, t.activeUntil) + 1;
  const passed = Math.max(
    0,
    Math.min(total, daysBetweenDates(from, today) + 1),
  );
  const left = daysBetweenDates(today, t.activeUntil) + 1;
  return {
    left:
      from > today
        ? `bắt đầu ${from.slice(8, 10)}/${from.slice(5, 7)}`
        : `còn ${left} ngày`,
    pct: Math.round((passed / total) * 100),
  };
}

const DAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/** Minutes of templated work on each day of the current week (Monday first), with the default minutes. */
export function weekLoad(
  templates: readonly BoardTemplate[],
  today: string,
  defaults: { extra: number; skill: number },
): { label: string; date: string; minutes: number; today: boolean }[] {
  const monday = weekStart(today);
  return DAY.map((label, i) => {
    const date = addDays(monday, i);
    const minutes = templates
      .filter((t) => templateOnDate(t, date))
      .reduce(
        (sum, t) =>
          sum +
          (t.min_minutes ??
            (t.part === "extra" ? defaults.extra : defaults.skill)),
        0,
      );
    return { label, date, minutes, today: date === today };
  });
}
