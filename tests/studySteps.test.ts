import { describe, expect, it } from "vitest";
import type { DayState } from "@/lib/dayState";
import type { PrepView } from "@/lib/schedule/prep";
import { studySteps } from "@/lib/today/studySteps";

const day = (p1: [number, number, boolean], p2: [number, number, boolean], freeStarted = false) =>
  ({
    part1: { done: p1[0], total: p1[1], complete: p1[2] },
    part2: { done: p2[0], total: p2[1], complete: p2[2] },
    free: { startedAt: freeStarted ? "2026-12-15T13:00:00Z" : null },
  }) as unknown as DayState;

const prep = (ticked: string[]): PrepView => ({
  date: "2026-12-16",
  items: [
    { key: "books", title: "Sách vở 3 môn", text: "Toán · Văn · Anh", auto: false, done: ticked.includes("books") },
    { key: "uniform", title: "Đồng phục", text: "Áo thể dục", auto: false, done: ticked.includes("uniform") },
    { key: "hw:x", title: "Làm xong Toán", text: "", auto: true, done: false },
  ],
  ticked,
  doneAt: null,
});

describe("studySteps — Góc học tập ① ② ③ (15/12/2026)", () => {
  it("while working: ① now, ② and ③ wait; ② has no count before the checklist arrives", () => {
    const steps = studySteps(day([1, 3, false], [2, 2, true]), { hasSchool: true, prep: null });
    expect(steps.map((s) => [s.key, s.state, s.count])).toEqual([
      ["work", "now", "3/5"],
      ["prep", "wait", ""],
      ["free", "wait", ""],
    ]);
  });

  it("day complete: ① done, ② now with ticks counted (auto rows not counted), ③ now", () => {
    const steps = studySteps(day([3, 3, true], [2, 2, true]), { hasSchool: true, prep: prep(["books"]) });
    expect(steps.map((s) => [s.key, s.state, s.count])).toEqual([
      ["work", "done", "5/5"],
      ["prep", "now", "1/2"],
      ["free", "now", ""],
    ]);
  });

  it("free time does not wait for the bag: ③ is open even with ② unticked", () => {
    const steps = studySteps(day([3, 3, true], [2, 2, true]), { hasSchool: true, prep: prep([]) });
    expect(steps.find((s) => s.key === "free")?.state).toBe("now");
  });

  it("packed and playing: every step done", () => {
    const steps = studySteps(day([3, 3, true], [2, 2, true], true), { hasSchool: true, prep: prep(["books", "uniform"]) });
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "done"]);
  });

  it("no timetable, or an empty checklist: no step ②", () => {
    expect(studySteps(day([0, 1, false], [0, 0, true]), { hasSchool: false, prep: null }).map((s) => s.key)).toEqual(["work", "free"]);
    expect(studySteps(day([0, 1, false], [0, 0, true]), { hasSchool: true, prep: { ...prep([]), items: [] } }).map((s) => s.key)).toEqual(["work", "free"]);
  });
});
