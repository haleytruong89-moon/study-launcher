import { describe, expect, it } from "vitest";
import { daySummary, entryStatus, statusLabel, walletEligible } from "@/lib/desk/provenance";
import type { StudyLogEntry, StudyLogReview } from "@/lib/desk/types";

const day = "2026-12-05";
const line = (p: Partial<StudyLogEntry>): StudyLogEntry => ({
  id: Math.random().toString(36), childId: "c1", source: "english", reportKey: "k", workRef: null, title: "Bài",
  subject: null, activeMinutes: 30, result: null, passed: null, provenance: "app", localDate: day, occurredAt: `${day}T10:00:00Z`, ...p,
});
const review = (logId: string, decision: StudyLogReview["decision"], minute: number): StudyLogReview => ({
  logId, decision, createdAt: `${day}T12:${String(minute).padStart(2, "0")}:00Z`,
});

describe("entryStatus", () => {
  it("counts app and quiz lines, waits for a parent on parent and self lines", () => {
    expect(entryStatus(line({ provenance: "app" }), [])).toBe("counted");
    expect(entryStatus(line({ provenance: "quiz" }), [])).toBe("counted");
    expect(entryStatus(line({ provenance: "parent" }), [])).toBe("pending");
    expect(entryStatus(line({ provenance: "self" }), [])).toBe("pending");
  });
  it("lets the latest review win, also over an app line", () => {
    const l = line({ provenance: "app" });
    expect(entryStatus(l, [review(l.id, "confirmed", 1), review(l.id, "rejected", 2)])).toBe("rejected");
    expect(entryStatus(l, [review(l.id, "rejected", 2), review(l.id, "confirmed", 3)])).toBe("confirmed");
  });
});

describe("walletEligible", () => {
  it("only app and quiz lines that did not fail and were not rejected", () => {
    expect(walletEligible(line({ provenance: "app" }), "counted")).toBe(true);
    expect(walletEligible(line({ provenance: "app", passed: false }), "counted")).toBe(false);
    expect(walletEligible(line({ provenance: "quiz", passed: true }), "confirmed")).toBe(true);
    expect(walletEligible(line({ provenance: "app" }), "rejected")).toBe(false);
  });
  it("never self or parent lines, even confirmed (B7, N3)", () => {
    expect(walletEligible(line({ provenance: "self" }), "confirmed")).toBe(false);
    expect(walletEligible(line({ provenance: "parent" }), "confirmed")).toBe(false);
  });
});

describe("daySummary", () => {
  it("splits the day's minutes by who vouches for them", () => {
    const self = line({ provenance: "self", source: "self", activeMinutes: 60 });
    const selfOk = line({ provenance: "self", source: "self", activeMinutes: 20 });
    const photo = line({ provenance: "parent", source: "school", activeMinutes: 0 });
    const rejected = line({ provenance: "app", activeMinutes: 99 });
    const entries = [
      line({ provenance: "app", activeMinutes: 45 }), line({ provenance: "quiz", activeMinutes: 30 }),
      self, selfOk, photo, rejected,
      line({ provenance: "app", activeMinutes: 50, localDate: "2026-12-04" }), line({ provenance: "app", activeMinutes: 50, childId: "c2" }),
    ];
    const reviews = [review(selfOk.id, "confirmed", 1), review(rejected.id, "rejected", 2)];
    expect(daySummary(entries, reviews, "c1", day)).toEqual({ appMinutes: 75, parentMinutes: 20, selfMinutes: 60, pending: 2 });
  });
});

describe("statusLabel", () => {
  it("speaks Vietnamese for each state", () => {
    expect(statusLabel(line({ provenance: "app" }), "counted")).toBe("App ghi");
    expect(statusLabel(line({ provenance: "quiz" }), "counted")).toBe("Có kiểm tra");
    expect(statusLabel(line({ provenance: "self" }), "pending")).toBe("Chờ bố mẹ xem");
    expect(statusLabel(line({ provenance: "self" }), "confirmed")).toBe("Bố mẹ xác nhận");
    expect(statusLabel(line({ provenance: "app" }), "rejected")).toBe("Bố mẹ: chưa đúng");
  });
});
