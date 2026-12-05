import { describe, expect, it } from "vitest";
import {
  PROGRESS_FUTURE_MS,
  PROGRESS_MAX_EVENTS,
  PROGRESS_MIN_TS,
  parseProgressBody,
  parseProgressEvent,
  sortProgressEvents,
} from "@/lib/studyAppProgress";

const NOW = Date.UTC(2026, 11, 6, 3, 0, 0);
const ev = (id: string, ts = NOW - 1000, extra: Record<string, unknown> = {}) => ({ id, ts, ...extra });
const body = (events: unknown) => JSON.stringify({ events });

describe("parseProgressEvent", () => {
  it("keeps a good event whole (id, ts and the other fields)", () => {
    expect(parseProgressEvent(ev("a1", NOW, { q: "c3", ok: true }), NOW)).toEqual({ id: "a1", ts: NOW, ev: { id: "a1", ts: NOW, q: "c3", ok: true } });
  });
  it("refuses a bad id", () => {
    for (const id of ["", "A1", "a-1", "a".repeat(41), 12, null]) expect(parseProgressEvent({ id, ts: NOW }, NOW)).toBeNull();
    expect(parseProgressEvent(ev("a".repeat(40)), NOW)).not.toBeNull();
  });
  it("takes times from 01/01/2025 to server time + 24 h", () => {
    expect(parseProgressEvent(ev("a", PROGRESS_MIN_TS), NOW)).not.toBeNull();
    expect(parseProgressEvent(ev("a", PROGRESS_MIN_TS - 1), NOW)).toBeNull();
    expect(parseProgressEvent(ev("a", NOW + PROGRESS_FUTURE_MS), NOW)).not.toBeNull();
    expect(parseProgressEvent(ev("a", NOW + PROGRESS_FUTURE_MS + 1), NOW)).toBeNull();
    expect(parseProgressEvent(ev("a", 1.5 + NOW), NOW)).toBeNull();
    expect(parseProgressEvent({ id: "a", ts: String(NOW) }, NOW)).toBeNull();
  });
  it("refuses an event over 2 KB or not an object", () => {
    expect(parseProgressEvent(ev("a", NOW, { x: "y".repeat(2100) }), NOW)).toBeNull();
    expect(parseProgressEvent(ev("a", NOW, { x: "y".repeat(1900) }), NOW)).not.toBeNull();
    // Vietnamese letters count in UTF-8 bytes, not characters.
    expect(parseProgressEvent(ev("a", NOW, { x: "ữ".repeat(700) }), NOW)).toBeNull();
    expect(parseProgressEvent([1], NOW)).toBeNull();
    expect(parseProgressEvent("a", NOW)).toBeNull();
  });
});

describe("parseProgressBody", () => {
  it("drops bad events one by one, not the batch", () => {
    const r = parseProgressBody(body([ev("a"), { id: "BAD", ts: NOW }, ev("b"), { id: "c" }]), NOW);
    expect(r).toEqual({ ok: true, events: [expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "b" })], dropped: 2 });
  });
  it("counts the same id twice in one batch once", () => {
    const r = parseProgressBody(body([ev("a", NOW - 5, { n: 1 }), ev("a", NOW - 1, { n: 2 })]), NOW);
    expect(r.ok && r.events.map((e) => e.ev.n)).toEqual([1]);
  });
  it("takes an empty list", () => {
    expect(parseProgressBody(body([]), NOW)).toEqual({ ok: true, events: [], dropped: 0 });
  });
  it("refuses a body that is not JSON or has no events array (400)", () => {
    for (const t of ["", "{", "[]", "null", JSON.stringify({ events: {} }), JSON.stringify({ e: [] })]) {
      expect(parseProgressBody(t, NOW)).toMatchObject({ ok: false, status: 400 });
    }
  });
  it("refuses more than 500 events or more than 256 KB (413)", () => {
    const many = Array.from({ length: PROGRESS_MAX_EVENTS + 1 }, (_, i) => ev(`e${i}`));
    expect(parseProgressBody(body(many), NOW)).toMatchObject({ ok: false, status: 413 });
    expect(parseProgressBody(body(many.slice(0, PROGRESS_MAX_EVENTS)), NOW)).toMatchObject({ ok: true });
    const big = Array.from({ length: 200 }, (_, i) => ev(`e${i}`, NOW, { x: "y".repeat(1500) }));
    expect(parseProgressBody(body(big), NOW)).toMatchObject({ ok: false, status: 413 });
  });
});

describe("sortProgressEvents", () => {
  it("sorts by time, then id", () => {
    const rows = [
      { ts: 3, event_id: "a" },
      { ts: 1, event_id: "z" },
      { ts: 1, event_id: "b" },
    ];
    expect(sortProgressEvents(rows).map((r) => r.event_id)).toEqual(["b", "z", "a"]);
  });
});
