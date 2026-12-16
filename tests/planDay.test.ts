import { describe, expect, it } from "vitest";
import { childDay, endingSoon, isTemplateItem, newestPatterns, nowView, templateItemId, templateNote, yieldHints, type PlanItemRow, type PlanPatternRow, type PlanStatus } from "@/lib/plan/day";
import type { ExtraClass } from "@/lib/schedule/rules";

// 2026-12-18 is a Friday (weekday 5); 2026-12-19 a Saturday (6).
const DATE = "2026-12-18";
const C = "child-a";

const item = (patch: Partial<PlanItemRow>): PlanItemRow => ({
  id: "i1",
  item_id: `file-${patch.id ?? "i1"}`,
  can_yield: false,
  child_id: C,
  local_date: DATE,
  shift: 1,
  starts: "19:30:00",
  ends: "20:10:00",
  kind: "me",
  subject: "Toán",
  content: "Mẹ kèm Toán",
  goal: { text: "Đúng 4/5" },
  slug: null,
  owner: "me",
  status: "chua",
  ...patch,
});
const pattern = (patch: Partial<PlanPatternRow>): PlanPatternRow => ({
  import_id: "imp1",
  child_id: C,
  pattern: "week",
  weekday: 5,
  shift: 1,
  starts: "19:30:00",
  ends: "20:10:00",
  kind: "xuong",
  subject: null,
  content: "Gói gần nhất",
  goal: { questions: 15 },
  slug: null,
  owner: "con",
  can_yield: false,
  valid_from: null,
  valid_until: null,
  created_at: "2026-12-14T10:00:00Z",
  ...patch,
});
const extra = (patch: Partial<ExtraClass>): ExtraClass => ({
  id: "e1",
  childId: C,
  subject: "Toán",
  sessions: [{ day: 5, start: "17:30", end: "19:00" }],
  place: "home",
  bring: "",
  note: "",
  appSlotId: null,
  active: true,
  ...patch,
});
const base = { childId: C, date: DATE, items: [], deferred: [], patterns: [], extras: [], homework: [], fallbackSlug: null };

