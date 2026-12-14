import { describe, expect, it } from "vitest";
import {
  homeworkAttention,
  rangeProgress,
  splitTemplates,
  weekLoad,
  xuongEndingSoon,
  type BoardTemplate,
} from "@/lib/parent/assignBoard";

const T = (id: string, p: Partial<BoardTemplate> = {}): BoardTemplate => ({
  id,
  child_id: "c1",
  part: "extra",
  title: id,
  subject: null,
  app_slot_id: null,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  min_minutes: null,
  deep_link: null,
  sort: 0,
  active: true,
  activeFrom: null,
  activeUntil: null,
  ...p,
});
const TODAY = "2026-12-14"; // Monday

describe("Giao bài theo con", () => {
  it("splits Xưởng assignments from weekly tasks and drops ended ones", () => {
    const xs = [
      T("x", {
        deep_link: "https://a.example/on-tap/hk1-toan-9",
        activeFrom: "2026-12-10",
        activeUntil: "2026-12-15",
      }),
      T("old", {
        deep_link: "https://a.example/on-tap/cu",
        activeUntil: "2026-12-13",
      }),
      T("w", { deep_link: "https://english.example/practice" }),
      T("off", { active: false }),
    ];
    const r = splitTemplates(xs, TODAY);
    expect(r.xuong.map((t) => t.id)).toEqual(["x"]);
    expect(r.weekly.map((t) => t.id)).toEqual(["w"]);
  });
  it("homework attention", () => {
    const h = (due: string, done: string | null = null) => ({
      id: "h",
      child_id: "c1",
      subject: "Toán",
      due_date: due,
      done_at: done,
    });
    expect(homeworkAttention(h("2026-12-12"), TODAY)).toEqual({
      label: "Trễ 2 ngày",
      tone: "late",
    });
    expect(homeworkAttention(h("2026-12-14"), TODAY)?.label).toBe(
      "Nộp hôm nay",
    );
    expect(homeworkAttention(h("2026-12-15"), TODAY)?.label).toBe("Nộp mai");
    expect(homeworkAttention(h("2026-12-16"), TODAY)).toBeNull();
    expect(
      homeworkAttention(h("2026-12-12", "2026-12-12T10:00:00Z"), TODAY),
    ).toBeNull();
  });
  it("Xưởng ending soon + progress", () => {
    const x = T("x", { activeFrom: "2026-12-10", activeUntil: "2026-12-15" });
    expect(xuongEndingSoon(x, TODAY)).toBe("Ôn hết hạn mai");
    expect(xuongEndingSoon({ ...x, activeUntil: "2026-12-14" }, TODAY)).toBe(
      "Ôn hết hạn hôm nay",
    );
    expect(
      xuongEndingSoon({ ...x, activeUntil: "2026-12-20" }, TODAY),
    ).toBeNull();
    expect(rangeProgress(x, TODAY)).toEqual({ left: "còn 2 ngày", pct: 83 });
    expect(
      rangeProgress(
        { ...x, activeFrom: "2026-12-16", activeUntil: "2026-12-20" },
        TODAY,
      )?.left,
    ).toBe("bắt đầu 16/12");
  });
  it("sums the minutes per day of this week, inside each range", () => {
    const load = weekLoad(
      [
        T("a", { weekdays: [1, 3], min_minutes: 30 }),
        T("b", { part: "skill", weekdays: [1] }),
        T("x", {
          activeFrom: "2026-12-16",
          activeUntil: "2026-12-17",
          min_minutes: 15,
        }),
      ],
      TODAY,
      { extra: 20, skill: 25 },
    );
    expect(load.map((d) => d.minutes)).toEqual([55, 0, 45, 15, 0, 0, 0]);
    expect(load[0]).toMatchObject({ label: "T2", today: true });
  });
});
