import { describe, expect, it } from "vitest";
import { SELF_REPORTS_PER_DAY, selfLine, selfReportSchema } from "@/lib/desk/selfReport";

const clientId = "6f1d2b8e-3c4a-4e5f-9a7b-1c2d3e4f5a6b";

describe("selfReportSchema", () => {
  it("accepts a report and trims the note", () => {
    expect(selfReportSchema.parse({ kind: "doc-sach", note: "  Truyện tranh ", minutes: 30, clientId })).toEqual({ kind: "doc-sach", note: "Truyện tranh", minutes: 30, clientId });
    expect(selfReportSchema.parse({ kind: "kiem-tra", minutes: 0, clientId }).note).toBe("");
  });
  it("refuses unknown kinds, more than 180 minutes, long notes and a bad id", () => {
    for (const bad of [
      { kind: "choi-game", minutes: 10, clientId },
      { kind: "doc-sach", minutes: 181, clientId },
      { kind: "doc-sach", minutes: 10, note: "x".repeat(81), clientId },
      { kind: "doc-sach", minutes: 10, clientId: "123" },
    ]) expect(selfReportSchema.safeParse(bad).success).toBe(false);
  });
});

describe("selfLine", () => {
  it("is Tự khai, logged once per form, on the Vietnam date", () => {
    const line = selfLine({ kind: "hoc-them", note: "Toán", minutes: 90, clientId }, new Date("2026-12-05T18:30:00Z"));
    expect(line).toEqual({
      source: "self", reportKey: `self:${clientId}`, workRef: null, title: "Học thêm ở trung tâm: Toán", subject: null,
      activeMinutes: 90, result: "Con tự ghi", provenance: "self", localDate: "2026-12-06", occurredAt: "2026-12-05T18:30:00.000Z",
    });
    expect(selfLine({ kind: "khac", note: "", minutes: 5, clientId }, new Date()).title).toBe("Khác");
    expect(SELF_REPORTS_PER_DAY).toBe(20);
  });
});
