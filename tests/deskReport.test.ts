import { describe, expect, it } from "vitest";
import { LATE_REPORT_HOURS, reportSchema, reportTiming } from "@/lib/desk/report";

const base = {
  source: "english",
  reportKey: "attempt-81f2",
  title: "Unit 5 · Reading",
  activeMinutes: 45,
  occurredAt: "2026-12-05T10:00:00+07:00",
};

describe("reportSchema", () => {
  it("accepts a report and fills the optional fields with null", () => {
    const r = reportSchema.parse(base);
    expect(r).toMatchObject({ workRef: null, subject: null, result: null, passed: null });
  });
  it("refuses more than 180 active minutes", () => {
    expect(reportSchema.safeParse({ ...base, activeMinutes: 181 }).success).toBe(false);
  });
  it("refuses sources that apps never report for (self, parent, school)", () => {
    for (const source of ["self", "parent", "school"]) {
      expect(reportSchema.safeParse({ ...base, source }).success).toBe(false);
    }
  });
  it("refuses a time without a time zone", () => {
    expect(reportSchema.safeParse({ ...base, occurredAt: "2026-12-05 10:00" }).success).toBe(false);
  });
});

describe("reportTiming", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  it("accepts a report up to 48 hours late", () => {
    expect(LATE_REPORT_HOURS).toBe(48);
    expect(reportTiming(hoursAgo(47), now)).toBe("ok");
    expect(reportTiming(hoursAgo(49), now)).toBe("too_late");
  });
  it("allows 5 minutes of clock difference, not more", () => {
    expect(reportTiming(new Date(now.getTime() + 3 * 60_000).toISOString(), now)).toBe("ok");
    expect(reportTiming(new Date(now.getTime() + 10 * 60_000).toISOString(), now)).toBe("future");
  });
});
