import { randomBytes } from "node:crypto";
import { expect, test, type Browser } from "@playwright/test";
import { admin, byCall, byPsql, env, login } from "./helpers";

/**
 * Lịch "Hôm nay của cả nhà" (P1, SQL 0038). The parent uploads a plan file (synthetic, two child
 * keys), maps the keys, writes it; the parent's home shows both columns with the slot going on now
 * first; one tap marks it Xong and a re-upload keeps it; "Dời" puts a copy on tomorrow. The child
 * sees only own items on Hôm nay and cannot tick the parent's items. flow.spec.ts creates the family
 * and a child; this test adds a throwaway sibling and removes it and its rows at the end.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

function vnNow() {
  const now = new Date(Date.now() + 7 * 3600_000);
  return { date: now.toISOString().slice(0, 10), minutes: now.getUTCHours() * 60 + now.getUTCMinutes() };
}

function planFile(date: string, nowMin: number, title1: string) {
  // The slot "now" always contains the current minute (clamped inside the day).
  const start = Math.max(0, Math.min(nowMin - 5, 23 * 60));
  const end = Math.min(start + 40, 23 * 60 + 59);
  const later = Math.min(end + 10, 23 * 60 + 58);
  return JSON.stringify({
    phien_ban: 1,
    nguon: "xuong",
    tu_ngay: date,
    den_ngay: date,
    muc: [
      { id: `e2e-${date}-k1-ca1`, ngay: date, con: "k1", bat_dau: hhmm(start), ket_thuc: hhmm(end), ca: 1, loai: "me", mon: "toan", phu_trach: "me", noi_dung: title1, dich: { mo_ta: "Đúng 8/10" } },
      { id: `e2e-${date}-k1-ca2`, ngay: date, con: "k1", bat_dau: hhmm(end), ket_thuc: hhmm(later), ca: 2, loai: "xuong", mon: "khtn", noi_dung: "E2E tự làm gói", dich: { so_cau: 15 }, goi: { slug: "e2e-khong-co" }, co_the_nhuong: true },
      { id: `e2e-${date}-k2-ca1`, ngay: date, con: "k2", bat_dau: hhmm(start), ket_thuc: hhmm(end), ca: 1, loai: "xuong", mon: "anh", noi_dung: "E2E việc của con thứ hai", dich: { so_cau: 10 } },
    ],
  });
}

/** The child flow.spec.ts made, plus a throwaway sibling (deleted at the end, its rows with it). */
async function kids() {
  const db = admin();
  const { data: first } = await db.from("profiles").select("id, family_id, display_name").eq("role", "child").order("created_at").limit(1).single();
  expect(first, "flow.spec.ts creates the family and a child").not.toBeNull();
  // A sibling left by an interrupted run goes first (deleting the user removes the profile and its rows).
  const { data: old } = await db.from("profiles").select("id").eq("display_name", "Em lịch thử");
  for (const o of old ?? []) await db.auth.admin.deleteUser(o.id as string);
  const email = `lich-sib-${randomBytes(4).toString("hex")}@example.com`;
  const { data: u, error } = await db.auth.admin.createUser({ email, password: `Sib-${randomBytes(12).toString("hex")}`, email_confirm: true });
  expect(error).toBeNull();
  const sib = { id: u.user?.id as string, family_id: first!.family_id as string, display_name: "Em lịch thử" };
  expect((await db.from("profiles").insert({ ...sib, role: "child", grade: 6 })).error).toBeNull();
  return [first as { id: string; family_id: string; display_name: string }, sib];
}

async function childSession(browser: Browser, id: string) {
  const db = admin();
  const { data } = await db.auth.admin.getUserById(id);
  const password = `Lich-${randomBytes(9).toString("base64url")}`;
  expect((await db.auth.admin.updateUserById(id, { password })).error).toBeNull();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, data.user?.email ?? "", password);
  return { ctx, page };
}

function cleanup(familyId: string) {
  byPsql(`delete from public.family_plan_items where family_id = '${familyId}' and (item_id like 'e2e-%')`);
  byPsql(`delete from public.family_plan_files where family_id = '${familyId}'`);
}