describe("childDay", () => {
  it("dated items, sorted by time, with goal text and counts", () => {
    const d = childDay({
      ...base,
      items: [item({ id: "b", shift: 2, starts: "20:10", ends: "20:50", kind: "xuong", owner: "con", goal: { questions: 20 }, status: "xong" }), item({ id: "a" })],
    });
    expect(d.rows.map((r) => [r.itemId, r.starts, r.goal])).toEqual([
      ["a", "19:30", "Đúng 4/5"],
      ["b", "20:10", "Làm đủ 20 câu"],
    ]);
    expect([d.done, d.tracked, d.usingTemplate]).toEqual([1, 2, false]);
  });

  it("an extra class shows once: a gia_su item at the same time is dropped (L6)", () => {
    const d = childDay({ ...base, items: [item({ id: "g", kind: "gia_su", starts: "17:30", ends: "19:00" }), item({})], extras: [extra({})] });
    expect(d.rows.map((r) => r.source)).toEqual(["extra", "item"]);
  });

  it("a repeat row applies on its weekday and dates, and not over an extra class", () => {
    const repeats = [
      pattern({ pattern: "repeat", kind: "online", starts: "20:30", ends: "22:00", content: "Online Anh" }),
      pattern({ pattern: "repeat", kind: "online", weekday: 2, starts: "20:30", ends: "22:00" }),
      pattern({ pattern: "repeat", kind: "online", starts: "20:00", ends: "21:00", valid_until: "2026-12-17" }),
      pattern({ pattern: "repeat", kind: "gia_su", starts: "17:30", ends: "19:00" }),
    ];
    const d = childDay({ ...base, items: [item({})], patterns: repeats, extras: [extra({})] });
    expect(d.rows.map((r) => `${r.source} ${r.starts}`)).toEqual(["extra 17:30", "item 19:30", "repeat 20:30"]);
  });

  it("no dated item: the newest week template of the weekday, a xuong row opens the fallback app (L6b)", () => {
    const old = pattern({ import_id: "old", created_at: "2026-12-01T00:00:00Z", content: "Cũ" });
    const fresh = pattern({ import_id: "new", content: "Mới" });
    const d = childDay({ ...base, patterns: [old, fresh, pattern({ import_id: "new", weekday: 1 })], fallbackSlug: "pack-near" });
    expect(d.usingTemplate).toBe(true);
    expect(d.rows).toHaveLength(1);
    expect(d.rows[0]).toMatchObject({ content: "Mới", slug: "pack-near", itemId: null, status: null, goal: "Làm đủ 15 câu" });
  });

  it("homework due today or tomorrow comes on top; English + an English class tomorrow says so (L6d, L6e)", () => {
    const d = childDay({
      ...base,
      extras: [extra({ subject: "Tiếng Anh", sessions: [{ day: 6, start: "09:00", end: "10:30" }] })],
      homework: [
        { id: "h2", child_id: C, subject: "Tiếng Anh", due_date: "2026-12-19", note: null },
        { id: "h1", child_id: C, subject: "Văn", due_date: DATE, note: "Soạn bài" },
        { id: "h3", child_id: C, subject: "Sử", due_date: "2026-12-22", note: null },
        { id: "h4", child_id: "other", subject: "Văn", due_date: DATE, note: null },
      ],
    });
    expect(d.top.map((t) => [t.tag, t.meta, t.text])).toEqual([
      ["Bài cô giao", "Văn · hạn hôm nay", "Soạn bài"],
      ["Bài cô giao", "Tiếng Anh · hạn mai", "Làm bài tiếng Anh cô giao, mai có buổi học"],
    ]);
  });

  it("items moved (dời) from earlier days show on top until marked, within 14 days", () => {
    const d = childDay({
      ...base,
      deferred: [
        item({ id: "d1", local_date: "2026-12-17", status: "doi", content: "Gói Anh" }),
        item({ id: "d2", local_date: "2026-12-01", status: "doi" }),
        item({ id: "d3", local_date: "2026-12-17", status: "xong" }),
      ],
    });
    expect(d.top).toHaveLength(1);
    expect(d.top[0]).toMatchObject({ tag: "Từ hôm trước", meta: "Dời từ 17/12 · Mẹ kèm · Toán", itemId: "d1" });
  });
});

describe("nowView / notes", () => {
  it("finds what is happening now per child and the next start", () => {
    const a = childDay({ ...base, items: [item({ id: "a1" }), item({ id: "a2", shift: 2, starts: "20:10", ends: "20:50" })] });
    const b = childDay({ ...base, childId: "child-b", items: [item({ id: "b1", child_id: "child-b", kind: "xuong" })] });
    const v = nowView([a, b], 19 * 60 + 35);
    expect(v.current.get(C)?.itemId).toBe("a1");
    expect(v.current.get("child-b")?.itemId).toBe("b1");
    expect(v.shift).toBe(1);
    expect(v.next).toMatchObject({ inMinutes: 35, childId: C });
    expect(nowView([a, b], 23 * 60).next).toBeNull();
  });

  it("endingSoon from 2 days before the last date (L6c)", () => {
    expect(endingSoon("2026-12-24", "2026-12-21")).toBeNull();
    expect(endingSoon("2026-12-24", "2026-12-22")).toContain("còn 2 ngày");
    expect(endingSoon("2026-12-24", "2026-12-24")).toContain("hết hôm nay");
    expect(endingSoon("2026-12-24", "2026-12-25")).toBeNull();
  });

  it("templateNote names the day after the last dated item", () => {
    expect(templateNote("2026-12-24", "2026-12-25")).toBe("Đang dùng lịch mẫu, lịch chi tiết hết hạn từ 25/12.");
    expect(templateNote(null, "2026-12-25")).toContain("chưa có lịch chi tiết");
  });

  it("newestPatterns keeps one import per kind", () => {
    const rows = [pattern({ import_id: "a", created_at: "2026-12-01" }), pattern({ import_id: "b", created_at: "2026-12-10" }), pattern({ import_id: "c", pattern: "repeat", created_at: "2026-12-12" })];
    expect(newestPatterns(rows, "week").map((r) => r.import_id)).toEqual(["b"]);
    expect(newestPatterns(rows, "repeat").map((r) => r.import_id)).toEqual(["c"]);
  });
});

