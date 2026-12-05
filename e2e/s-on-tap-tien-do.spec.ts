import { randomBytes } from "node:crypto";
import { expect, test, type Browser } from "@playwright/test";
import { admin, login } from "./helpers";

/**
 * Đồng bộ tiến độ ôn tập (H6a, SQL 0035): a review app at /on-tap/<slug> may fetch its progress at
 * /api/on-tap/tien-do/<slug> (and nothing else of the Launcher). Two "devices" (two browser
 * contexts) of the same child send overlapping events; each then reads the union. Self-contained
 * (flow.spec.ts creates the family and the child); the app, its file and its progress are removed.
 */

const SLUG = "e2e-tien-do";

// The app sends the events in ?ev=a,b,c, reads its progress back, then tries another API.
const APP_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Tiến độ thử</title></head><body>
<p id="post">…</p><p id="get">…</p><p id="other">…</p>
<script>
var url = "/api/on-tap/tien-do/${SLUG}";
var ids = (new URLSearchParams(location.search).get("ev") || "").split(",").filter(Boolean);
var t = Date.now();
var events = ids.map(function (id, i) { return { id: id, ts: t + i, kind: "answer" }; });
fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: events }) })
  .then(function (r) { return r.json(); })
  .then(function (j) { document.getElementById("post").textContent = "moi=" + j.moi; return fetch(url); })
  .then(function (r) { return r.json(); })
  .then(function (j) { document.getElementById("get").textContent = j.events.map(function (e) { return e.id; }).sort().join(","); })
  .catch(function (e) { document.getElementById("get").textContent = "lỗi " + e; })
  .then(function () { return fetch("/api/health"); })
  .then(function () { document.getElementById("other").textContent = "mở được API khác"; },
        function () { document.getElementById("other").textContent = "API khác bị chặn"; });
</script></body></html>`;

async function cleanup() {
  const db = admin();
  await db.from("study_app_progress").delete().eq("slug", SLUG);
  const { data } = await db.from("study_apps").select("id, file_path").eq("slug", SLUG);
  for (const row of data ?? []) {
    await db.storage.from("study-apps").remove([row.file_path as string]);
    await db.from("study_apps").delete().eq("id", row.id);
  }
}

async function childLogin(): Promise<{ id: string; familyId: string; email: string; password: string }> {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id").eq("role", "child").order("created_at").limit(1).single();
  const { data } = await db.auth.admin.getUserById(kid?.id as string);
  const password = `TienDo-${randomBytes(9).toString("base64url")}`;
  expect((await db.auth.admin.updateUserById(kid?.id as string, { password })).error).toBeNull();
  return { id: kid?.id as string, familyId: kid?.family_id as string, email: data.user?.email ?? "", password };
}

async function device(browser: Browser, email: string, password: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, email, password);
  return { ctx, page };
}

test("Tiến độ ôn tập: two devices merge, only the progress path is open, signed out → 401", async ({ browser, baseURL, request }) => {
  await cleanup();
  try {
    const kid = await childLogin();
    const db = admin();
    const path = `${kid.familyId}/${SLUG}-${randomBytes(6).toString("hex")}.html`;
    expect((await db.storage.from("study-apps").upload(path, Buffer.from(APP_HTML), { contentType: "text/html" })).error).toBeNull();
    expect((await db.from("study_apps").insert({ family_id: kid.familyId, slug: SLUG, title: "Tiến độ thử", file_path: path })).error).toBeNull();

    // Signed out: the API says 401, nothing cached.
    const anon = await request.get(`/api/on-tap/tien-do/${SLUG}`);
    expect(anon.status()).toBe(401);
    expect(anon.headers()["cache-control"]).toContain("no-store");

    // Device 1 (iPad, afternoon): a, b, c.
    const ipad = await device(browser, kid.email, kid.password);
    const res = await ipad.page.goto(`/on-tap/${SLUG}?ev=a1,b2,c3`);
    expect(res?.headers()["content-security-policy"]).toContain(`connect-src ${new URL(baseURL ?? "").origin}/api/on-tap/tien-do/;`);
    await expect(ipad.page.locator("#post")).toHaveText("moi=3");
    await expect(ipad.page.locator("#get")).toHaveText("a1,b2,c3");
    await expect(ipad.page.locator("#other")).toHaveText("API khác bị chặn");

    // Device 2 (laptop, night): b, c again + d. Only d is new; the union comes back.
    const laptop = await device(browser, kid.email, kid.password);
    await laptop.page.goto(`/on-tap/${SLUG}?ev=b2,c3,d4`);
    await expect(laptop.page.locator("#post")).toHaveText("moi=1");
    await expect(laptop.page.locator("#get")).toHaveText("a1,b2,c3,d4");

    // Back on the iPad: the same union.
    await ipad.page.goto(`/on-tap/${SLUG}`);
    await expect(ipad.page.locator("#get")).toHaveText("a1,b2,c3,d4");

    const { count } = await db.from("study_app_progress").select("event_id", { count: "exact", head: true }).eq("slug", SLUG).eq("profile_id", kid.id);
    expect(count).toBe(4);

    // The app turned off: the child's progress route says 404.
    await db.from("study_apps").update({ active: false }).eq("slug", SLUG);
    const off = await laptop.page.evaluate(async (u) => (await fetch(u)).status, `/api/on-tap/tien-do/${SLUG}`);
    expect(off).toBe(404);

    await ipad.ctx.close();
    await laptop.ctx.close();
  } finally {
    await cleanup();
  }
});
