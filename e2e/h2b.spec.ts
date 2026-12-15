import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { e2eEnv } from "./env";

/**
 * H2b — Bàn làm việc on Góc học tập: the parent turns it on in Luật trong nhà; the child sees the
 * Xưởng review app to open and writes a note of study outside the apps. Self-contained (helpers
 * as in r8a.spec.ts); every row changed here is restored in `finally`.
 */
const env = e2eEnv();
const admin = () => createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false } });

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function childLogin(childId: string): Promise<{ email: string; password: string }> {
  const db = admin();
  const { data, error } = await db.auth.admin.getUserById(childId);
  expect(error).toBeNull();
  const password = `H2b-${randomBytes(9).toString("base64url")}`;
  expect((await db.auth.admin.updateUserById(childId, { password })).error).toBeNull();
  return { email: data.user?.email ?? "", password };
}

test("H2b Bàn làm việc: the parent's switch shows the band; the Xưởng app opens from it; Tự ghi lands in Hôm nay con đã làm as Chờ bố mẹ xem", async ({ browser }) => {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id").eq("role", "child").single();
  const childId = kid?.id as string;
  const familyId = kid?.family_id as string;
  const { data: fs } = await db.from("family_settings").select("desk_enabled").eq("family_id", familyId).single();
  const wasOn = fs?.desk_enabled === true;
  const slug = "h2b-on-hoa";
  expect(
    (await db.from("study_apps").insert({ family_id: familyId, child_id: null, slug, title: "H2b Ôn HK1 Hóa", file_path: `${familyId}/${slug}-aaaa.html`, active: true })).error,
  ).toBeNull();
  const pCtx = await browser.newContext();
  const kCtx = await browser.newContext();
  try {
    await db.from("family_settings").update({ desk_enabled: false }).eq("family_id", familyId);

    // The parent turns it on in Luật trong nhà.
    const p = await pCtx.newPage();
    await login(p, env.parentEmail, env.parentPassword);
    await p.goto("/parent/settings");
    const box = p.getByRole("group", { name: "Bàn làm việc" }).getByRole("checkbox", { name: /Bật Bàn làm việc cho cả nhà/ });
    await expect(box).not.toBeChecked();
    await box.check();
    await p.getByRole("button", { name: "Lưu cài đặt" }).click();
    await expect(p.getByText("Đã lưu cài đặt.", { exact: true })).toBeVisible();
    expect((await db.from("family_settings").select("desk_enabled").eq("family_id", familyId).single()).data?.desk_enabled).toBe(true);

    // The child sees the band with the Xưởng app.
    const k = await kCtx.newPage();
    const { email, password } = await childLogin(childId);
    await login(k, email, password);
    await k.goto("/today?tab=hoc-tap");
    const band = k.getByRole("region", { name: "Phải làm hôm nay" });
    await expect(band).toBeVisible();
    const xuong = band.getByRole("article", { name: "Ôn tập (Xưởng)" });
    // 15/12/2026: the band is in the server's HTML (no pop-in that pushes the page down) and is
    // there at once after a tab switch (no new read while the page is drawn without it).
    expect(await (await k.request.get("/today?tab=hoc-tap")).text()).toContain("Phải làm hôm nay");
    await k.getByRole("navigation", { name: "Các mục của con" }).getByRole("link", { name: /Hôm nay/ }).click();
    await expect(band).toHaveCount(0);
    await k.getByRole("navigation", { name: "Các mục của con" }).getByRole("link", { name: /Góc học tập/ }).click();
    await expect(band).toBeVisible({ timeout: 300 });
    await expect(xuong.getByRole("link", { name: /H2b Ôn HK1 Hóa/ })).toHaveAttribute("href", `/on-tap/${slug}`);

    // Tự ghi việc ngoài app: a kind is required; then it shows as waiting for a parent.
    await band.getByRole("button", { name: /Tự ghi việc ngoài app/ }).click();
    const form = band.getByRole("form", { name: "Tự ghi việc ngoài app" });
    await form.getByRole("button", { name: "Lưu" }).click();
    await expect(form.getByRole("alert")).toContainText("Con chọn loại việc trước đã.");
    await form.getByRole("button", { name: "Đọc sách" }).click();
    await form.getByLabel("Ghi thêm (môn, điểm…)").fill("H2b Truyện tranh");
    await form.getByLabel("Số phút").fill("30");
    await form.getByRole("button", { name: "Lưu" }).click();
    await expect(band.getByRole("status")).toContainText("Đã ghi. Bố mẹ sẽ xác nhận.");
    const row = band.getByRole("listitem").filter({ hasText: "Đọc sách: H2b Truyện tranh" });
    await expect(row).toContainText("Chờ bố mẹ xem");
    await expect(row).toContainText("30′");

    // Switched off: Góc học tập is as before.
    await db.from("family_settings").update({ desk_enabled: false }).eq("family_id", familyId);
    await k.reload();
    await expect(k.getByRole("heading", { name: /Góc học tập/ })).toBeVisible();
    await expect(k.getByRole("region", { name: "Phải làm hôm nay" })).toHaveCount(0);
  } finally {
    await pCtx.close();
    await kCtx.close();
    await db.from("family_settings").update({ desk_enabled: wasOn }).eq("family_id", familyId);
    await db.from("study_apps").delete().eq("family_id", familyId).eq("slug", slug);
    await db.from("study_log").delete().eq("child_id", childId).eq("title", "Đọc sách: H2b Truyện tranh");
  }
});
