import { describe, expect, it } from "vitest";
import { homeworkTitle, reviewFor, runLine, type RunFacts } from "@/lib/desk/runLine";

const run = (p: Partial<RunFacts>): RunFacts => ({
  id: "r1", source: "template", localDate: "2026-12-05", startedAt: "2026-12-05T09:00:00Z", doneAt: "2026-12-05T09:25:40Z",
  confirmedBy: null, title: "Nghe tiếng Anh", subject: "English", workRef: "template:t1", ...p,
});

describe("runLine", () => {
  it("logs a timed Launcher task as Tự khai with whole server minutes (1A)", () => {
    expect(runLine(run({}))).toEqual({
      source: "parent", reportKey: "run:r1", workRef: "template:t1", title: "Nghe tiếng Anh", subject: "English",
      activeMinutes: 25, result: "Con bấm Xong", provenance: "self", localDate: "2026-12-05", occurredAt: "2026-12-05T09:25:40Z",
    });
  });
  it("logs homework as bài trên lớp waiting for a parent", () => {
    const l = runLine(run({ source: "homework", workRef: "homework:h1" }));
    expect([l.source, l.provenance, l.result]).toEqual(["school", "parent", "Đã nộp ảnh"]);
    expect(runLine(run({ source: "homework", confirmedBy: "p1" })).result).toBe("Bố mẹ xem vở");
  });
  it("gives 0 minutes without a start, and at most 180", () => {
    expect(runLine(run({ startedAt: null })).activeMinutes).toBe(0);
    expect(runLine(run({ startedAt: "2026-12-05T09:30:00Z" })).activeMinutes).toBe(0);
    expect(runLine(run({ startedAt: "2026-12-05T01:00:00Z" })).activeMinutes).toBe(180);
  });
  it("keeps titles and subjects within the table's limits", () => {
    expect(runLine(run({ title: "x".repeat(200) })).title).toHaveLength(160);
    expect(runLine(run({ title: "  " })).title).toBe("Việc không tên");
    expect(runLine(run({ subject: "  " })).subject).toBeNull();
  });
});

describe("reviewFor", () => {
  it("turns a verdict into a review; clearing adds none", () => {
    expect([reviewFor("ok"), reviewFor("not_ok"), reviewFor(null)]).toEqual(["confirmed", "rejected", null]);
  });
});

describe("homeworkTitle", () => {
  it("is the subject, with the note when there is one", () => {
    expect(homeworkTitle("Văn", null)).toBe("Văn");
    expect(homeworkTitle("Toán ", " Bài 12 trang 34 ")).toBe("Toán · Bài 12 trang 34");
  });
});
