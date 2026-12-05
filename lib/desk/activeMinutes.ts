import { MAX_ACTIVE_MINUTES } from "./report";

/**
 * Minutes the child was really working (spec §4.3, decision N1). A source app sends a ping each
 * minute while the work page is open, with the time of the child's last input. A minute counts
 * when the last input is at most 5 minutes old; several pings in one minute count once.
 * Server times only. PURE.
 */
export const IDLE_GRACE_MINUTES = 5;

export interface Ping {
  at: string;
  lastInputAt: string;
}

export function activeMinutes(pings: readonly Ping[], estMinutes: number | null = null): number {
  const minutes = new Set<number>();
  for (const p of pings) {
    const at = Date.parse(p.at);
    const last = Date.parse(p.lastInputAt);
    if (!Number.isFinite(at) || !Number.isFinite(last) || last > at) continue;
    if (at - last > IDLE_GRACE_MINUTES * 60_000) continue;
    minutes.add(Math.floor(at / 60_000));
  }
  const cap = estMinutes && estMinutes > 0 ? Math.min(MAX_ACTIVE_MINUTES, 2 * estMinutes) : MAX_ACTIVE_MINUTES;
  return Math.min(minutes.size, cap);
}
