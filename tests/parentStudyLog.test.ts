import { describe, expect, it } from "vitest";
import { parseDay, pendingOwnNotes, studyLogDay, toEntry, toReview, type DbLine } from "@/lib/parent/studyLog";

const day = "2026-12-05";
const db = (p: Partial<DbLine>): DbLine => ({
  id: Math.random().toString(36).slice(2), child_id: "c1", source: "english", report_key: "k", work_ref: null, title: "Bài",
  subject: null, active_minutes: 30, result: null, passed: null, provenance: "app", local_date: day, occurred_at: `${day}T09:00:00Z`, ...p,
});
const kids = [
  { id: "c1", display_name: "Nguyên", color: "#2F5D9E" },
  { id: "c2", display_name: "An", color: "#B85A1C" },
];

describe("studyLogDay", () => {
  it("gives each child the day's summary and labelled rows in time order", () => {
    const self = db({ source: "self", provenance: "self", title: "Học thêm ở trung tâm: Toán", active_minutes: 90, occurred_at: `${day}T11:00:00Z` });
    const timed = db({ source: "parent", provenance: "self", title: "Nghe tiếng Anh", active_minutes: 25, occurred_at: `${day}T10:00:00Z` });
    const app = db({ title: "Unit 5 · Reading", active_minutes: 45, result: "Đã nộp" });
    const lines = [self, timed, app, db({ child_id: "c1", local_date: "2026-12-04" })].map(toEntry);
    const reviews = [toReview({ log_id: timed.id, decision: "confirmed", created_at: `${day}T13:00:00Z` })];
    const [nguyen, an] = studyLogDay(kids, lines, reviews, day);
    expect(nguyen!.summary).toEqual({ appMinutes: 45, parentMinutes: 25, selfMinutes: 90, pending: 1 });
    expect(nguyen!.rows.map((r) => [r.title, r.source, r.label, r.pending])).toEqual([
      ["Unit 5 · Reading", "English OS", "App ghi", false],
      ["Nghe tiếng Anh", "Việc bố mẹ giao", "Bố mẹ xác nhận", false],
      ["Học thêm ở trung tâm: Toán", "Con tự ghi", "Chờ bố mẹ xem", true],
    ]);
    expect(nguyen!.rows[0]).toMatchObject({ time: "16:00", minutes: 45, result: "Đã nộp", tone: "ok" });
    expect(an!.rows).toEqual([]);
  });
  it("marks a rejected line", () => {
    const l = db({});
    const [n] = studyLogDay(kids, [toEntry(l)], [toReview({ log_id: l.id, decision: "rejected", created_at: `${day}T12:00:00Z` })], day);
    expect(n!.rows[0]).toMatchObject({ label: "Bố mẹ: chưa đúng", tone: "no", pending: false });
  });
});

describe("pendingOwnNotes", () => {
  it("lists only the child's own notes still waiting, oldest first, at most 5", () => {
    const notes = Array.from({ length: 7 }, (_, i) => db({ source: "self", provenance: "self", occurred_at: `${day}T0${i}:00:00Z`, title: `n${i}` }));
    const confirmed = notes[0]!;
    const entries = [...notes, db({ source: "parent", provenance: "self" })].map(toEntry);
    const list = pendingOwnNotes(entries, [toReview({ log_id: confirmed.id, decision: "confirmed", created_at: `${day}T12:00:00Z` })]);
    expect(list.map((e) => e.title)).toEqual(["n1", "n2", "n3", "n4", "n5"]);
  });
});

describe("parseDay", () => {
  it("accepts a past or today's date, else today", () => {
    expect(parseDay("2026-12-01", day)).toBe("2026-12-01");
    expect(parseDay(undefined, day)).toBe(day);
    expect(parseDay("2026-12-06", day)).toBe(day);
    expect(parseDay("2026-02-30", day)).toBe(day);
    expect(parseDay("hôm qua", day)).toBe(day);
  });
});
