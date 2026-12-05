import { describe, expect, it } from "vitest";
import { buildTrays, dueByTodayLeft } from "@/lib/desk/trays";
import type { WorkItem } from "@/lib/desk/types";

const KID = "c1";
const item = (p: Partial<WorkItem>): WorkItem => ({
  source: "english", externalId: Math.random().toString(36), childId: KID, title: "Bài",
  subject: null, dueOn: null, estMinutes: null, openUrl: null, status: "assigned", ...p,
});
const today = "2026-12-05";

describe("buildTrays", () => {
  it("makes one tray per source with open work, in desk order, and lists the empty sources", () => {
    const { trays, empty } = buildTrays([item({ source: "xuong" }), item({ source: "english" })], KID, today);
    expect(trays.map((t) => t.source)).toEqual(["english", "xuong"]);
    expect(empty).toEqual(["tutor", "school"]);
  });
  it("hides finished, cancelled and other children's work", () => {
    const { trays } = buildTrays(
      [item({ status: "submitted" }), item({ status: "graded" }), item({ status: "cancelled" }), item({ childId: "c2" }), item({ status: "in_progress", title: "Đang làm" })],
      KID, today,
    );
    expect(trays).toHaveLength(1);
    expect(trays[0]!.items.map((i) => i.title)).toEqual(["Đang làm"]);
  });
  it("puts late work first, then by due date, undated last", () => {
    const { trays } = buildTrays(
      [item({ title: "C", dueOn: null }), item({ title: "B", dueOn: "2026-12-07" }), item({ title: "A", dueOn: "2026-12-04" }), item({ title: "D", dueOn: "2026-12-06" })],
      KID, today,
    );
    expect(trays[0]!.items.map((i) => i.title)).toEqual(["A", "D", "B", "C"]);
    expect(trays[0]!.lateCount).toBe(1);
    expect(trays[0]!.items[0]!.late).toBe(true);
  });
});

describe("dueByTodayLeft", () => {
  it("counts open work due today or earlier (what 'xong việc phải làm' waits for)", () => {
    const { trays } = buildTrays(
      [item({ dueOn: "2026-12-04" }), item({ dueOn: today }), item({ dueOn: "2026-12-06" }), item({ dueOn: null })],
      KID, today,
    );
    expect(dueByTodayLeft(trays, today)).toBe(2);
  });
});
