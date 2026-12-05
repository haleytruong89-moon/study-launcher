import type { Provenance, StudyLogEntry, StudyLogReview } from "./types";

/**
 * Who vouches for a study-log line (spec §4.4, §5). App and quiz lines count at once; parent and
 * self lines wait for a parent. A parent's latest review wins over any line. Only app and quiz
 * lines may reach the wallet (B7, N3). PURE.
 */
export type EntryStatus = "counted" | "pending" | "confirmed" | "rejected";

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  app: "App ghi",
  quiz: "Có kiểm tra",
  parent: "Bố mẹ xác nhận",
  self: "Tự khai",
};

const byApp = (p: Provenance) => p === "app" || p === "quiz";

export function entryStatus(entry: StudyLogEntry, reviews: readonly StudyLogReview[]): EntryStatus {
  let latest: StudyLogReview | null = null;
  for (const r of reviews) if (r.logId === entry.id && (!latest || r.createdAt > latest.createdAt)) latest = r;
  if (latest) return latest.decision === "rejected" ? "rejected" : "confirmed";
  return byApp(entry.provenance) ? "counted" : "pending";
}

export function walletEligible(entry: StudyLogEntry, status: EntryStatus): boolean {
  return byApp(entry.provenance) && entry.passed !== false && (status === "counted" || status === "confirmed");
}

export interface DaySummary {
  appMinutes: number;
  parentMinutes: number;
  selfMinutes: number;
  pending: number;
}

export function daySummary(entries: readonly StudyLogEntry[], reviews: readonly StudyLogReview[], childId: string, localDate: string): DaySummary {
  const s: DaySummary = { appMinutes: 0, parentMinutes: 0, selfMinutes: 0, pending: 0 };
  for (const e of entries) {
    if (e.childId !== childId || e.localDate !== localDate) continue;
    const st = entryStatus(e, reviews);
    if (st === "rejected") continue;
    if (byApp(e.provenance)) s.appMinutes += e.activeMinutes;
    else if (st === "confirmed") s.parentMinutes += e.activeMinutes;
    else {
      s.pending += 1;
      if (e.provenance === "self") s.selfMinutes += e.activeMinutes;
    }
  }
  return s;
}

export function statusLabel(entry: StudyLogEntry, status: EntryStatus): string {
  if (status === "rejected") return "Bố mẹ: chưa đúng";
  if (status === "pending") return "Chờ bố mẹ xem";
  if (status === "confirmed" && !byApp(entry.provenance)) return PROVENANCE_LABEL.parent;
  return PROVENANCE_LABEL[entry.provenance];
}
