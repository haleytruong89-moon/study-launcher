/**
 * 16/12/2026 (parent): in An's world, the Học tập plant also grows on a day when An finished her
 * Xưởng ôn tập rows of "Lịch tối nay" (the evening plan imported from Xưởng, SQL 0038): every
 * dated "xuong" row of hers that day is marked Xong (rows moved to another day do not count), and
 * at least one is. Week-template cells only have a row once marked, so on such a day the marked
 * ones decide. Display only: it never changes Phần 1 / Phần 2, the lock or free time. Pure.
 */
export interface PlanMark {
  local_date: string;
  kind: string;
  owner: string;
  status: string;
}

export function xuongDoneDays(rows: readonly PlanMark[]): string[] {
  const byDate = new Map<string, { xong: number; open: number }>();
  for (const r of rows) {
    if (r.kind !== "xuong" || r.owner !== "con" || r.status === "doi") continue;
    const d = byDate.get(r.local_date) ?? { xong: 0, open: 0 };
    if (r.status === "xong") d.xong += 1;
    else d.open += 1;
    byDate.set(r.local_date, d);
  }
  return [...byDate]
    .filter(([, d]) => d.xong > 0 && d.open === 0)
    .map(([date]) => date)
    .sort();
}
