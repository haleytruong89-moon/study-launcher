import { describe, expect, it } from "vitest";
import { childKeysOf, parsePlanFile, weekdayFromThu } from "@/lib/plan/file";
import { buildImportPayload, buildPreview, extraTwin, repeatOn } from "@/lib/plan/preview";
import type { ExtraClass } from "@/lib/schedule/rules";

// Synthetic plan: child keys and content are made up (the repo is public).
const sample = {
  phien_ban: 1,
  nguon: "xuong",
  tao_luc: "2026-12-14T15:30:00+07:00",
  tu_ngay: "2026-12-14",
  den_ngay: "2026-12-24",
  lap_lai: [
    { id: "online-b-cn", con: "con-b", thu: 8, bat_dau: "20:00", ket_thuc: "21:30", loai: "online", mon: "toan", noi_dung: "Lớp online", tu: "2026-12-14", den: null },
    { id: "gia-su-a-t5", con: "con-a", thu: 5, bat_dau: "17:30", ket_thuc: "19:00", loai: "gia_su", mon: "toan", noi_dung: "Gia sư" },
  ],
  muc: [
    { id: "d14-a-ca1", ngay: "2026-12-20", con: "con-a", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "me", mon: "khtn", phu_trach: "me", noi_dung: "Mẹ hỏi công thức", dich: { mo_ta: "Đúng ≥ 8/10", so_cau: null }, goi: null, bat_buoc: true },
    { id: "d14-b-ca1", ngay: "2026-12-20", con: "con-b", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "xuong", mon: "khtn", phu_trach: "con", noi_dung: "Lượt luyện", dich: { mo_ta: "1 lượt", so_cau: 15 }, goi: { slug: "pack-b" }, bat_buoc: true, co_the_nhuong: true },
    { id: "d14-b-ca2", ngay: "2026-12-20", con: "con-b", bat_dau: "20:10", ket_thuc: "20:50", ca: 2, loai: "xuong", goi: { slug: "missing-pack" } },
  ],
  mau_tuan: [{ thu: 2, con: "con-a", ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "me", mon: "toan", noi_dung: "Mẹ kèm Toán" }],
  loi: [{ id: "m1", con: "con-a", mon: "toan", ten: "Chia số âm không đổi chiều", loai_loi: 1 }],
};
const raw = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...sample, ...patch });

function parsed() {
  const r = parsePlanFile(raw());
  if (!r.ok) throw new Error(r.error);
  return r.file;
}

const extra = (patch: Partial<ExtraClass>): ExtraClass => ({
  id: "e1",
  childId: "child-a",
  subject: "Toán",
  sessions: [{ day: 4, start: "17:30", end: "19:00" }],
  place: "home",
  bring: "",
  note: "",
  appSlotId: null,
  active: true,
  ...patch,
});

const baseInput = () => ({
  file: parsed(),
  keyMap: { "con-a": "child-a", "con-b": "child-b" },
  childNames: new Map([
    ["child-a", "Con A"],
    ["child-b", "Con B"],
  ]),
  slugsByChild: new Map([["child-b", new Set(["pack-b"])]]),
  extras: [extra({})],
  existing: new Map<string, { status: string }>(),
});

