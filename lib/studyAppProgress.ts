/**
 * Đồng bộ tiến độ ôn tập (H6a, SQL 0035, letter of Xưởng ôn tập 06/12/2026). A review app keeps its
 * progress as an append-only chain of events {id, ts, ...}; the Launcher stores a copy per person and
 * app so two devices merge by the union on id. Pure helpers only (no I/O): tests/studyAppProgress.test.ts.
 */

/** Same rule as the `study_app_progress_event_id_format` check of 0035. */
export const PROGRESS_EVENT_ID_RE = /^[a-z0-9]{1,40}$/;
/** At most this many events in one POST (the app sends in batches of a few). */
export const PROGRESS_MAX_EVENTS = 500;
/** At most this many bytes in one POST body. */
export const PROGRESS_MAX_BODY_BYTES = 256 * 1024;
/** At most this many bytes per event (its JSON), as the `study_app_progress_ev_size` check. */
export const PROGRESS_MAX_EVENT_BYTES = 2048;
/** Safety cap per person and app: a review pack is a few hundred answers, this only stops a broken app. */
export const PROGRESS_MAX_STORED = 5000;
/** Oldest accepted event time: 01/01/2025 00:00 UTC (a clock years off is refused). */
export const PROGRESS_MIN_TS = Date.UTC(2025, 0, 1);
/** Newest accepted event time: server time + 24 h (offline work sent later is still taken). */
export const PROGRESS_FUTURE_MS = 24 * 60 * 60 * 1000;

export interface ProgressEvent {
  id: string;
  ts: number;
  /** The whole event as the app sent it (id and ts included), returned as is by GET. */
  ev: Record<string, unknown>;
}

export type ParsedProgress =
  | { ok: true; events: ProgressEvent[]; dropped: number }
  | { ok: false; status: 400 | 413; error: string };

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** One event, or null when it breaks a rule (the event is dropped, not the batch). */
export function parseProgressEvent(raw: unknown, now: number): ProgressEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const ev = raw as Record<string, unknown>;
  const { id, ts } = ev;
  if (typeof id !== "string" || !PROGRESS_EVENT_ID_RE.test(id)) return null;
  if (typeof ts !== "number" || !Number.isSafeInteger(ts)) return null;
  if (ts < PROGRESS_MIN_TS || ts > now + PROGRESS_FUTURE_MS) return null;
  if (utf8Bytes(JSON.stringify(ev)) > PROGRESS_MAX_EVENT_BYTES) return null;
  return { id, ts, ev };
}

/**
 * The POST body {"events": [...]} as text. A body that is too big, not JSON or has no events array
 * is refused whole; inside it, each bad event is dropped alone. The same id twice in one batch
 * counts once (the first one).
 */
export function parseProgressBody(text: string, now: number): ParsedProgress {
  if (utf8Bytes(text) > PROGRESS_MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: `Gửi tối đa ${PROGRESS_MAX_BODY_BYTES / 1024} KB mỗi lần.` };
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, error: "Nội dung không phải JSON." };
  }
  const list = body && typeof body === "object" && !Array.isArray(body) ? (body as { events?: unknown }).events : undefined;
  if (!Array.isArray(list)) return { ok: false, status: 400, error: "Thiếu danh sách events." };
  if (list.length > PROGRESS_MAX_EVENTS) {
    return { ok: false, status: 413, error: `Gửi tối đa ${PROGRESS_MAX_EVENTS} sự kiện mỗi lần.` };
  }
  const seen = new Set<string>();
  const events: ProgressEvent[] = [];
  let dropped = 0;
  for (const raw of list) {
    const e = parseProgressEvent(raw, now);
    if (!e) {
      dropped += 1;
      continue;
    }
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    events.push(e);
  }
  return { ok: true, events, dropped };
}

/** GET answer: events sorted by time, then id (a stable order for the same ms). */
export function sortProgressEvents<T extends { ts: number; event_id: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.ts - b.ts || (a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0));
}
