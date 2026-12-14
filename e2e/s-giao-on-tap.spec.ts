import { expect, test } from "@playwright/test";
import { addDays, localDate } from "../lib/time";
import { admin, env, login } from "./helpers";

/**
 * Đợt 3 (SQL 0037): on App ôn tập the parent "Giao cho con" a review app for a date range; it becomes
 * a bài bổ sung linked to the app with active_from / active_until, listed under the app and on Lịch
 * việc mỗi tuần with its range. Self-contained: the app row and the task are removed in `finally`.
 */

const SLUG = "e2e-giao-on-tap";
const TITLE = "App giao e2e";

async function cleanup() {
  const db = admin();
  await db
    .from("task_templates")
    .delete()
    .like("deep_link", `%/on-tap/${SLUG}`);
  await db.from("study_apps").delete().eq("slug", SLUG);
}

test("Giao cho con: a Xưởng app for a date range becomes a dated bài bổ sung", async ({
  page,
}) => {
  await cleanup();
  const db = admin();
  const { data: kid } = await db
    .from("profiles")
    .select("id, family_id, display_name")
    .eq("role", "child")
    .order("created_at")
    .limit(1)
    .single();
  const childId = kid?.id as string;
  try {
    const ins = await db
      .from("study_apps")
      .insert({
        family_id: kid?.family_id,
        child_id: childId,
        slug: SLUG,
        title: TITLE,
        file_path: `${kid?.family_id}/${SLUG}.html`,
      });
    expect(ins.error).toBeNull();

    await login(page, env.parentEmail, env.parentPassword);
    await page.goto("/parent/on-tap");
    const row = page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ hasText: TITLE })
      .first();
    await row.getByRole("button", { name: "Giao cho con" }).click();
    const form = row.getByRole("form", { name: `Giao ${TITLE}` });
    const today = localDate(new Date());
    const until = addDays(today, 2);
    await form.getByLabel("Đến hết ngày").fill(until);
    await form.getByLabel("Tối thiểu mỗi ngày (phút)").fill("15");
    // CI serves the app at http://localhost:3100, and a task link must have a real domain (the
    // schema refuses "localhost"; production has one). Swap the host in the request only.
    await page.route("**/api/admin/templates", async (route) => {
      const body = route.request().postData() ?? "";
      await route.continue({ postData: body.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/g, "https://launcher.example") });
    });
    await form.getByRole("button", { name: "Giao bài" }).click();
    // Saved in the database, or the form's own error (shown in the failure message).
    await expect
      .poll(
        async () => {
          const alert = row.getByRole("alert");
          if ((await alert.count()) > 0) return `alert: ${await alert.first().innerText()}`;
          const { data } = await db.from("task_templates").select("id").eq("child_id", childId).like("deep_link", `%/on-tap/${SLUG}`);
          return (data ?? []).length > 0 ? "saved" : "waiting";
        },
        { timeout: 15_000 },
      )
      .toBe("saved");
    await expect(row.getByRole("button", { name: /Đã giao cho .* · Giao thêm/ })).toBeVisible({ timeout: 10_000 });

    const { data: tpl } = await db
      .from("task_templates")
      .select("*")
      .eq("child_id", childId)
      .like("deep_link", `%/on-tap/${SLUG}`)
      .single();
    expect(tpl).toMatchObject({
      part: "extra",
      title: `Ôn thi · ${TITLE}`,
      min_minutes: 15,
      active_from: today,
      active_until: until,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
    });

    const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    await expect(
      row.getByRole("list", { name: `Đã giao ${TITLE}` }),
    ).toContainText(`${dm(today)} → ${dm(until)}`);

    // A reversed range is refused by the server too.
    const bad = await page.request.post("/api/admin/templates", {
      data: {
        childId,
        part: "extra",
        title: "x",
        weekdays: [1],
        activeFrom: until,
        activeUntil: today,
      },
    });
    expect(bad.status()).toBe(400);

    await page.goto(`/parent/templates?con=${childId}`);
    await expect(
      page
        .getByRole("main")
        .getByText(`Khoảng ngày: ${dm(today)} → ${dm(until)}`),
    ).toBeVisible();
  } finally {
    await cleanup();
  }
});
