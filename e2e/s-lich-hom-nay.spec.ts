import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { localDate } from "../lib/time";
import { admin, env, login } from "./helpers";

/**
 * Lịch Hôm nay của cả nhà (SQL 0038): the parent's Hôm nay shows the evening plan with what is on now;
 * one tap moves chưa làm → đang làm, "Dời sang mai" sets dời. The child sees only own items, can mark
 * an item the child is in charge of, and only sees "Bố mẹ đánh dấu" on a parent's item.
 * Synthetic rows (all-day times, so the test does not depend on the hour); removed in `finally`.
 */

async function cleanup() {
  await admin().from("plan_items").delete().like("item_id", "e2e-day-%");
}

test("Lịch tối: parent marks and moves; the child marks own item only", async ({ page, browser }) => {
  await cleanup();
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id").eq("role", "child").order("created_at").limit(1).single();
  const childId = kid?.id as string;
  const today = localDate(new Date());
  const ctx = await browser.newContext();
  try {
    const rows = [
      { item_id: "e2e-day-me", owner: "me", kind: "me", content: "E2E mẹ kèm", starts: "00:00", ends: "23:58", shift: 1 },
      { item_id: "e2e-day-con", owner: "con", kind: "xuong", content: "E2E tự làm", starts: "00:01", ends: "23:59", shift: 2 },
    ].map((r) => ({ ...r, family_id: kid?.family_id, child_id: childId, local_date: today, goal: { text: "E2E đích" } }));
    expect((await db.from("plan_items").insert(rows)).error).toBeNull();

    await login(page, env.parentEmail, env.parentPassword);
    await page.goto("/parent");
    const block = page.getByRole("region", { name: "Lịch tối của các con" });
    await expect(block).toContainText("E2E mẹ kèm");
    await expect(block).toContainText("ĐANG DIỄN RA");
    const meRow = block.getByRole("listitem").filter({ hasText: "E2E mẹ kèm" });
    await meRow.getByRole("button", { name: /Chưa làm/ }).click();
    await expect(meRow.getByRole("button", { name: /Đang làm/ })).toBeVisible();
    await expect.poll(async () => (await db.from("plan_items").select("status").eq("item_id", "e2e-day-me").single()).data?.status).toBe("dang");
    await meRow.getByRole("button", { name: "Dời sang mai" }).click();
    await expect.poll(async () => (await db.from("plan_items").select("status").eq("item_id", "e2e-day-me").single()).data?.status).toBe("doi");

    // The child: own items, can mark the "con" item, not the parent's one.
    const k = await ctx.newPage();
    const { data: u } = await db.auth.admin.getUserById(childId);
    const password = `Lt-${randomBytes(9).toString("base64url")}`;
    expect((await db.auth.admin.updateUserById(childId, { password })).error).toBeNull();
    await login(k, u.user?.email ?? "", password);
    await k.goto("/today?tab=hom-nay");
    const card = k.getByRole("region", { name: "Lịch tối nay" });
    await expect(card).toContainText("E2E tự làm", { timeout: 15_000 });
    await expect(card.getByRole("listitem").filter({ hasText: "E2E mẹ kèm" })).toContainText("Bố mẹ đánh dấu");
    await card.getByRole("listitem").filter({ hasText: "E2E tự làm" }).getByRole("button", { name: /Con xong rồi/ }).click();
    await expect.poll(async () => (await db.from("plan_items").select("status").eq("item_id", "e2e-day-con").single()).data?.status).toBe("xong");

    // A child cannot mark a parent's item, even by calling the route.
    const res = await k.request.post("/api/plan/status", {
      data: { itemId: (await db.from("plan_items").select("id").eq("item_id", "e2e-day-me").single()).data?.id, status: "xong" },
    });
    expect(res.status()).toBe(403);
  } finally {
    await ctx.close();
    await cleanup();
  }
});
