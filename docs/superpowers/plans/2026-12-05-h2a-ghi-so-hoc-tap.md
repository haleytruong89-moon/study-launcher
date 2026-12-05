# H2a Ghi Sổ học tập từ việc hiện có Implementation Plan

> **For agentic workers:** Implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Start filling the study log (`public.study_log`, SQL 0032) with real data from what the children already do in the Launcher, add the child's "Tự ghi việc ngoài app" route, and the family switch for Bàn làm việc. No screen changes.

**Architecture:** Two pure modules turn a finished task run or a self-report into one study-log line (`lib/desk/runLine.ts`, `lib/desk/selfReport.ts`). One server module writes lines once (insert on conflict do nothing) and parents' verdicts as reviews (`lib/desk/log.ts`); it never throws, so logging can never break finishing a task or grading it. Four existing routes call it after their own write; one new route takes the child's self-report. SQL 0034 adds `family_settings.desk_enabled` (default off; read from H2b).

**Tech Stack:** Next.js route handlers, Supabase (service_role on the server only), zod 4, Vitest, Playwright e2e.

**Renumbered 05/12/2026:** the migration is 0034 (0033 went to the tutor's Launcher views, #119).

**Spec:** `docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md` §4.4, §5, §7 (H2); parent decisions 05/12/2026 for H2: 1A, 2B, 3A ("Góc học tập" name kept), 4A (study_apps already has `child_id`).

## Global Constraints

- **No change to lock/unlock, day state, finishing rules or any screen.** Logging runs after the route's own write and is best-effort: `logRun` catches and logs every error.
- Children never write business tables directly: lines are written by the server with service_role.
- A Launcher task the child times with Bắt đầu/Xong (bài bổ sung, kỹ năng, làm thêm): `source = 'parent'`, `provenance = 'self'` (decision 1A, label "Tự khai"); the parent's Đạt adds a `confirmed` review (label becomes "Bố mẹ xác nhận"), Chưa đạt a `rejected` review. Clearing a verdict adds nothing (reviews are append-only; latest wins).
- Bài trên lớp (homework): `source = 'school'`, `provenance = 'parent'` (waits for a parent); "Nhờ bố mẹ xem" ok and "Con đã làm" add a `confirmed` review at once.
- Minutes of a timed task: server `done_at − started_at`, whole minutes, capped 180. A line is written once per run: `report_key = 'run:<run id>'`.
- Self-report: `source = provenance = 'self'`, `report_key = 'self:<clientId>'` (a resent form is logged once), ≤ 20 per child per day (429), minutes 0–180, note ≤ 80 characters.
- Migration 0034: additive, idempotent, one transaction; test in `supabase/tests/rls_test.sql`; `bash scripts/test-db.sh` green.
- One branch `feature/h2a-ghi-so-hoc-tap`, one PR into `main`. Do not merge.

## Review Focus

- **Logging fails** (database hiccup): the child's Xong and the parent's Đạt still succeed; only a console error. `logRun` wraps everything in try/catch.
- **The child presses Xong twice / the parent grades twice:** one line (unique key); each grading adds one review, the latest wins.
- **A run finished before this deploy** gets its line the first time a parent grades it (logRun reads the run, writes the line if missing, then the review).

## File structure

| File | Responsibility |
|---|---|
| `lib/desk/runLine.ts` | Pure: a finished run → a log line; verdict → review decision; homework title |
| `lib/desk/selfReport.ts` | Pure: self-report schema, kinds, daily limit, → a log line |
| `lib/desk/log.ts` | Server: insert a line once, log a run (+ review), log a self-report with the daily limit |
| `app/api/desk/self-report/route.ts` | Child route for "Tự ghi việc ngoài app" |
| `app/api/tasks/finish/route.ts`, `app/api/admin/runs/[id]/route.ts`, `app/api/admin/runs/[id]/confirm/route.ts`, `app/api/admin/homework/[id]/done/route.ts` | One `await logRun(...)` each after their own write |
| `supabase/migrations/0034_desk_enabled.sql` | `family_settings.desk_enabled` |
| `e2e/h2a.spec.ts` | Finish → line; Đạt / Chưa đạt → reviews; self-report once, limits, child only |

---

### Task 1: A finished run as a log line

**Files:**
- Create: `lib/desk/runLine.ts`
- Test: `tests/deskRunLine.test.ts`

**Interfaces:**
- Consumes: `MAX_ACTIVE_MINUTES` (`lib/desk/report.ts`), `LogSource`, `Provenance` (`lib/desk/types.ts`).
- Produces: `interface LogLine`, `interface RunFacts`, `runLine(run: RunFacts): LogLine`, `reviewFor(verdict: "ok" | "not_ok" | null): "confirmed" | "rejected" | null`, `homeworkTitle(subject: string, note: string | null): string`.

- [ ] **Step 1: Write the failing test** — `tests/deskRunLine.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { homeworkTitle, reviewFor, runLine, type RunFacts } from "@/lib/desk/runLine";

const run = (p: Partial<RunFacts>): RunFacts => ({
  id: "r1", source: "template", localDate: "2026-12-05", startedAt: "2026-12-05T09:00:00Z", doneAt: "2026-12-05T09:25:40Z",
  confirmedBy: null, title: "Nghe tiếng Anh", subject: "English", workRef: "template:t1", ...p,
});

describe("runLine", () => {
  it("logs a timed Launcher task as Tự khai with whole server minutes (1A)", () => {
    expect(runLine(run({}))).toEqual({
      source: "parent", reportKey: "run:r1", workRef: "template:t1", title: "Nghe tiếng Anh", subject: "English",
      activeMinutes: 25, result: "Con bấm Xong", provenance: "self", localDate: "2026-12-05", occurredAt: "2026-12-05T09:25:40Z",
    });
  });
  it("logs homework as bài trên lớp waiting for a parent", () => {
    const l = runLine(run({ source: "homework", workRef: "homework:h1" }));
    expect([l.source, l.provenance, l.result]).toEqual(["school", "parent", "Đã nộp ảnh"]);
    expect(runLine(run({ source: "homework", confirmedBy: "p1" })).result).toBe("Bố mẹ xem vở");
  });
  it("gives 0 minutes without a start, and at most 180", () => {
    expect(runLine(run({ startedAt: null })).activeMinutes).toBe(0);
    expect(runLine(run({ startedAt: "2026-12-05T09:30:00Z" })).activeMinutes).toBe(0);
    expect(runLine(run({ startedAt: "2026-12-05T01:00:00Z" })).activeMinutes).toBe(180);
  });
  it("keeps titles and subjects within the table's limits", () => {
    expect(runLine(run({ title: "x".repeat(200) })).title).toHaveLength(160);
    expect(runLine(run({ title: "  " })).title).toBe("Việc không tên");
    expect(runLine(run({ subject: "  " })).subject).toBeNull();
  });
});

describe("reviewFor", () => {
  it("turns a verdict into a review; clearing adds none", () => {
    expect([reviewFor("ok"), reviewFor("not_ok"), reviewFor(null)]).toEqual(["confirmed", "rejected", null]);
  });
});

describe("homeworkTitle", () => {
  it("is the subject, with the note when there is one", () => {
    expect(homeworkTitle("Văn", null)).toBe("Văn");
    expect(homeworkTitle("Toán ", " Bài 12 trang 34 ")).toBe("Toán · Bài 12 trang 34");
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/deskRunLine.test.ts` → Expected: FAIL, module not found.

- [ ] **Step 3: Write `lib/desk/runLine.ts`**

```ts
import { MAX_ACTIVE_MINUTES } from "./report";
import type { LogSource, Provenance } from "./types";

/**
 * H2a: what the Launcher already records, as study-log lines (spec §4.4, decision 1A of
 * 05/12/2026). A task the child times with Bắt đầu/Xong is "Tự khai" until a parent grades it;
 * homework (bài trên lớp) waits for a parent. Minutes are server minutes between start and Xong.
 * PURE.
 */
export interface LogLine {
  source: LogSource;
  reportKey: string;
  workRef: string | null;
  title: string;
  subject: string | null;
  activeMinutes: number;
  result: string | null;
  provenance: Provenance;
  localDate: string;
  occurredAt: string;
}

export interface RunFacts {
  id: string;
  source: "homework" | "template";
  localDate: string;
  startedAt: string | null;
  doneAt: string;
  confirmedBy: string | null;
  title: string;
  subject: string | null;
  workRef: string | null;
}

const clip = (s: string | null | undefined, max: number): string | null => {
  const t = (s ?? "").trim();
  return t ? t.slice(0, max) : null;
};

export function runLine(run: RunFacts): LogLine {
  const start = run.startedAt ? Date.parse(run.startedAt) : Number.NaN;
  const done = Date.parse(run.doneAt);
  const minutes = Number.isFinite(start) && Number.isFinite(done) && done > start ? Math.floor((done - start) / 60_000) : 0;
  const homework = run.source === "homework";
  return {
    source: homework ? "school" : "parent",
    reportKey: `run:${run.id}`,
    workRef: run.workRef,
    title: clip(run.title, 160) ?? "Việc không tên",
    subject: clip(run.subject, 40),
    activeMinutes: Math.min(MAX_ACTIVE_MINUTES, minutes),
    result: homework ? (run.confirmedBy ? "Bố mẹ xem vở" : "Đã nộp ảnh") : "Con bấm Xong",
    provenance: homework ? "parent" : "self",
    localDate: run.localDate,
    occurredAt: run.doneAt,
  };
}

/** The parent's Đạt / Chưa đạt as a review; clearing the verdict adds none (latest review wins). */
export function reviewFor(verdict: "ok" | "not_ok" | null): "confirmed" | "rejected" | null {
  if (verdict === "ok") return "confirmed";
  if (verdict === "not_ok") return "rejected";
  return null;
}

export function homeworkTitle(subject: string, note: string | null): string {
  const n = note?.trim();
  return n ? `${subject.trim()} · ${n}` : subject.trim();
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/deskRunLine.test.ts` → Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/desk/runLine.ts tests/deskRunLine.test.ts
git commit -m "feat(desk): turn a finished run into a study-log line"
```

---

### Task 2: The child's self-report as a log line

**Files:**
- Create: `lib/desk/selfReport.ts`
- Test: `tests/deskSelfReport.test.ts`

**Interfaces:**
- Consumes: `LogLine` (`lib/desk/runLine.ts`), `localDate` (`lib/time.ts`).
- Produces: `SELF_KINDS`, `SELF_REPORTS_PER_DAY = 20`, `selfReportSchema`, `type SelfReport`, `selfLine(r: SelfReport, now: Date): LogLine`.

- [ ] **Step 1: Write the failing test** — `tests/deskSelfReport.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { SELF_REPORTS_PER_DAY, selfLine, selfReportSchema } from "@/lib/desk/selfReport";

const clientId = "6f1d2b8e-3c4a-4e5f-9a7b-1c2d3e4f5a6b";

describe("selfReportSchema", () => {
  it("accepts a report and trims the note", () => {
    expect(selfReportSchema.parse({ kind: "doc-sach", note: "  Truyện tranh ", minutes: 30, clientId })).toEqual({ kind: "doc-sach", note: "Truyện tranh", minutes: 30, clientId });
    expect(selfReportSchema.parse({ kind: "kiem-tra", minutes: 0, clientId }).note).toBe("");
  });
  it("refuses unknown kinds, more than 180 minutes, long notes and a bad id", () => {
    for (const bad of [
      { kind: "choi-game", minutes: 10, clientId },
      { kind: "doc-sach", minutes: 181, clientId },
      { kind: "doc-sach", minutes: 10, note: "x".repeat(81), clientId },
      { kind: "doc-sach", minutes: 10, clientId: "123" },
    ]) expect(selfReportSchema.safeParse(bad).success).toBe(false);
  });
});

describe("selfLine", () => {
  it("is Tự khai, logged once per form, on the Vietnam date", () => {
    const line = selfLine({ kind: "hoc-them", note: "Toán", minutes: 90, clientId }, new Date("2026-12-05T18:30:00Z"));
    expect(line).toEqual({
      source: "self", reportKey: `self:${clientId}`, workRef: null, title: "Học thêm ở trung tâm: Toán", subject: null,
      activeMinutes: 90, result: "Con tự ghi", provenance: "self", localDate: "2026-12-06", occurredAt: "2026-12-05T18:30:00.000Z",
    });
    expect(selfLine({ kind: "khac", note: "", minutes: 5, clientId }, new Date()).title).toBe("Khác");
    expect(SELF_REPORTS_PER_DAY).toBe(20);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/deskSelfReport.test.ts` → Expected: FAIL, module not found.

- [ ] **Step 3: Write `lib/desk/selfReport.ts`**

```ts
import { z } from "zod";
import { localDate } from "@/lib/time";
import type { LogLine } from "./runLine";

/**
 * "Tự ghi việc ngoài app" (spec §4.4, decisions N2, N3): study the Launcher cannot see (a class
 * at a tutoring centre, a paper book, a test mark). Logged as Tự khai, waits for a parent, never
 * reaches the wallet. A resent form is logged once (clientId). PURE.
 */
export const SELF_KINDS = {
  "hoc-them": "Học thêm ở trung tâm",
  "doc-sach": "Đọc sách",
  "kiem-tra": "Điểm bài kiểm tra",
  khac: "Khác",
} as const;

export const SELF_REPORTS_PER_DAY = 20;

export const selfReportSchema = z.object({
  kind: z.enum(["hoc-them", "doc-sach", "kiem-tra", "khac"]),
  note: z.string().trim().max(80).default(""),
  minutes: z.number().int().min(0).max(180),
  clientId: z.uuid(),
});
export type SelfReport = z.infer<typeof selfReportSchema>;

export function selfLine(r: SelfReport, now: Date): LogLine {
  const label = SELF_KINDS[r.kind];
  return {
    source: "self",
    reportKey: `self:${r.clientId}`,
    workRef: null,
    title: r.note ? `${label}: ${r.note}` : label,
    subject: null,
    activeMinutes: r.minutes,
    result: "Con tự ghi",
    provenance: "self",
    localDate: localDate(now),
    occurredAt: now.toISOString(),
  };
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/deskSelfReport.test.ts` → Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/desk/selfReport.ts tests/deskSelfReport.test.ts
git commit -m "feat(desk): the child's self-report as a study-log line"
```

---

### Task 3: Server writer, hooks in four routes, the self-report route

**Files:**
- Create: `lib/desk/log.ts`, `app/api/desk/self-report/route.ts`
- Modify: `app/api/tasks/finish/route.ts`, `app/api/admin/runs/[id]/route.ts`, `app/api/admin/runs/[id]/confirm/route.ts`, `app/api/admin/homework/[id]/done/route.ts`
- Test: `e2e/h2a.spec.ts` (runs in CI with the local Supabase stack)

**Interfaces:**
- Consumes: `runLine`, `reviewFor`, `homeworkTitle`, `LogLine` (Task 1); `selfLine`, `selfReportSchema`, `SELF_REPORTS_PER_DAY` (Task 2); `createAdminClient` (`lib/supabase/admin.ts`); `requireChild`, `jsonError`, `serverError` (`lib/today/service.ts`).
- Produces: `insertLine(admin, familyId, childId, line): Promise<string | null>`, `logRun(runId: string, review?: { by: string; verdict: "ok" | "not_ok" | null }): Promise<void>` (never throws), `logSelf(ctx: { childId: string; familyId: string }, line: LogLine): Promise<"ok" | "limit">`; route `POST /api/desk/self-report` → 200 `{ ok: true }` · 400 · 401 · 403 (not a child) · 429 (limit).

- [ ] **Step 1: Write the failing e2e test** — `e2e/h2a.spec.ts`

```ts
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
```

- [ ] **Step 2: Typecheck to see it fail**

Run: `npm run typecheck` → Expected: passes (the e2e only uses HTTP); the behaviour fails in CI until Step 3–4 (no line written, `/api/desk/self-report` 404).

- [ ] **Step 3: Write `lib/desk/log.ts`**

```ts
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { homeworkTitle, reviewFor, runLine, type LogLine } from "./runLine";
import { SELF_REPORTS_PER_DAY } from "./selfReport";

/**
 * Writes the study log (public.study_log, SQL 0032) with service_role. A line is written once:
 * insert ... on conflict (child_id, source, report_key) do nothing. logRun never throws: logging
 * must never break finishing or grading a task.
 */
type Admin = ReturnType<typeof createAdminClient>;

export async function insertLine(admin: Admin, familyId: string, childId: string, line: LogLine): Promise<string | null> {
  const row = {
    family_id: familyId,
    child_id: childId,
    source: line.source,
    report_key: line.reportKey,
    work_ref: line.workRef,
    title: line.title,
    subject: line.subject,
    active_minutes: line.activeMinutes,
    result: line.result,
    provenance: line.provenance,
    local_date: line.localDate,
    occurred_at: line.occurredAt,
  };
  const { error } = await admin.from("study_log").upsert(row, { onConflict: "child_id,source,report_key", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const { data, error: readError } = await admin
    .from("study_log")
    .select("id")
    .eq("child_id", childId)
    .eq("source", line.source)
    .eq("report_key", line.reportKey)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  return (data?.id as string | undefined) ?? null;
}

/** The finished run's line (once) and, when a parent graded it, a review. Never throws. */
export async function logRun(runId: string, review?: { by: string; verdict: "ok" | "not_ok" | null }): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: run, error } = await admin
      .from("task_runs")
      .select("id, family_id, child_id, source, local_date, started_at, done_at, confirmed_by, homework_item_id, template_id")
      .eq("id", runId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!run?.done_at) return;
    let title = "Việc";
    let subject: string | null = null;
    let workRef: string | null = null;
    if (run.source === "homework" && run.homework_item_id) {
      const { data: hw } = await admin.from("homework_items").select("subject, note").eq("id", run.homework_item_id).maybeSingle();
      if (hw) {
        title = homeworkTitle(hw.subject as string, (hw.note as string | null) ?? null);
        subject = hw.subject as string;
      }
      workRef = `homework:${run.homework_item_id as string}`;
    } else if (run.template_id) {
      const { data: tpl } = await admin.from("task_templates").select("title, subject").eq("id", run.template_id).maybeSingle();
      if (tpl) {
        title = tpl.title as string;
        subject = (tpl.subject as string | null) ?? null;
      }
      workRef = `template:${run.template_id as string}`;
    }
    const line = runLine({
      id: run.id as string,
      source: run.source as "homework" | "template",
      localDate: run.local_date as string,
      startedAt: (run.started_at as string | null) ?? null,
      doneAt: run.done_at as string,
      confirmedBy: (run.confirmed_by as string | null) ?? null,
      title,
      subject,
      workRef,
    });
    const logId = await insertLine(admin, run.family_id as string, run.child_id as string, line);
    const decision = review ? reviewFor(review.verdict) : null;
    if (review && logId && decision) {
      const { error: revError } = await admin
        .from("study_log_reviews")
        .insert({ family_id: run.family_id, log_id: logId, decision, created_by: review.by });
      if (revError) throw new Error(revError.message);
    }
  } catch (e) {
    console.error("study_log.run failed", e instanceof Error ? e.message : e);
  }
}

/** A self-report line, at most SELF_REPORTS_PER_DAY per child per day. */
export async function logSelf(ctx: { childId: string; familyId: string }, line: LogLine): Promise<"ok" | "limit"> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("study_log")
    .select("id", { count: "exact", head: true })
    .eq("child_id", ctx.childId)
    .eq("source", "self")
    .eq("local_date", line.localDate);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= SELF_REPORTS_PER_DAY) return "limit";
  await insertLine(admin, ctx.familyId, ctx.childId, line);
  return "ok";
}
```

- [ ] **Step 4: Write the route and the four hooks**

`app/api/desk/self-report/route.ts`:

```ts
import { NextResponse } from "next/server";
import { logSelf } from "@/lib/desk/log";
import { selfLine, selfReportSchema } from "@/lib/desk/selfReport";
import { jsonError, requireChild, serverError } from "@/lib/today/service";

/**
 * "Tự ghi việc ngoài app" (H2a): the child notes study the Launcher cannot see. Written by the
 * server as a Tự khai line; a parent confirms it later. Never reaches the wallet (N3).
 */
export async function POST(request: Request) {
  const guard = await requireChild();
  if (!guard.ok) return guard.response;
  const parsed = selfReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Thiếu hoặc sai thông tin.", 400);
  try {
    const result = await logSelf(guard.ctx, selfLine(parsed.data, new Date()));
    if (result === "limit") return jsonError("Hôm nay con đã tự ghi nhiều rồi. Nhờ bố mẹ ghi giúp nhé.", 429);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError("desk.self_report", e);
  }
}
```

`app/api/tasks/finish/route.ts` — import `logRun` and log right after the write:

```ts
import { logRun } from "@/lib/desk/log";
// ...
    await writeFinish(ctx.childId, item, parsed.data.runId, now);
    await logRun(parsed.data.runId); // H2a: study log, best-effort
```

`app/api/admin/runs/[id]/route.ts` — after `writeAudit(ctx, "run.verdict", ...)`:

```ts
import { logRun } from "@/lib/desk/log";
// ...
  await writeAudit(ctx, "run.verdict", { run_id: id.data, child_id: data[0]?.child_id ?? null, verdict });
  await logRun(id.data, { by: ctx.userId, verdict }); // H2a: Đạt / Chưa đạt as a review
```

`app/api/admin/runs/[id]/confirm/route.ts` — in the ok branch, after `writeAudit(ctx, "run.confirm_ok", ...)`:

```ts
import { logRun } from "@/lib/desk/log";
// ...
  await writeAudit(ctx, "run.confirm_ok", { run_id: run.id, child_id: run.child_id });
  await logRun(run.id as string, { by: ctx.userId, verdict: "ok" }); // H2a
```

`app/api/admin/homework/[id]/done/route.ts` — after `writeAudit(ctx, "homework.parent_done", ...)`:

```ts
import { logRun } from "@/lib/desk/log";
// ...
  await writeAudit(ctx, "homework.parent_done", { homework_item_id: item.id, run_id: runId, child_id: item.child_id, subject: item.subject });
  await logRun(runId, { by: ctx.userId, verdict: "ok" }); // H2a
```

- [ ] **Step 5: Check**

Run: `npm run typecheck && npm run lint && npm test` → Expected: green. The e2e runs in CI.

- [ ] **Step 6: Commit**

```bash
git add lib/desk/log.ts app/api/desk/self-report/route.ts app/api/tasks/finish/route.ts "app/api/admin/runs/[id]/route.ts" "app/api/admin/runs/[id]/confirm/route.ts" "app/api/admin/homework/[id]/done/route.ts" e2e/h2a.spec.ts
git commit -m "feat(desk): log finished runs, verdicts and self-reports to the study log"
```

---

### Task 4: SQL 0034 — the family switch

**Files:**
- Create: `supabase/migrations/0034_desk_enabled.sql`
- Modify: `supabase/tests/rls_test.sql` (before the closing `reset role;` / `drop schema test_helpers cascade;`)

- [ ] **Step 1: Write the failing test**

```sql
reset role;
-- 0034 Bàn làm việc switch (H2a): one per family, off by default.
select test_helpers.expect_count('family_settings desk_enabled is off by default',
  (select count(*) from public.family_settings where desk_enabled = false), 2);
```

- [ ] **Step 2: Run it to see it fail** — `bash scripts/test-db.sh` → FAIL: column "desk_enabled" does not exist.

- [ ] **Step 3: Write `supabase/migrations/0034_desk_enabled.sql`**

```sql
-- 0034_desk_enabled.sql — H2a: the family switch for Bàn làm việc (parent decision 05/12/2026:
-- the whole family at once). ADDITIVE and idempotent: one column, off by default. Nothing reads
-- it until H2b; the start page stays as it is. Parents change it with their existing
-- family_settings update rights (RLS unchanged).
alter table public.family_settings
  add column if not exists desk_enabled boolean not null default false;
```

- [ ] **Step 4: Run it to see it pass** — `bash scripts/test-db.sh` → `RLS OK`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0034_desk_enabled.sql supabase/tests/rls_test.sql
git commit -m "feat(db): 0034 family switch for Bàn làm việc (off by default)"
```

---

### Task 5: Docs and PR

- [ ] **Step 1:** Append to `docs/PROGRESS.md`:

```markdown
| 05/12/2026 | H2a Ghi Sổ học tập | `feature/h2a-ghi-so-hoc-tap` → `main`: Xong của con, Đạt / Chưa đạt, "Nhờ bố mẹ xem" và "Con đã làm" ghi vào `study_log` (+ duyệt); route `POST /api/desk/self-report`; SQL 0034 `family_settings.desk_enabled` (tắt). Không đổi màn hình | H2b Bàn làm việc (giữ tên Góc học tập) sau thi | **SQL 0034 tự chạy khi merge**: thêm 1 cột, mặc định tắt |
```

- [ ] **Step 2:** `npm run typecheck && npm run lint && npm test && bash scripts/test-db.sh` → all green.
- [ ] **Step 3:** Commit, push `feature/h2a-ghi-so-hoc-tap`, open the PR (Vietnamese: làm gì · cách thử · **SQL 0034** · tiêu chí).

## Self-review

- Spec §4.4 labels → Task 1 (`self` for timed tasks, `parent` for homework), Task 2 (`self`). §5 append-only and reviews → Task 3 (`insertLine` do-nothing, reviews appended). Decision 1A → Task 1 + Task 3 (verdict hooks). 2B → Task 4 (family column). 3A, 4A → H2b (no change here).
- Names: `LogLine`, `RunFacts`, `runLine`, `reviewFor`, `homeworkTitle`, `selfReportSchema`, `selfLine`, `SELF_REPORTS_PER_DAY`, `insertLine`, `logRun`, `logSelf` — consistent across tasks.
