import { z } from "zod";

/**
 * A study report a source app sends to the Launcher (spec §4.2). Only apps report here:
 * "self" (the child's own notes), "parent" and "school" lines are written by the Launcher itself.
 */
export const LATE_REPORT_HOURS = 48;
export const MAX_ACTIVE_MINUTES = 180;
const FUTURE_SLACK_MS = 5 * 60_000;

export const reportSchema = z.object({
  source: z.enum(["english", "tutor", "xuong"]),
  reportKey: z.string().trim().min(1).max(120),
  workRef: z.string().trim().min(1).max(120).nullable().default(null),
  title: z.string().trim().min(1).max(160),
  subject: z.string().trim().min(1).max(40).nullable().default(null),
  activeMinutes: z.number().int().min(0).max(MAX_ACTIVE_MINUTES),
  result: z.string().trim().max(120).nullable().default(null),
  passed: z.boolean().nullable().default(null),
  occurredAt: z.iso.datetime({ offset: true }),
});
export type Report = z.infer<typeof reportSchema>;

/** Late reports (offline, retries) count for 48 hours; a time in the future is refused. */
export function reportTiming(occurredAt: string, now: Date): "ok" | "too_late" | "future" {
  const t = Date.parse(occurredAt);
  if (t > now.getTime() + FUTURE_SLACK_MS) return "future";
  if (now.getTime() - t > LATE_REPORT_HOURS * 3_600_000) return "too_late";
  return "ok";
}
