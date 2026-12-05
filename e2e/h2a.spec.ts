import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { e2eEnv } from "./env";
import { localDate } from "../lib/time";

/**
 * H2a — the study log fills from what the children already do. Self-contained (helpers as in
 * r8a.spec.ts; flow.spec.ts runs first and creates the family and the child). Every row added
 * here is removed in `finally` (study_log lines may be deleted by service_role, never updated).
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
  const password = `H2a-${randomBytes(9).toString("base64url")}`;
  expect((await db.auth.admin.updateUserById(childId, { password })).error).toBeNull();
  return { email: data.user?.email ?? "", password };
}

test.describe.configure({ mode: "serial" });

test("H2a Sổ học tập: Xong writes one Tự khai line with server minutes; Đạt / Chưa đạt add reviews; a self-report is logged once, child only", async ({ browser }) => {
  const vnHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  test.skip(vnHour < 1, "a 25-minute-old run would start yesterday in Vietnam");
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id").eq("role", "child").single();
  const childId = kid?.id as string;
  const familyId = kid?.family_id as string;
  const today = localDate(new Date());
  const title = "H2a Đọc sách tiếng Anh";
  const { data: tpl, error: tplErr } = await db
    .from("task_templates")
    .insert({ family_id: familyId, child_id: childId, part: "skill", title, weekdays: [1, 2, 3, 4, 5, 6, 7], min_minutes: 20 })
    .select("id")
    .single();
  expect(tplErr).toBeNull();
  const { data: before } = await db.from("day_sessions").select("*").eq("child_id", childId).eq("local_date", today).maybeSingle();
  const clientId = randomUUID();
  let runId = "";
  const kCtx = await browser.newContext();
  const pCtx = await browser.newContext();
  try {
    const { data: run, error } = await db
      .from("task_runs")
      .insert({ family_id: familyId, child_id: childId, local_date: today, source: "template", template_id: tpl?.id, started_at: new Date(Date.now() - 25 * 60_000).toISOString() })
      .select("id")
      .single();
    expect(error).toBeNull();
    runId = run?.id as string;

    const k = await kCtx.newPage();
    const { email, password } = await childLogin(childId);
    await login(k, email, password);
    expect((await k.request.post("/api/tasks/finish", { data: { runId } })).status()).toBe(200);
    const line = async () =>
      (await db.from("study_log").select("id, source, provenance, active_minutes, title, local_date").eq("child_id", childId).eq("report_key", `run:${runId}`).maybeSingle()).data;
    await expect.poll(async () => (await line())?.provenance ?? null).toBe("self");
    const l = await line();
    expect(l).toMatchObject({ source: "parent", title, local_date: today });
    expect(l?.active_minutes).toBeGreaterThanOrEqual(24);
    expect(l?.active_minutes).toBeLessThanOrEqual(26);

    const p = await pCtx.newPage();
    await login(p, env.parentEmail, env.parentPassword);
    expect((await p.request.patch(`/api/admin/runs/${runId}`, { data: { verdict: "ok" } })).status()).toBe(200);
    expect((await p.request.patch(`/api/admin/runs/${runId}`, { data: { verdict: "not_ok" } })).status()).toBe(200);
    expect((await p.request.patch(`/api/admin/runs/${runId}`, { data: { verdict: null } })).status()).toBe(200);
    const { data: reviews } = await db.from("study_log_reviews").select("decision").eq("log_id", l?.id as string).order("created_at");
    expect(reviews?.map((r) => r.decision)).toEqual(["confirmed", "rejected"]);
    expect((await db.from("study_log").select("id").eq("child_id", childId).eq("report_key", `run:${runId}`)).data).toHaveLength(1);

    const body = { kind: "doc-sach", note: "Truyện tranh", minutes: 30, clientId };
    expect((await k.request.post("/api/desk/self-report", { data: body })).status()).toBe(200);
    expect((await k.request.post("/api/desk/self-report", { data: body })).status()).toBe(200);
    const { data: selfRows } = await db.from("study_log").select("title, provenance, active_minutes").eq("child_id", childId).eq("report_key", `self:${clientId}`);
    expect(selfRows).toEqual([{ title: "Đọc sách: Truyện tranh", provenance: "self", active_minutes: 30 }]);
    expect((await k.request.post("/api/desk/self-report", { data: { ...body, minutes: 181, clientId: randomUUID() } })).status()).toBe(400);
    expect((await p.request.post("/api/desk/self-report", { data: { ...body, clientId: randomUUID() } })).status()).toBe(403);
  } finally {
    await kCtx.close();
    await pCtx.close();
    await db.from("study_log").delete().eq("child_id", childId).in("report_key", [`run:${runId}`, `self:${clientId}`]);
    await db.from("task_runs").delete().eq("template_id", tpl?.id as string);
    await db.from("task_templates").delete().eq("id", tpl?.id as string);
    if (before) await db.from("day_sessions").upsert(before, { onConflict: "child_id,local_date" });
    else await db.from("day_sessions").delete().eq("child_id", childId).eq("local_date", today);
  }
});
