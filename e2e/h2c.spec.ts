import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { e2eEnv } from "./env";
import { localDate } from "../lib/time";

/** H2c — Nhật ký học: the parent sees labelled lines and confirms the child's own note. */
const env = e2eEnv();
const admin = () => createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false } });

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("H2c Nhật ký học: summary and labels per child; Xác nhận turns Tự khai into Bố mẹ xác nhận; Con nhờ lists the own note until then", async ({ page }) => {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id, display_name").eq("role", "child").single();
  const childId = kid?.id as string;
  const today = localDate(new Date());
  const keys = [`h2c-app-${randomUUID()}`, `self:${randomUUID()}`];
  const now = new Date().toISOString();
  const { error } = await db.from("study_log").insert([
    { family_id: kid?.family_id, child_id: childId, source: "english", report_key: keys[0], title: "H2c Unit 5 · Reading", active_minutes: 45, result: "Đã nộp", provenance: "app", local_date: today, occurred_at: now },
    { family_id: kid?.family_id, child_id: childId, source: "self", report_key: keys[1], title: "H2c Học thêm ở trung tâm: Toán", active_minutes: 90, result: "Con tự ghi", provenance: "self", local_date: today, occurred_at: now },
  ]);
  expect(error).toBeNull();
  try {
    await login(page, env.parentEmail, env.parentPassword);

    await page.goto("/parent/requests");
    const notes = page.getByRole("region", { name: "Con tự ghi, chờ bố mẹ xác nhận" });
    await expect(notes).toContainText("H2c Học thêm ở trung tâm: Toán · 90′");

    await page.goto("/parent/more");
    await page.getByRole("main").getByRole("link", { name: /Nhật ký học/ }).click();
    await expect(page).toHaveURL(/\/parent\/study-log$/);
    const section = page.getByRole("region", { name: kid?.display_name as string });
    await expect(section).toContainText("H2c Unit 5 · Reading");
    await expect(section.getByRole("listitem").filter({ hasText: "H2c Unit 5 · Reading" })).toContainText("App ghi");
    const note = section.getByRole("listitem").filter({ hasText: "H2c Học thêm ở trung tâm: Toán" });
    await expect(note).toContainText("Chờ bố mẹ xem");
    await note.getByRole("button", { name: "Xác nhận" }).click();
    await expect(note).toContainText("Bố mẹ xác nhận");
    await expect(note.getByRole("button", { name: "Xác nhận" })).toHaveCount(0);

    await page.goto("/parent/requests");
    await expect(page.getByRole("region", { name: "Con tự ghi, chờ bố mẹ xác nhận" })).toHaveCount(0);

    expect((await page.request.post(`/api/admin/study-log/${randomUUID()}/review`, { data: { decision: "confirmed" } })).status()).toBe(404);
    expect((await page.request.post(`/api/admin/study-log/x/review`, { data: { decision: "confirmed" } })).status()).toBe(404);
  } finally {
    await db.from("study_log").delete().eq("child_id", childId).in("report_key", keys);
  }
});
