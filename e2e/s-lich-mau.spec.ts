import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { isoWeekday, localDate } from "../lib/time";
import { toMin } from "../lib/plan/day";
import { vnTime } from "../lib/today/view";
import { admin, env, login } from "./helpers";

/**
 * Lịch tối P2 (14/12/2026): on a day without dated items the week template shows, and its cells are
 * markable: the first tap saves the cell as a plan item ("mau-…"). When the row before a Xưởng row
 * ran late (≥ 5′ past its end, not done), the parent sees "Nhường, dời sang mai" on the Xưởng row.
 * A child cannot mark a parent's cell, even by calling the route. Synthetic rows; removed in `finally`.
 */

async function cleanup(childId?: string) {
  const db = admin();
  if (childId) await db.from("plan_items").delete().eq("child_id", childId).like("item_id", "mau-%");
  await db.from("plan_imports").delete().eq("source", "e2e-mau");
}

test("Lịch mẫu: parent marks a template cell; yield hint on a late evening", async ({ page, browser }) => {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id").eq("role", "child").order("created_at").limit(1).single();
  const childId = kid?.id as string;
  await cleanup(childId);
  const today = localDate(new Date());
  const ctx = await browser.newContext();
  try {
    const { data: imp, error } = await db
      .from("plan_imports")
      .insert({ family_id: kid?.family_id, source: "e2e-mau", from_date: today, to_date: today })
      .select("id")
      .single();
    expect(error).toBeNull();
    const base = { family_id: kid?.family_id, import_id: imp?.id, child_id: childId, pattern: "week", weekday: isoWeekday(today) };
    const patterns = [
      { ...base, shift: 1, starts: "00:00", ends: "00:02", kind: "me", owner: "me", content: "E2E mẫu mẹ kèm" },
      { ...base, shift: 2, starts: "00:03", ends: "23:59", kind: "xuong", owner: "con", content: "E2E mẫu Xưởng" },
    ];
    expect((await db.from("plan_patterns").insert(patterns)).error).toBeNull();

    await login(page, env.parentEmail, env.parentPassword);
    await page.goto("/parent");
    const block = page.getByRole("region", { name: "Lịch tối của các con" });
    // By time: the "Bây giờ" banner also lists what is on now (same content).
    const meRow = block.getByRole("listitem").filter({ hasText: "00:00–00:02" });
    const xuongRow = block.getByRole("listitem").filter({ hasText: "00:03–23:59" });
    await expect(meRow).toContainText("lịch mẫu");

    // First tap on a template cell saves it as a plan item of today.
    await meRow.getByRole("button", { name: /Chưa làm/ }).click();
    await expect(meRow.getByRole("button", { name: /Đang làm/ })).toBeVisible();
    const meId = `mau-${today}-${childId}-0000`;
    await expect.poll(async () => (await db.from("plan_items").select("status").eq("item_id", meId).maybeSingle()).data?.status).toBe("dang");

    // The first row ended at 00:02 and is not done: from 00:07 the Xưởng row may give way.
    if (toMin(vnTime(new Date().toISOString())) >= 10) {
      await expect(xuongRow).toContainText("Ca trước lố");
      await xuongRow.getByRole("button", { name: "Nhường, dời sang mai" }).click();
      await expect.poll(async () => (await db.from("plan_items").select("status").eq("item_id", `mau-${today}-${childId}-0003`).maybeSingle()).data?.status).toBe("doi");
    }

    // A child cannot mark the parent's cell through the route.
    const k = await ctx.newPage();
    const { data: u } = await db.auth.admin.getUserById(childId);
    const password = `Lm-${randomBytes(9).toString("base64url")}`;
    expect((await db.auth.admin.updateUserById(childId, { password })).error).toBeNull();
    await login(k, u.user?.email ?? "", password);
    const res = await k.request.post("/api/plan/status", { data: { cell: { childId, date: today, starts: "00:00" }, status: "xong" } });
    expect(res.status()).toBe(403);
  } finally {
    await ctx.close();
    await cleanup(childId);
  }
});
