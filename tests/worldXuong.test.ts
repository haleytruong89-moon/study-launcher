import { describe, expect, it } from "vitest";
import { xuongDoneDays, type PlanMark } from "@/lib/world/xuong";

const row = (local_date: string, status: string, patch: Partial<PlanMark> = {}): PlanMark => ({ local_date, kind: "xuong", owner: "con", status, ...patch });

describe("xuongDoneDays — Xưởng rows of Lịch tối nay grow An's Học tập plant (16/12/2026)", () => {
  it("a day counts when every Xưởng row of hers is Xong", () => {
    expect(xuongDoneDays([row("2026-12-15", "xong"), row("2026-12-15", "xong"), row("2026-12-16", "xong"), row("2026-12-16", "dang")])).toEqual(["2026-12-15"]);
  });

  it("moved rows do not block the day; a day with only moved rows grows nothing", () => {
    expect(xuongDoneDays([row("2026-12-14", "xong"), row("2026-12-14", "doi"), row("2026-12-13", "doi")])).toEqual(["2026-12-14"]);
  });

  it("other kinds and the parent's rows are not hers to finish", () => {
    expect(xuongDoneDays([row("2026-12-12", "chua", { kind: "me" }), row("2026-12-12", "chua", { owner: "me" }), row("2026-12-12", "xong")])).toEqual(["2026-12-12"]);
    expect(xuongDoneDays([row("2026-12-11", "xong", { kind: "gia_su" })])).toEqual([]);
  });
});
