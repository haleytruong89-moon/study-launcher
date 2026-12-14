/**
 * "Duyệt" (parent UI audit, batch 2, 13/12/2026): photos the parents have not looked at yet join
 * the other things the children wait for. Only today and yesterday, so an old photo nobody marked
 * does not keep the red badge on forever; older days stay on "Ngày của con".
 */
import { addDays } from "@/lib/admin/dates";

/** How many days back (today included) the "Ảnh chờ xem" section and the badge reach. */
export const PHOTO_DAYS = 2;

/** First local date (YYYY-MM-DD) the section reads. */
export function photoSince(today: string): string {
  return addDays(today, -(PHOTO_DAYS - 1));
}

interface PhotoRun {
  local_date: string;
  done_at: string | null;
  proof_paths: string[] | null;
  parent_verdict: string | null;
}

/** A finished run with at least one photo and no Đạt / Chưa đạt yet, from `since` on. */
export function isWaitingPhoto(r: PhotoRun, since: string): boolean {
  return r.done_at !== null && (r.proof_paths?.length ?? 0) > 0 && r.parent_verdict === null && r.local_date >= since;
}

/** The day label beside the child's name: nothing for today, "hôm qua" for yesterday. */
export function photoDayLabel(day: string, today: string): string | null {
  if (day === today) return null;
  if (day === addDays(today, -1)) return "hôm qua";
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}
