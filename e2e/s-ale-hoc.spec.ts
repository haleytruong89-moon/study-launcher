import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { admin, byCall, byPsql, env, login } from "./helpers";

/**
 * Học theo kỹ năng (ALE pilot, SQL 0036 + 0039). A SYNTHETIC catalog (scripts/ale-import fixture, no
 * real content) is imported for the parent's family with the real importer; then:
 * parent turns the engine on → opens a program for the child → approves a skill → the child answers,
 * sees the solution, self-checks → the parent confirms → the child's skill shows 1 confirmed day.
 * The child cannot use the parent pages or routes. ALE rows are append-only, so the test is written to
 * tolerate a retry of its setup steps (turn on, enrol, approve accept "already done").
 */

const PROGRAM = "FX-PROG";
const SKILL = "FX-S1";

function importFixture(familyId: string) {
  const dbUrl = process.env.E2E_DB_URL ?? "";
  expect(dbUrl, "E2E_DB_URL (local Supabase) is needed to import the synthetic ALE catalog").not.toBe("");
  const work = mkdtempSync(join(tmpdir(), "ale-e2e-"));
  try {
    execFileSync("python3", ["-I", "scripts/ale-import/make_fixture_pack.py", join(work, "pack")]);
    execFileSync("python3", [
      "-I", "scripts/ale-import/ale_import.py", "--pack", join(work, "pack"), "--family", familyId, "--out", join(work, "plan"), "--skip-manifest",
    ]);
    const plan = JSON.parse(readFileSync(join(work, "plan", "plan.json"), "utf8")) as { batch_key: string; source_lock_sha256: string };
    execFileSync(
      "psql",
      [dbUrl, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-v", `family=${familyId}`, "-v", `batch_key=${plan.batch_key}`, "-v", `lock_sha=${plan.source_lock_sha256}`,
        "-f", "scripts/ale-import/apply.sql"],
      { input: readFileSync(join(work, "plan", "plan.jsonl")) },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function child(): Promise<{ id: string; name: string; familyId: string; email: string; password: string }> {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id, display_name").eq("role", "child").order("created_at").limit(1).single();
  const { data } = await db.auth.admin.getUserById(kid?.id as string);
  const password = `Ale-${randomBytes(9).toString("base64url")}`;
  expect((await db.auth.admin.updateUserById(kid?.id as string, { password })).error).toBeNull();
  return { id: kid?.id as string, name: kid?.display_name as string, familyId: kid?.family_id as string, email: data.user?.email ?? "", password };
}

async function tapAll(page: Page, name: string) {
  const buttons = page.getByRole("button", { name, exact: true });
  for (let i = 0; i < (await buttons.count()); i++) await buttons.nth(i).click();
}

test("Học theo kỹ năng: parent opens a skill, child practises and self-checks, parent confirms", async ({ browser }) => {
  const kid = await child();
  importFixture(kid.familyId);
  expect(byPsql(`select count(*) from ale.question_versions where family_id = '${kid.familyId}' and program_id = '${PROGRAM}'`)).toBe("2");

  // Parent: turn on, open the program for the child, approve skill FX-S1 (one question).
  const pCtx = await browser.newContext();
  const p = await pCtx.newPage();
  p.on("dialog", (d) => void d.accept());
  await login(p, env.parentEmail, env.parentPassword);
  await p.goto("/parent/hoc");
  const setup = p.getByRole("button", { name: "Bật cho gia đình (tôi quản lý và duyệt)" });
  if (await setup.isVisible()) await setup.click();
  await expect(p.getByRole("heading", { name: "Chương trình của từng con" })).toBeVisible();

  const box = p.getByRole("group", { name: `Chương trình của ${kid.name}` }).getByRole("checkbox", { name: new RegExp(PROGRAM) });
  if (!(await box.isChecked())) {
    await box.check();
    await p.getByRole("group", { name: `Chương trình của ${kid.name}` }).getByRole("button", { name: "Lưu" }).click();
    await expect(p.getByText("Đã lưu.")).toBeVisible();
  }

  await p.goto(`/parent/hoc/duyet/${PROGRAM}/${SKILL}`);
  await expect(p.getByText("Synthetic prompt FX-Q1-v01")).toBeVisible();
  const approve = p.getByRole("button", { name: "Duyệt và mở 1 câu cho con" });
  if (await approve.isVisible()) {
    await approve.click();
    await expect(p.getByText("Đã duyệt và mở cho con.")).toBeVisible();
  }
  expect(byPsql(`select catalog_status from ale.question_versions where family_id = '${kid.familyId}' and version_id = 'FX-Q1-v01'`)).toBe("published");
  expect(byPsql(`select catalog_status from ale.question_versions where family_id = '${kid.familyId}' and version_id = 'FX-Q2-v01'`)).toBe("review");

  // Child: the skill is listed; answer, see the solution, self-check.
  const cCtx = await browser.newContext();
  const c = await cCtx.newPage();
  await login(c, kid.email, kid.password);
  await c.goto("/hoc");
  await expect(c.getByRole("heading", { name: "Học theo kỹ năng" })).toBeVisible();
  await expect(c.getByRole("link", { name: /Skill one/ })).toBeVisible();
  await expect(c.getByRole("link", { name: /Skill two/ })).toHaveCount(0); // not approved yet
  await c.getByRole("link", { name: /Skill one/ }).click();
  await expect(c.getByText("Synthetic prompt FX-Q1-v01")).toBeVisible();
  await expect(c.getByText("synthetic answer")).toHaveCount(0); // no key before submitting
  await c.getByPlaceholder(/Viết các bước làm/).fill("Em làm như sau: bước 1, bước 2.");
  await c.getByRole("button", { name: "Nộp bài" }).click();
  await expect(c.getByText("Lời giải để em đối chiếu")).toBeVisible();
  await expect(c.getByText("synthetic answer")).toBeVisible();
  await tapAll(c, "Đủ");
  await c.getByRole("button", { name: "Gửi tự chấm" }).click();
  await expect(c.getByRole("button", { name: "Câu tiếp theo →" })).toBeVisible();

  // A self-check alone never counts: the skill shows 0 confirmed days.
  await c.goto("/hoc");
  await expect(c.getByRole("link", { name: /Skill one/ })).toContainText("đạt 0/3 ngày");

  // The child cannot reach the parent's side.
  expect(await byCall(c, "POST", "/api/ale/admin/approve", { programId: PROGRAM, skillId: "FX-S2" })).toBe(403);
  expect(await byCall(c, "POST", "/api/ale/admin/enroll", { childId: kid.id, programIds: [] })).toBe(403);

  // Parent confirms full marks.
  await p.goto("/parent/hoc/xac-nhan");
  await expect(p.getByText("Em làm như sau: bước 1, bước 2.")).toBeVisible();
  await tapAll(p, "Đủ");
  await p.getByRole("button", { name: "Xác nhận" }).click();
  await expect(p.getByText("Không có bài nào chờ xác nhận.")).toBeVisible();
  expect(byPsql(`select count(*) from ale.attempt_reviews r join ale.attempts a on a.id = r.attempt_id
                 where a.student_id = '${kid.id}' and r.kind = 'parent' and r.total = 100`)).not.toBe("0");

  await c.goto("/hoc");
  await expect(c.getByRole("link", { name: /Skill one/ })).toContainText("đạt 1/3 ngày");

  await pCtx.close();
  await cCtx.close();
});