describe("parsePlanFile", () => {
  it("reads the sample file of the letter (version 1)", () => {
    const f = parsed();
    expect(f.items).toHaveLength(3);
    expect(f.patterns.filter((p) => p.pattern === "repeat")).toHaveLength(2);
    expect(f.patterns.filter((p) => p.pattern === "week")).toHaveLength(1);
    expect(f.mistakes[0]?.name).toBe("Chia số âm không đổi chiều");
    expect(f.items[1]).toMatchObject({ slug: "pack-b", canYield: true, goal: { text: "1 lượt", questions: 15 }, owner: "con" });
    expect(childKeysOf(f)).toEqual(["con-a", "con-b"]);
  });

  it("defaults: phu_trach from the kind, bat_buoc true, co_the_nhuong false", () => {
    const r = parsePlanFile(raw({ muc: [{ id: "x", ngay: "2026-12-15", con: "con-a", bat_dau: "19:30", ket_thuc: "20:10", loai: "me" }] }));
    expect(r.ok && r.file.items[0]).toMatchObject({ owner: "me", required: true, canYield: false, content: "", subject: null });
  });

  it("maps thu 2..7 to Monday..Saturday and 8 / 1 / cn to Sunday", () => {
    expect([2, 3, 7, 8, 1, "cn"].map((t) => weekdayFromThu(t))).toEqual([1, 2, 6, 7, 7, 7]);
  });

  it.each([
    ["not JSON", "{", "JSON"],
    ["another version", raw({ phien_ban: 2 }), "phiên bản 1"],
    ["a bad date", raw({ tu_ngay: "14/12/2026" }), "tu_ngay"],
    ["a reversed range", raw({ tu_ngay: "2026-12-25" }), "sau ngày kết thúc"],
    ["an unknown kind", raw({ muc: [{ ...sample.muc[0], loai: "game" }] }), "mục thứ 1 (loai)"],
    ["a duplicate id", raw({ muc: [sample.muc[0], sample.muc[0]] }), "bị lặp"],
    ["an end before the start", raw({ muc: [{ ...sample.muc[0], bat_dau: "20:10", ket_thuc: "19:30" }] }), "Giờ kết thúc"],
    ["a capitalised child key", raw({ muc: [{ ...sample.muc[0], con: "ConA" }] }), "mã con"],
  ])("refuses %s with a short message", (_name, text, part) => {
    const r = parsePlanFile(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(part);
  });

  it("refuses a file over 512 KB", () => {
    const r = parsePlanFile(raw({ pad: "x".repeat(520 * 1024) }));
    expect(r.ok).toBe(false);
  });
});

describe("buildPreview", () => {
  it("counts new / updated items and keeps the 'xong' count", () => {
    const input = { ...baseInput(), existing: new Map([["d14-a-ca1", { status: "xong" }], ["d14-b-ca1", { status: "chua" }]]) };
    const p = buildPreview(input);
    expect(p).toMatchObject({ itemCount: 3, newCount: 1, updatedCount: 2, keptDoneCount: 1, repeatCount: 2, weekCount: 1, mistakeCount: 1, canSave: true });
    expect(p.warnings.some((w) => w.title.includes('"xong" giữ nguyên'))).toBe(true);
  });

  it("warns about a study app the family does not have", () => {
    const p = buildPreview(baseInput());
    expect(p.warnings).toContainEqual(expect.objectContaining({ level: "warn", title: "Gói không có: missing-pack (1 mục)" }));
  });

  it("cannot save while a child key has no child", () => {
    const p = buildPreview({ ...baseInput(), keyMap: { "con-a": "child-a" } });
    expect(p.canSave).toBe(false);
    expect(p.unmappedKeys).toEqual(["con-b"]);
    expect(p.warnings[0]?.level).toBe("error");
  });

  it("reports a repeat row that is already in Lịch học (shown once, the Launcher's copy wins)", () => {
    const p = buildPreview(baseInput());
    expect(p.warnings).toContainEqual(expect.objectContaining({ level: "info", title: "Đã có trong Lịch học: 1 buổi" }));
  });

  it("reports overlapping times (dated item vs a repeat row on that weekday)", () => {
    // 2026-12-20 is a Sunday: con-b's online class 20:00–21:30 overlaps ca1 and ca2.
    const p = buildPreview(baseInput());
    const clash = p.warnings.find((w) => w.title.startsWith("Chồng giờ"));
    expect(clash?.title).toBe("Chồng giờ: 2 chỗ");
    expect(clash?.detail).toContain("Con B 20/12 19:30–20:10 với Lớp online 20:00–21:30");
  });

  it("does not report touching ends as an overlap", () => {
    const p = buildPreview({ ...baseInput(), file: { ...parsed(), patterns: [] } });
    expect(p.warnings.find((w) => w.title.startsWith("Chồng giờ"))).toBeUndefined();
  });
});

describe("buildImportPayload", () => {
  it("maps keys to children and drops unknown slugs", () => {
    const pl = buildImportPayload(baseInput());
    expect(pl.items.map((i) => [i.item_id, i.child_id, i.slug])).toEqual([
      ["d14-a-ca1", "child-a", null],
      ["d14-b-ca1", "child-b", "pack-b"],
      ["d14-b-ca2", "child-b", null],
    ]);
    expect(pl.items[1]?.goal).toEqual({ text: "1 lượt", questions: 15 });
    expect(pl.patterns[0]).toMatchObject({ child_id: "child-b", pattern: "repeat", weekday: 7, valid_from: "2026-12-14", valid_until: null });
    expect(pl.meta).toMatchObject({ from_date: "2026-12-14", to_date: "2026-12-24", file_created_at: "2026-12-14T15:30:00+07:00" });
    expect(pl.meta.mistakes[0]).toMatchObject({ id: "m1", child_id: "child-a" });
  });
});

describe("helpers", () => {
  it("extraTwin only matches gia_su / online of the same child on that weekday", () => {
    const e = [extra({})];
    expect(extraTwin({ kind: "gia_su", starts: "17:30", ends: "19:00" }, "child-a", 4, e)).not.toBeNull();
    expect(extraTwin({ kind: "me", starts: "17:30", ends: "19:00" }, "child-a", 4, e)).toBeNull();
    expect(extraTwin({ kind: "gia_su", starts: "17:30", ends: "19:00" }, "child-b", 4, e)).toBeNull();
    expect(extraTwin({ kind: "gia_su", starts: "17:30", ends: "19:00" }, "child-a", 5, e)).toBeNull();
  });

  it("repeatOn respects the weekday and tu / den", () => {
    const p = { weekday: 7, validFrom: "2026-12-14", validUntil: "2026-12-27" };
    expect(repeatOn(p, "2026-12-20")).toBe(true);
    expect(repeatOn(p, "2026-12-27")).toBe(true);
    expect(repeatOn(p, "2027-01-03")).toBe(false);
    expect(repeatOn(p, "2026-12-15")).toBe(false);
  });
});
