import { z } from "zod";
import { localDate } from "@/lib/time";
import type { LogLine } from "./runLine";

/**
 * "Tự ghi việc ngoài app" (spec §4.4, decisions N2, N3): study the Launcher cannot see (a class
 * at a tutoring centre, a paper book, a test mark). Logged as Tự khai, waits for a parent, never
 * reaches the wallet. A resent form is logged once (clientId). PURE.
 */
export const SELF_KINDS = {
  "hoc-them": "Học thêm ở trung tâm",
  "doc-sach": "Đọc sách",
  "kiem-tra": "Điểm bài kiểm tra",
  khac: "Khác",
} as const;

export const SELF_REPORTS_PER_DAY = 20;

export const selfReportSchema = z.object({
  kind: z.enum(["hoc-them", "doc-sach", "kiem-tra", "khac"]),
  note: z.string().trim().max(80).default(""),
  minutes: z.number().int().min(0).max(180),
  clientId: z.uuid(),
});
export type SelfReport = z.infer<typeof selfReportSchema>;

export function selfLine(r: SelfReport, now: Date): LogLine {
  const label = SELF_KINDS[r.kind];
  return {
    source: "self",
    reportKey: `self:${r.clientId}`,
    workRef: null,
    title: r.note ? `${label}: ${r.note}` : label,
    subject: null,
    activeMinutes: r.minutes,
    result: "Con tự ghi",
    provenance: "self",
    localDate: localDate(now),
    occurredAt: now.toISOString(),
  };
}
