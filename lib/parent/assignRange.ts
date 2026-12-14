/**
 * Đợt 3 (14/12/2026): "Giao cho con" a Xưởng review app for a date range. PURE helpers shared by the
 * App ôn tập page and Lịch việc mỗi tuần: default range, the request body (a bài bổ sung, title
 * "Ôn thi · <app>", link = the app's address) and the range label the parent sees.
 */

import { addDays } from "@/lib/time";
import { withExamPrefix } from "@/lib/today/taskName";

/** The default range offered: today and the next 6 days (one week). */
export const DEFAULT_RANGE_DAYS = 7;
export const DEFAULT_ASSIGN_MINUTES = 20;

export function defaultRange(today: string): { from: string; until: string } {
  return { from: today, until: addDays(today, DEFAULT_RANGE_DAYS - 1) };
}

const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "15/12 → 20/12", "từ 15/12", "đến hết 20/12"; with " · đã hết hạn" once past; null = no range. */
export function rangeLabel(
  from: string | null,
  until: string | null,
  today: string,
): string | null {
  if (!from && !until) return null;
  const text =
    from && until
      ? from === until
        ? `chỉ ${dm(from)}`
        : `${dm(from)} → ${dm(until)}`
      : from
        ? `từ ${dm(from)}`
        : `đến hết ${dm(until as string)}`;
  if (until && until < today) return `${text} · đã hết hạn`;
  if (from && from > today) return `${text} · chưa bắt đầu`;
  return text;
}

export interface AssignChoice {
  childId: string;
  appTitle: string;
  url: string;
  from: string;
  until: string;
  weekdays: number[];
  minutes: number;
  exam: boolean;
}

/** Why the choice cannot be sent (Vietnamese, shown to the parent), or null. */
export function assignProblem(c: AssignChoice, today: string): string | null {
  if (!c.childId) return "Chọn con.";
  if (!c.from || !c.until) return "Chọn ngày bắt đầu và ngày kết thúc.";
  if (c.from > c.until) return "Ngày bắt đầu phải trước ngày kết thúc.";
  if (c.until < today) return "Ngày kết thúc đã qua.";
  if (c.weekdays.length === 0) return "Chọn ít nhất 1 thứ trong tuần.";
  if (!Number.isInteger(c.minutes) || c.minutes < 0 || c.minutes > 240)
    return "Số phút từ 0 đến 240.";
  return null;
}

/** The POST /api/admin/templates body: a bài bổ sung (Phần 1) linked to the app, inside the range. */
export function assignBody(c: AssignChoice) {
  return {
    childId: c.childId,
    part: "extra" as const,
    title: withExamPrefix(c.appTitle.trim().slice(0, 100), c.exam),
    subject: null,
    appSlotId: null,
    weekdays: [...new Set(c.weekdays)].sort((a, b) => a - b),
    minMinutes: c.minutes,
    deepLink: c.url,
    sort: 0,
    active: true,
    activeFrom: c.from,
    activeUntil: c.until,
  };
}
