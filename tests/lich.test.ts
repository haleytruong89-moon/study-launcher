import { describe, expect, it } from "vitest";
import { parsePlanFile, thuToIso } from "@/lib/lich/file";
import { buildDay, carriedKey, templateKey, type DayInput, type StoredItem } from "@/lib/lich/day";

// The sample of the Xưởng letter §3 (synthetic content).
const SAMPLE = {
  phien_ban: 1,
  nguon: "xuong",
  tao_luc: "2026-12-14T15:30:00+07:00",
  tu_ngay: "2026-12-14",
  den_ngay: "2026-12-24",
  lap_lai: [{ id: "online-anh-k1-t3", con: "k1", thu: 3, bat_dau: "20:30", ket_thuc: "22:00", loai: "online", mon: "anh", noi_dung: "Lớp tiếng Anh online", tu: "2026-12-14", den: null }],
  muc: [
    { id: "2026-12-14-k1-ca1", ngay: "2026-12-14", con: "k1", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "me", mon: "khtn", phu_trach: "me", noi_dung: "Mẹ hỏi công thức", dich: { mo_ta: "Đúng ≥ 8/10", so_cau: null }, goi: null, bat_buoc: true },
    { id: "2026-12-14-k2-ca1", ngay: "2026-12-14", con: "k2", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "xuong", mon: "khtn", phu_trach: "con", noi_dung: "Tự làm KHTN 6", dich: { mo_ta: "Làm hết 1 lượt", so_cau: 15 }, goi: { slug: "hk1-khtn-6" }, bat_buoc: true, co_the_nhuong: true },
  ],
  mau_tuan: [
    { thu: 2, con: "k1", ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "me", mon: "toan", noi_dung: "Mẹ kèm Toán" },
    { thu: 2, con: "k2", ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "xuong", mon: null, noi_dung: "Tự làm gói", dich: { so_cau: 15 } },
  ],
  loi: [{ id: "chia-so-am", con: "k1", mon: "toan", ten: "Chia số âm không đổi chiều", loai_loi: 1 }],
};

describe("parsePlanFile", () => {
  it("reads the letter's sample", () => {
    const r = parsePlanFile(JSON.stringify(SAMPLE));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.items).toHaveLength(2);
    expect(r.plan.keys).toEqual(["k1", "k2"]);
    expect(r.plan.items[1]).toMatchObject({ slug: "hk1-khtn-6", phu_trach: "con", co_the_nhuong: true, dich: { so_cau: 15 } });
    expect(r.plan.recurring[0]?.iso).toBe(2); // thứ 3 = Tuesday
    expect(r.plan.template[1]?.co_the_nhuong).toBe(true); // Xưởng slots yield by default
    expect(r.plan.template[0]?.phu_trach).toBe("me");
  });
  it("maps thứ to ISO weekdays (CN = 8 or 1)", () => {
    expect([2, 3, 7, 8, 1].map(thuToIso)).toEqual([1, 2, 6, 7, 7]);
  });
  it("refuses bad files with a sentence", () => {
    expect(parsePlanFile("{")).toEqual({ ok: false, error: "Tệp không phải JSON hợp lệ." });
    const dup = { ...SAMPLE, muc: [SAMPLE.muc[0], SAMPLE.muc[0]] };
    expect(parsePlanFile(JSON.stringify(dup))).toMatchObject({ ok: false, error: expect.stringContaining("trùng id") });
    const back = { ...SAMPLE, muc: [{ ...SAMPLE.muc[0], ket_thuc: "19:00" }] };
    expect(parsePlanFile(JSON.stringify(back))).toMatchObject({ ok: false });
    const kind = { ...SAMPLE, muc: [{ ...SAMPLE.muc[0], loai: "app_toan" }] };
    expect(parsePlanFile(JSON.stringify(kind))).toMatchObject({ ok: false, error: expect.stringContaining("muc.0.loai") });
    expect(parsePlanFile("x".repeat(600 * 1024))).toMatchObject({ ok: false, error: "Tệp lớn hơn 512 KB." });
  });
  it("warns about items outside the range", () => {
    const out = { ...SAMPLE, muc: [{ ...SAMPLE.muc[0], ngay: "2026-12-30" }] };
    const r = parsePlanFile(JSON.stringify(out));
    expect(r.ok && r.plan.warnings[0]).toContain("ngoài");
  });
});

