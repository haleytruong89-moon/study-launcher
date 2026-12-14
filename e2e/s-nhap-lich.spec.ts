import { expect, test } from "@playwright/test";
import { addDays, localDate } from "../lib/time";
import { admin, env, login } from "./helpers";

/**
 * Lịch Hôm nay của cả nhà (SQL 0038): the parent uploads a Xưởng plan file on Lịch › Nhập lịch Xưởng,
 * picks which child each key of the file is, checks the preview and saves. A re-upload of an edited
 * file updates the content and keeps a "xong" mark. Synthetic data; everything removed in `finally`.
 */

const KEYS = ["e2e-a", "e2e-b"];

async function cleanup() {
  const db = admin();
  await db.from("plan_items").delete().like("item_id", "e2e-%");
  await db.from("plan_child_keys").delete().in("key", KEYS);
  await db.from("plan_imports").delete().eq("source", "e2e");
}

function planFile(content: string) {
  const day = addDays(localDate(new Date()), 1);
  return JSON.stringify({
    phien_ban: 1,
    nguon: "e2e",
    tu_ngay: day,
    den_ngay: addDays(day, 2),
    lap_lai: [{ id: "e2e-r1", con: "e2e-b", thu: 3, bat_dau: "20:00", ket_thuc: "21:00", loai: "online", noi_dung: "Lớp online e2e" }],
    muc: [
      { id: "e2e-1", ngay: day, con: "e2e-a", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "me", phu_trach: "me", noi_dung: content, dich: { mo_ta: "8/10" } },
      { id: "e2e-2", ngay: day, con: "e2e-b", bat_dau: "19:30", ket_thuc: "20:10", ca: 1, loai: "xuong", noi_dung: "Gói e2e", goi: { slug: "e2e-no-such-pack" } },
    ],
    mau_tuan: [{ thu: 2, con: "e2e-a", ca: 1, bat_dau: "19:30", ket_thuc: "20:10", loai: "me", noi_dung: "Mẫu e2e" }],
  });
}

test("Nhập lịch Xưởng: preview, pick children, save; a re-upload keeps 'xong'", async ({ page }) => {
  await cleanup();
  const db = admin();
  // The e2e family may have one child only: then both keys of the file are that child.
  const { data: kids } = await db.from("profiles").select("id, display_name").eq("role", "child").order("created_at").limit(2);
  const list = (kids ?? []) as { id: string; display_name: string }[];
  expect(list.length).toBeGreaterThan(0);
  const a = list[0]!;
  const b = list[1] ?? a;
  try {
    await login(page, env.parentEmail, env.parentPassword);
    await page.goto("/parent/timetable");
    await page.getByRole("link", { name: /Lịch tối từ Xưởng/ }).click();
    await expect(page).toHaveURL(/\/parent\/plan$/);

    await page.getByLabel(/Tệp kế hoạch/).setInputFiles({ name: "ke-hoach.json", mimeType: "application/json", buffer: Buffer.from(planFile("Lần 1")) });
    await expect(page.getByRole("heading", { name: /Xem trước/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Gói không có: e2e-no-such-pack (1 mục)")).toBeVisible();
    const save = page.getByRole("button", { name: "Ghi 2 mục" });
    await expect(save).toBeDisabled();

    const selects = page.getByRole("combobox");
    await selects.nth(0).selectOption(a.id);
    await selects.nth(1).selectOption(b.id);
    await expect(save).toBeEnabled({ timeout: 15_000 });
    await save.click();
    await expect(page.getByRole("status")).toContainText("2 mục mới", { timeout: 15_000 });

    const { data: rows } = await db.from("plan_items").select("item_id, child_id, slug, status").like("item_id", "e2e-%").order("item_id");
    expect(rows).toEqual([
      { item_id: "e2e-1", child_id: a.id, slug: null, status: "chua" },
      { item_id: "e2e-2", child_id: b.id, slug: null, status: "chua" },
    ]);

    // Mark one done, then upload an edited file: content changes, the mark stays; keys are remembered.
    await db.from("plan_items").update({ status: "xong" }).eq("item_id", "e2e-1");
    await page.getByLabel(/Tệp kế hoạch/).setInputFiles({ name: "ke-hoach-2.json", mimeType: "application/json", buffer: Buffer.from(planFile("Lần 2")) });
    await expect(page.getByText('1 mục đã "xong" giữ nguyên')).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Ghi 2 mục" }).click();
    await expect(page.getByRole("status")).toContainText("2 mục cập nhật", { timeout: 15_000 });
    const { data: one } = await db.from("plan_items").select("content, status").eq("item_id", "e2e-1").single();
    expect(one).toEqual({ content: "Lần 2", status: "xong" });
  } finally {
    await cleanup();
  }
});