test("Lịch hôm nay: upload, two columns, one tap, re-upload keeps Xong, Dời, child sees only own", async ({ browser }) => {
  const { date, minutes } = vnNow();
  test.skip(minutes < 6 || minutes > 23 * 60, "needs a slot that contains the current minute");
  const [k1, k2] = await kids();
  cleanup(k1!.family_id);

  const pCtx = await browser.newContext();
  const p = await pCtx.newPage();
  await login(p, env.parentEmail, env.parentPassword);
  await p.goto("/parent/lich");
  await p.getByLabel("Tệp kế hoạch").setInputFiles({ name: "lich.json", mimeType: "application/json", buffer: Buffer.from(planFile(date, minutes, "E2E mẹ kèm Toán")) });
  await expect(p.getByText(/3 việc, 0 lịch lặp, 0 ô tuần mẫu/)).toBeVisible();
  await expect(p.getByRole("button", { name: "Ghi lịch" })).toBeDisabled(); // keys not chosen yet
  await p.getByLabel("Khoá k1 là con nào").selectOption(k1!.id);
  await p.getByLabel("Khoá k2 là con nào").selectOption(k2!.id);
  await expect(p.getByText("Chưa có gói ôn: e2e-khong-co", { exact: false })).toBeVisible();
  await p.getByRole("button", { name: "Ghi lịch" }).click();
  await expect(p.getByText("Đã ghi lịch.")).toBeVisible();

  // Parent's home: both columns; the slot going on now is first and marked.
  await p.goto("/parent");
  const block = p.getByRole("region", { name: "Lịch hôm nay của cả nhà" });
  await expect(block.getByRole("heading", { name: k1!.display_name })).toBeVisible();
  await expect(block.getByRole("heading", { name: k2!.display_name })).toBeVisible();
  const current = block.locator('li[aria-current="true"]').first();
  await expect(current).toContainText("E2E mẹ kèm Toán");
  await expect(current).toContainText("Đang diễn ra");
  await expect(block.getByRole("link", { name: "Mở gói" })).toHaveCount(0); // unknown pack: no button
  await current.getByRole("button", { name: "Xong" }).click();
  await expect(current.getByRole("button", { name: "Xong" })).toHaveAttribute("aria-pressed", "true");
  expect(byPsql(`select trang_thai from public.family_plan_items where item_id = 'e2e-${date}-k1-ca1'`)).toBe("xong");

  // Re-upload with another title: the tick stays.
  await p.goto("/parent/lich");
  await p.getByLabel("Tệp kế hoạch").setInputFiles({ name: "lich.json", mimeType: "application/json", buffer: Buffer.from(planFile(date, minutes, "E2E mẹ kèm Toán (sửa)")) });
  await expect(p.getByText(/giữ 1 việc đã xong/)).toBeVisible();
  await p.getByRole("button", { name: "Ghi lịch" }).click();
  await expect(p.getByText("Đã ghi lịch.")).toBeVisible();
  expect(byPsql(`select trang_thai || '|' || noi_dung from public.family_plan_items where item_id = 'e2e-${date}-k1-ca1'`)).toBe("xong|E2E mẹ kèm Toán (sửa)");

  // Dời: the slot moves to tomorrow (a copy, once).
  const ca2 = p.getByRole("region", { name: "Lịch hôm nay của cả nhà" }).locator(`li[data-key="e2e-${date}-k1-ca2"]`);
  await ca2.getByRole("button", { name: "Dời sang mai" }).click();
  await expect(ca2.getByRole("button", { name: "Dời sang mai" })).toHaveAttribute("aria-pressed", "true");
  expect(byPsql(`select count(*) from public.family_plan_items where carried_from = 'e2e-${date}-k1-ca2' and ngay = '${date}'::date + 1`)).toBe("1");

  // Child 1: own items only; cannot tick the parent's item or the sibling's.
  const c = await childSession(browser, k1!.id);
  await c.page.goto("/today");
  const mine = c.page.getByRole("region", { name: "Lịch của em hôm nay" });
  await expect(mine).toContainText("E2E mẹ kèm Toán (sửa)");
  await expect(mine).not.toContainText("E2E việc của con thứ hai");
  await expect(mine.locator(`li[data-key="e2e-${date}-k1-ca1"]`).getByRole("button")).toHaveCount(0);
  expect(await byCall(c.page, "POST", "/api/lich/trang-thai", { date, key: `e2e-${date}-k1-ca1`, status: "chua" })).toBe(403);
  expect(await byCall(c.page, "POST", "/api/lich/trang-thai", { date, key: `e2e-${date}-k2-ca1`, status: "xong" })).toBe(404); // the sibling's item
  expect(await byCall(c.page, "POST", "/api/admin/lich/nhap", { text: "{}", keys: {}, commit: false })).toBe(403);

  await pCtx.close();
  await c.ctx.close();
  cleanup(k1!.family_id);
  await admin().auth.admin.deleteUser(k2!.id);
});