const C1 = "c1";
const C2 = "c2";
const row = (o: Partial<StoredItem>): StoredItem => ({
  item_id: "x",
  child_id: C1,
  ngay: "2026-12-14",
  bat_dau: "19:30",
  ket_thuc: "20:10",
  ca: 1,
  loai: "me",
  mon: null,
  noi_dung: "",
  dich: null,
  slug: null,
  phu_trach: "me",
  co_the_nhuong: false,
  trang_thai: "chua",
  carried_from: null,
  from_file: true,
  ...o,
});
const file = {
  tu_ngay: "2026-12-14",
  den_ngay: "2026-12-24",
  recurring: [{ child_id: C1, key: "k1", iso: 1, bat_dau: "20:30", ket_thuc: "22:00", loai: "online" as const, mon: "anh", noi_dung: "Lớp Anh online", tu: null, den: null }],
  template: [
    { child_id: C1, key: "k1", iso: 5, ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "me" as const, mon: "toan", noi_dung: "Mẹ kèm Toán", dich: { mo_ta: null, so_cau: null }, slug: null, phu_trach: "me" as const, co_the_nhuong: false },
    { child_id: C2, key: "k2", iso: 5, ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "xuong" as const, mon: null, noi_dung: "Tự làm gói", dich: { mo_ta: null, so_cau: 15 }, slug: "hk1-khtn-6", phu_trach: "con" as const, co_the_nhuong: true },
  ],
};
const base = (o: Partial<DayInput>): DayInput => ({
  date: "2026-12-14", // Monday
  nowMinutes: 19 * 60 + 35,
  children: [
    { id: C1, name: "Con 1" },
    { id: C2, name: "Con 2" },
  ],
  items: [
    row({ item_id: "a1", noi_dung: "Mẹ kèm KHTN", dich: { mo_ta: "Đúng ≥ 8/10" } }),
    row({ item_id: "a2", bat_dau: "20:10", ket_thuc: "20:50", loai: "xuong", phu_trach: "con", slug: "hk1-khtn-9", noi_dung: "Tự làm" }),
    row({ item_id: "b1", child_id: C2, loai: "xuong", phu_trach: "con", slug: "hk1-khtn-6", co_the_nhuong: true, dich: { so_cau: 15 } }),
  ],
  file,
  classes: [],
  homework: [],
  canOpen: (_child, slug) => slug === "hk1-khtn-6",
  ...o,
});

