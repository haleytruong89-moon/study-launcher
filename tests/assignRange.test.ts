import { describe, expect, it } from "vitest";
import { templateSchema } from "@/lib/admin/schemas";
import {
  inDateRange,
  rangeEnded,
  templateOnDate,
} from "@/lib/dayState/templateDates";
import {
  assignBody,
  assignProblem,
  defaultRange,
  rangeLabel,
  type AssignChoice,
} from "@/lib/parent/assignRange";

const CHILD = "00000000-0000-4000-8000-0000000000c1";
const choice: AssignChoice = {
  childId: CHILD,
  appTitle: "Toán 9 · Hệ phương trình",
  url: "https://launcher.example/on-tap/hk1-toan-9",
  from: "2026-12-15",
  until: "2026-12-20",
  weekdays: [3, 1, 2, 4, 5, 6, 7, 1],
  minutes: 20,
  exam: true,
};

describe("template date range", () => {
  const t = {
    active: true,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    activeFrom: "2026-12-15",
    activeUntil: "2026-12-20",
  };
  it("is inclusive at both ends", () => {
    expect(templateOnDate(t, "2026-12-14")).toBe(false);
    expect(templateOnDate(t, "2026-12-15")).toBe(true);
    expect(templateOnDate(t, "2026-12-20")).toBe(true);
    expect(templateOnDate(t, "2026-12-21")).toBe(false);
  });
  it("keeps the weekday and active rules", () => {
    expect(templateOnDate({ ...t, weekdays: [2] }, "2026-12-15")).toBe(true); // Tuesday
    expect(templateOnDate({ ...t, weekdays: [2] }, "2026-12-16")).toBe(false);
    expect(templateOnDate({ ...t, active: false }, "2026-12-16")).toBe(false);
  });
  it("no range = always (every template before SQL 0037)", () => {
    expect(inDateRange({}, "2030-01-01")).toBe(true);
    expect(templateOnDate({ active: true, weekdays: [2] }, "2026-12-15")).toBe(
      true,
    );
    expect(
      inDateRange(
        { activeFrom: "2026-12-15", activeUntil: null },
        "2027-06-01",
      ),
    ).toBe(true);
    expect(
      inDateRange(
        { activeFrom: null, activeUntil: "2026-12-20" },
        "2026-01-01",
      ),
    ).toBe(true);
  });
  it("rangeEnded only after the end date", () => {
    expect(rangeEnded(t, "2026-12-20")).toBe(false);
    expect(rangeEnded(t, "2026-12-21")).toBe(true);
    expect(rangeEnded({ activeUntil: null }, "2030-01-01")).toBe(false);
  });
});

describe("Giao cho con", () => {
  it("default range is one week from today", () => {
    expect(defaultRange("2026-12-14")).toEqual({
      from: "2026-12-14",
      until: "2026-12-20",
    });
  });
  it("labels the range", () => {
    expect(rangeLabel(null, null, "2026-12-14")).toBeNull();
    expect(rangeLabel("2026-12-15", "2026-12-20", "2026-12-16")).toBe(
      "15/12 → 20/12",
    );
    expect(rangeLabel("2026-12-15", "2026-12-20", "2026-12-14")).toBe(
      "15/12 → 20/12 · chưa bắt đầu",
    );
    expect(rangeLabel("2026-12-15", "2026-12-20", "2026-12-21")).toBe(
      "15/12 → 20/12 · đã hết hạn",
    );
    expect(rangeLabel("2026-12-15", "2026-12-15", "2026-12-15")).toBe(
      "chỉ 15/12",
    );
    expect(rangeLabel(null, "2026-12-20", "2026-12-15")).toBe("đến hết 20/12");
    expect(rangeLabel("2026-12-15", null, "2026-12-15")).toBe("từ 15/12");
  });
  it("checks the choice", () => {
    expect(assignProblem(choice, "2026-12-14")).toBeNull();
    expect(assignProblem({ ...choice, childId: "" }, "2026-12-14")).toBe(
      "Chọn con.",
    );
    expect(
      assignProblem({ ...choice, from: "2026-12-21" }, "2026-12-14"),
    ).toMatch(/trước ngày kết thúc/);
    expect(assignProblem(choice, "2026-12-21")).toMatch(/đã qua/);
    expect(assignProblem({ ...choice, weekdays: [] }, "2026-12-14")).toMatch(
      /thứ/,
    );
    expect(assignProblem({ ...choice, minutes: 300 }, "2026-12-14")).toMatch(
      /phút/,
    );
  });
  it("builds a bài bổ sung the server accepts", () => {
    const body = assignBody(choice);
    expect(body).toMatchObject({
      part: "extra",
      title: "Ôn thi · Toán 9 · Hệ phương trình",
      deepLink: choice.url,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      activeFrom: "2026-12-15",
      activeUntil: "2026-12-20",
    });
    const parsed = templateSchema.parse(body);
    expect(parsed.activeFrom).toBe("2026-12-15");
    expect(assignBody({ ...choice, exam: false }).title).toBe(
      "Toán 9 · Hệ phương trình",
    );
  });
  it("the server refuses a reversed range and accepts none", () => {
    expect(
      templateSchema.safeParse({
        ...assignBody(choice),
        activeFrom: "2026-12-21",
      }).success,
    ).toBe(false);
    expect(
      templateSchema.safeParse({
        ...assignBody(choice),
        activeFrom: "2026-12-32",
      }).success,
    ).toBe(false);
    const none = templateSchema.parse({
      ...assignBody(choice),
      activeFrom: null,
      activeUntil: undefined,
    });
    expect([none.activeFrom, none.activeUntil]).toEqual([null, null]);
  });
});