describe("P2: template cells, yield hints, English alert", () => {
  it("a saved template cell replaces its cell and keeps the template (not a 'real' day)", () => {
    const saved = item({ id: "s1", item_id: templateItemId(DATE, C, "19:30"), kind: "xuong", owner: "con", status: "xong" });
    const d = childDay({ ...base, items: [saved], patterns: [pattern({}), pattern({ starts: "20:10", ends: "20:50" })] });
    expect(d.usingTemplate).toBe(true);
    expect(d.rows.map((r) => [r.starts, r.itemId, r.status, r.templateStarts])).toEqual([
      ["19:30", "s1", "xong", null],
      ["20:10", null, null, "20:10"],
    ]);
    expect([d.done, d.tracked]).toEqual([1, 2]);
  });

  it("templateItemId is stable per date, child and start", () => {
    expect(templateItemId("2026-12-18", "abc", "19:30")).toBe("mau-2026-12-18-abc-1930");
    expect(isTemplateItem("mau-2026-12-18-abc-1930")).toBe(true);
    expect(isTemplateItem("2026-12-18-a-ca1")).toBe(false);
  });

  it("yieldHints: a Xưởng row not started, after a row still open ≥ 5′ past its end", () => {
    const d = childDay({
      ...base,
      items: [
        item({ id: "a" }),
        item({ id: "b", shift: 2, starts: "20:10", ends: "20:50", kind: "xuong", owner: "con" }),
        item({ id: "c", shift: 3, starts: "20:50", ends: "21:30", kind: "de", owner: "con" }),
      ],
    });
    const st = (r: { status: PlanStatus | null }) => r.status;
    const at = (h: number, m: number) => [...yieldHints(d.rows, st, h * 60 + m)];
    expect(at(20, 12)).toEqual([]); // only 2′ late
    expect(at(20, 22)).toEqual([["i:b", 12]]);
    expect(at(20, 50)).toEqual([]); // the Xưởng row is over; "Đề" never yields
    const doneBefore = (r: { itemId: string | null; status: PlanStatus | null }) => (r.itemId === "a" ? "xong" : r.status);
    expect([...yieldHints(d.rows, doneBefore, 20 * 60 + 22)]).toEqual([]);
  });

  it("yieldHints: a morning row left unmarked does not make an afternoon Xưởng row yield (15/12/2026)", () => {
    const d = childDay({
      ...base,
      items: [
        item({ id: "thi", starts: "08:20", ends: "09:20", kind: "thi", owner: "me" }),
        item({ id: "x", shift: null, starts: "16:00", ends: "17:00", kind: "xuong", owner: "con" }),
      ],
    });
    const st = (r: { status: PlanStatus | null }) => r.status;
    expect([...yieldHints(d.rows, st, 11 * 60 + 42)]).toEqual([]);
    expect([...yieldHints(d.rows, st, 16 * 60 + 10)]).toEqual([]);
  });

  it("English homework for tomorrow's class turns red from 21:00", () => {
    const input = {
      ...base,
      extras: [extra({ subject: "Tiếng Anh", sessions: [{ day: 6, start: "09:00", end: "10:30" }] })],
      homework: [{ id: "h", child_id: C, subject: "Anh", due_date: "2026-12-19", note: null }],
    };
    expect(childDay({ ...input, nowMin: 20 * 60 + 59 }).top[0]?.alert).toBe(false);
    expect(childDay({ ...input, nowMin: 21 * 60 }).top[0]?.alert).toBe(true);
    expect(childDay(input).top[0]?.alert).toBe(false);
  });
});