describe("buildDay", () => {
  it("at 19:35 Ca 1 of both children is current, with the next start", () => {
    const v = buildDay(base({}));
    expect(v.children.map((c) => c.currentKey)).toEqual(["a1", "b1"]);
    expect(v.children[0]?.next).toEqual({ start: "20:10", inMinutes: 35 });
    expect(v.template).toBeNull();
    expect(v.children[0]?.entries[0]?.goal).toBe("Đúng ≥ 8/10");
    expect(v.children[1]?.entries[0]?.goal).toBe("Làm 15 câu");
  });
  it("shows the pack button only for a slug the family has", () => {
    const v = buildDay(base({}));
    expect(v.children[0]?.entries.find((e) => e.key === "a2")?.slug).toBeNull();
    expect(v.children[1]?.entries.find((e) => e.key === "b1")?.slug).toBe("hk1-khtn-6");
  });
  it("keeps each child's entries in their own column", () => {
    const v = buildDay(base({}));
    expect(v.children[0]?.entries.every((e) => e.childId === C1)).toBe(true);
    expect(v.children[1]?.entries.map((e) => e.key)).toEqual(["b1"]);
  });
  it("a tutor session from the timetable shows once; a clashing recurring row is dropped", () => {
    const v = buildDay(base({ classes: [{ child_id: C1, subject: "Tiếng Anh", place: "online", sessions: [{ day: 1, start: "20:30", end: "22:00" }] }] }));
    const keys = v.children[0]?.entries.map((e) => e.source);
    expect(keys?.filter((s) => s === "gia_su")).toHaveLength(1);
    expect(keys?.filter((s) => s === "lap_lai")).toHaveLength(0);
    const v2 = buildDay(base({}));
    expect(v2.children[0]?.entries.filter((e) => e.source === "lap_lai")).toHaveLength(1);
  });
  it("no plan item for the day → week template, with the expiry label after den_ngay", () => {
    const v = buildDay(base({ date: "2026-12-25", items: [] })); // Friday
    expect(v.template).toEqual({ expiredSince: "2026-12-25" });
    expect(v.children[0]?.entries.map((e) => e.title)).toEqual(["Mẹ kèm Toán"]);
    expect(v.children[1]?.entries[0]).toMatchObject({ key: templateKey("2026-12-25", C2, "19:30"), slug: "hk1-khtn-6", owner: "con", status: "chua" });
  });
  it("a ticked template slot keeps its status", () => {
    const key = templateKey("2026-12-25", C2, "19:30");
    const v = buildDay(base({ date: "2026-12-25", items: [row({ item_id: key, child_id: C2, ngay: "2026-12-25", trang_thai: "xong", from_file: false })] }));
    expect(v.children[1]?.entries[0]?.status).toBe("xong");
    expect(v.template).not.toBeNull();
  });
  it("warns from 2 days before den_ngay", () => {
    expect(buildDay(base({ date: "2026-12-22" })).expiresInDays).toBe(2);
    expect(buildDay(base({ date: "2026-12-21" })).expiresInDays).toBeNull();
  });
  it("moved items show first with 'từ hôm qua'", () => {
    const moved = row({ item_id: carriedKey("z", "2026-12-14"), bat_dau: "21:25", ket_thuc: "22:00", carried_from: "z", from_file: false });
    const v = buildDay(base({ items: [...base({}).items, moved] }));
    expect(v.children[0]?.entries[0]).toMatchObject({ key: "z>2026-12-14", fromYesterday: true });
  });
  it("homework due tomorrow goes on top and suggests the first yieldable slot, never Mẹ kèm", () => {
    const v = buildDay(base({ nowMinutes: 18 * 60, homework: [{ id: "h1", child_id: C2, subject: "Ngữ văn", due_date: "2026-12-15", note: null }] }));
    const e = v.children[1]?.entries ?? [];
    expect(e[0]).toMatchObject({ source: "bai", title: "Bài cô giao: Ngữ văn", note: "Hạn ngày mai" });
    expect(e.find((x) => x.key === "b1")?.yieldFor).toBe("Ngữ văn");
    const v1 = buildDay(base({ homework: [{ id: "h2", child_id: C1, subject: "Toán", due_date: "2026-12-14", note: null }] }));
    expect(v1.children[0]?.entries.every((x) => x.yieldFor === null)).toBe(true); // Mẹ kèm never yields
  });
  it("English homework shows the day before the English class, and is flagged at 21:00", () => {
    const classes = [{ child_id: C2, subject: "Tiếng Anh", place: "home", sessions: [{ day: 5, start: "14:00", end: "16:00" }] }];
    const hw = [{ id: "h3", child_id: C2, subject: "Tiếng Anh", due_date: "2026-12-18", note: "Unit 5" }];
    const thu = buildDay(base({ date: "2026-12-17", items: [], classes, homework: hw, nowMinutes: 21 * 60 + 5 }));
    expect(thu.children[1]?.entries[0]?.title).toBe("Làm bài tiếng Anh cô giao, mai có buổi học");
    expect(thu.englishLate).toEqual([{ childId: C2, name: "Con 2", subject: "Tiếng Anh" }]);
    const wed = buildDay(base({ date: "2026-12-16", items: [], classes, homework: [{ ...hw[0]!, due_date: "2026-12-25" }] }));
    expect(wed.children[1]?.entries.some((x) => x.source === "bai")).toBe(false);
  });
});
