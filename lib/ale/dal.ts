import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentUser } from "@/lib/auth";
import {
  correctOptionId,
  pickNext,
  skillProgress,
  toStudentQuestion,
  type CheckRow,
  type Criterion,
  type SkillProgress,
  type StudentQuestion,
} from "@/lib/ale/rules";

/**
 * ALE data access (ALE-DEV-05). The ONLY place that reads or writes schema `ale`. Every function takes
 * the server-derived actor and scopes each query by family (+ student / program) itself; the browser
 * never names a family or a role. Uses service_role, so the checks here are the authorization; RLS
 * (0036/0038) stays as the second line for anything a browser could read directly.
 *
 * Needs `ale` in the project's exposed schemas (Supabase > Data API), like `tutor`.
 */

export type AleRole = "owner" | "reviewer" | "student";

export interface AleActor {
  userId: string;
  familyId: string;
  launcherRole: "parent" | "child";
  roles: Set<AleRole>;
}

export class AleError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

function ale() {
  return createAdminClient().schema("ale");
}

function must<T>(res: { data: T; error: { message: string } | null }, where: string): T {
  if (res.error) throw new Error(`${where}: ${res.error.message}`);
  return res.data;
}

export async function getActor(me: CurrentUser | null): Promise<AleActor | null> {
  if (!me?.profile) return null;
  const rows = must(
    await ale().from("memberships").select("role").eq("family_id", me.profile.family_id).eq("user_id", me.profile.id).is("ended_at", null),
    "memberships",
  ) as { role: AleRole }[];
  return { userId: me.profile.id, familyId: me.profile.family_id, launcherRole: me.profile.role, roles: new Set(rows.map((r) => r.role)) };
}

export function requireRole(actor: AleActor | null, role: AleRole): AleActor {
  if (!actor) throw new AleError("Bạn chưa đăng nhập.", 403);
  if (!actor.roles.has(role)) throw new AleError("Bạn chưa được cấp quyền này trong Học theo kỹ năng.", 403);
  return actor;
}

// ---------------------------------------------------------------------------------------------------
// Setup and grants (parent)

/** True when someone in the family already holds the owner grant. */
export async function familyHasOwner(familyId: string): Promise<boolean> {
  const rows = must(await ale().from("memberships").select("user_id").eq("family_id", familyId).eq("role", "owner").is("ended_at", null).limit(1), "owner");
  return (rows as unknown[]).length > 0;
}

/**
 * First explicit grant (parent decision 2, 12/12/2026): a Launcher parent turns the engine on for the
 * family and becomes owner + reviewer. Only allowed while the family has no owner; later grants come
 * from an owner.
 */
export async function claimOwner(me: CurrentUser): Promise<void> {
  if (!me.profile || me.profile.role !== "parent") throw new AleError("Chỉ bố mẹ bật được.", 403);
  if (await familyHasOwner(me.profile.family_id)) throw new AleError("Gia đình đã có người quản lý.", 409);
  const fam = me.profile.family_id;
  must(
    await ale().from("memberships").insert([
      { family_id: fam, user_id: me.profile.id, role: "owner", granted_by: me.profile.id },
      { family_id: fam, user_id: me.profile.id, role: "reviewer", granted_by: me.profile.id },
    ]),
    "claim owner",
  );
}

export interface ProgramRow {
  program_id: string;
  subject_pack: string;
  title: string;
  exam_date: string | null;
  status: string | null;
  question_count: number;
  published_count: number;
}

export async function listPrograms(familyId: string): Promise<ProgramRow[]> {
  const [programs, subjects, qs] = await Promise.all([
    ale().from("programs").select("program_id, subject_pack, status, payload").eq("family_id", familyId).order("program_id"),
    ale().from("subject_packs").select("subject_pack, title").eq("family_id", familyId),
    ale().from("question_versions").select("program_id, catalog_status").eq("family_id", familyId).limit(10000),
  ]);
  const titles = new Map((must(subjects, "subjects") as { subject_pack: string; title: string }[]).map((s) => [s.subject_pack, s.title]));
  const counts = new Map<string, { all: number; pub: number }>();
  for (const q of must(qs, "questions") as { program_id: string; catalog_status: string }[]) {
    const c = counts.get(q.program_id) ?? { all: 0, pub: 0 };
    c.all += 1;
    if (q.catalog_status === "published") c.pub += 1;
    counts.set(q.program_id, c);
  }
  return (must(programs, "programs") as { program_id: string; subject_pack: string; status: string | null; payload: Record<string, unknown> }[]).map((p) => ({
    program_id: p.program_id,
    subject_pack: p.subject_pack,
    title: titles.get(p.subject_pack) ?? p.subject_pack,
    exam_date: typeof p.payload.exam_date === "string" && p.payload.exam_date ? p.payload.exam_date : null,
    status: p.status,
    question_count: counts.get(p.program_id)?.all ?? 0,
    published_count: counts.get(p.program_id)?.pub ?? 0,
  }));
}

export interface ChildEnrollment {
  childId: string;
  displayName: string;
  isStudent: boolean;
  programs: string[];
}

export async function listChildEnrollments(owner: AleActor): Promise<ChildEnrollment[]> {
  requireRole(owner, "owner");
  const db = createAdminClient();
  const [kids, members, enr] = await Promise.all([
    db.from("profiles").select("id, display_name").eq("family_id", owner.familyId).eq("role", "child").order("display_name"),
    ale().from("memberships").select("user_id").eq("family_id", owner.familyId).eq("role", "student").is("ended_at", null),
    ale().from("enrollments").select("student_id, program_id").eq("family_id", owner.familyId).is("ended_at", null),
  ]);
  const students = new Set((must(members, "members") as { user_id: string }[]).map((m) => m.user_id));
  const progs = new Map<string, string[]>();
  for (const e of must(enr, "enrollments") as { student_id: string; program_id: string }[]) {
    progs.set(e.student_id, [...(progs.get(e.student_id) ?? []), e.program_id]);
  }
  return (must(kids, "children") as { id: string; display_name: string }[]).map((k) => ({
    childId: k.id,
    displayName: k.display_name,
    isStudent: students.has(k.id),
    programs: progs.get(k.id) ?? [],
  }));
}

/**
 * Sets a child's programs exactly to `programIds` (owner only): grants the student role if needed,
 * adds missing enrollments, ends removed ones (ended_at; history kept).
 */
export async function setChildPrograms(owner: AleActor, childId: string, programIds: string[]): Promise<void> {
  requireRole(owner, "owner");
  const db = createAdminClient();
  const kid = must(await db.from("profiles").select("id").eq("id", childId).eq("family_id", owner.familyId).eq("role", "child").maybeSingle(), "child");
  if (!kid) throw new AleError("Không tìm thấy con trong gia đình.", 404);
  const known = new Set((await listPrograms(owner.familyId)).filter((p) => p.status !== "Future").map((p) => p.program_id));
  for (const p of programIds) if (!known.has(p)) throw new AleError(`Chương trình ${p} không mở được.`, 400);

  const member = must(
    await ale().from("memberships").select("user_id").eq("family_id", owner.familyId).eq("user_id", childId).eq("role", "student").is("ended_at", null).maybeSingle(),
    "student",
  );
  if (!member && programIds.length > 0) {
    // A grant that was ended earlier keeps its row (append-only): a new grant is not possible on the same key,
    // so re-open by clearing ended_at (the only mutable column).
    const old = must(await ale().from("memberships").select("user_id").eq("family_id", owner.familyId).eq("user_id", childId).eq("role", "student").maybeSingle(), "old grant");
    if (old) must(await ale().from("memberships").update({ ended_at: null }).eq("family_id", owner.familyId).eq("user_id", childId).eq("role", "student"), "reopen grant");
    else must(await ale().from("memberships").insert({ family_id: owner.familyId, user_id: childId, role: "student", granted_by: owner.userId }), "grant");
  }

  const current = must(await ale().from("enrollments").select("program_id, ended_at").eq("family_id", owner.familyId).eq("student_id", childId), "enrollments") as {
    program_id: string;
    ended_at: string | null;
  }[];
  const want = new Set(programIds);
  for (const row of current) {
    if (row.ended_at === null && !want.has(row.program_id)) {
      must(await ale().from("enrollments").update({ ended_at: new Date().toISOString() }).eq("family_id", owner.familyId).eq("student_id", childId).eq("program_id", row.program_id), "end enrollment");
    }
    if (row.ended_at !== null && want.has(row.program_id)) {
      must(await ale().from("enrollments").update({ ended_at: null }).eq("family_id", owner.familyId).eq("student_id", childId).eq("program_id", row.program_id), "reopen enrollment");
    }
  }
  const have = new Set(current.map((r) => r.program_id));
  const add = programIds.filter((p) => !have.has(p)).map((p) => ({ family_id: owner.familyId, student_id: childId, program_id: p, approved_by: owner.userId }));
  if (add.length) must(await ale().from("enrollments").insert(add), "enroll");
}

// ---------------------------------------------------------------------------------------------------
// Content review (parent approves a skill's questions as a group)

export interface SkillRow {
  skill_id: string;
  name: string;
  total: number;
  review: number;
  published: number;
  held: number;
}

interface QRow {
  version_id: string;
  primary_skill: string | null;
  catalog_status: string;
  hold_refs: string[];
  mode: string;
  difficulty: number | null;
}

async function programQuestions(familyId: string, programId: string): Promise<QRow[]> {
  return must(
    await ale()
      .from("question_versions")
      .select("version_id, primary_skill, catalog_status, hold_refs, mode, difficulty")
      .eq("family_id", familyId)
      .eq("program_id", programId)
      .limit(5000),
    "questions",
  ) as QRow[];
}

export async function listSkills(familyId: string, programId: string): Promise<SkillRow[]> {
  const [qs, skills] = await Promise.all([
    programQuestions(familyId, programId),
    ale().from("skills").select("skill_id, name").eq("family_id", familyId),
  ]);
  const names = new Map((must(skills, "skills") as { skill_id: string; name: string }[]).map((s) => [s.skill_id, s.name]));
  const by = new Map<string, SkillRow>();
  for (const q of qs) {
    const id = q.primary_skill ?? "(khác)";
    const r = by.get(id) ?? { skill_id: id, name: names.get(id) ?? id, total: 0, review: 0, published: 0, held: 0 };
    r.total += 1;
    if (q.hold_refs.length > 0) r.held += 1;
    if (q.catalog_status === "review") r.review += 1;
    if (q.catalog_status === "published") r.published += 1;
    by.set(id, r);
  }
  return [...by.values()].sort((a, b) => a.skill_id.localeCompare(b.skill_id));
}

export interface ReviewItem {
  version_id: string;
  status: string;
  held: boolean;
  mode: string;
  question: StudentQuestion;
  answer: string | null;
  steps: string[];
  criteria: Criterion[];
}

async function privateOf(familyId: string, versionIds: string[]): Promise<Map<string, Record<string, unknown>>> {
  if (versionIds.length === 0) return new Map();
  const rows = must(await ale().from("question_private").select("version_id, envelope").eq("family_id", familyId).in("version_id", versionIds), "private") as {
    version_id: string;
    envelope: { record?: { private?: Record<string, unknown> } };
  }[];
  return new Map(rows.map((r) => [r.version_id, r.envelope.record?.private ?? {}]));
}

async function criteriaOf(familyId: string, versionIds: string[]): Promise<Map<string, Criterion[]>> {
  if (versionIds.length === 0) return new Map();
  const rows = must(
    await ale().from("rubric_criteria").select("version_id, criterion_id, label, max_score").eq("family_id", familyId).in("version_id", versionIds).order("criterion_id"),
    "criteria",
  ) as (Criterion & { version_id: string })[];
  const m = new Map<string, Criterion[]>();
  for (const r of rows) m.set(r.version_id, [...(m.get(r.version_id) ?? []), { criterion_id: r.criterion_id, label: r.label, max_score: Number(r.max_score) }]);
  return m;
}

function answerParts(priv: Record<string, unknown>): { answer: string | null; steps: string[] } {
  const answer = typeof priv.answer === "string" ? priv.answer : priv.answer != null ? JSON.stringify(priv.answer) : null;
  const steps = Array.isArray(priv.steps) ? priv.steps.filter((s): s is string => typeof s === "string") : [];
  return { answer, steps };
}

/** A reviewer sees every question of one skill, with its key, to decide on the group. */
export async function reviewSkill(reviewer: AleActor, programId: string, skillId: string): Promise<ReviewItem[]> {
  requireRole(reviewer, "reviewer");
  const qs = (await programQuestions(reviewer.familyId, programId)).filter((q) => q.primary_skill === skillId);
  const ids = qs.map((q) => q.version_id);
  const [payloads, priv, crit] = await Promise.all([
    ids.length ? ale().from("question_versions").select("version_id, student_payload").eq("family_id", reviewer.familyId).in("version_id", ids) : null,
    privateOf(reviewer.familyId, ids),
    criteriaOf(reviewer.familyId, ids),
  ]);
  const pay = new Map((payloads ? (must(payloads, "payloads") as { version_id: string; student_payload: Record<string, unknown> }[]) : []).map((p) => [p.version_id, p.student_payload]));
  return qs
    .sort((a, b) => a.version_id.localeCompare(b.version_id))
    .map((q) => ({
      version_id: q.version_id,
      status: q.catalog_status,
      held: q.hold_refs.length > 0,
      mode: q.mode,
      question: toStudentQuestion(pay.get(q.version_id) ?? {}),
      ...answerParts(priv.get(q.version_id) ?? {}),
      criteria: crit.get(q.version_id) ?? [],
    }));
}

/**
 * Approve + publish every question of a skill that is still in review and has no source hold
 * (held ones stay blocked, the database refuses them too). One decision row records the group.
 */
export async function approveSkill(reviewer: AleActor, programId: string, skillId: string, note: string | null): Promise<{ published: number; held: number }> {
  requireRole(reviewer, "reviewer");
  const qs = (await programQuestions(reviewer.familyId, programId)).filter((q) => q.primary_skill === skillId);
  if (qs.length === 0) throw new AleError("Kỹ năng này không có câu nào.", 404);
  const ready = qs.filter((q) => q.catalog_status === "review" && q.hold_refs.length === 0).map((q) => q.version_id);
  const held = qs.filter((q) => q.hold_refs.length > 0).length;
  if (ready.length === 0) return { published: 0, held };
  must(
    await ale().from("review_decisions").insert({
      family_id: reviewer.familyId,
      program_id: programId,
      skill_id: skillId,
      decision: "approve_publish",
      version_ids: ready,
      decided_by: reviewer.userId,
      note: note && note.trim() ? note.trim().slice(0, 500) : null,
    }),
    "decision",
  );
  must(
    await ale().from("question_versions").update({ catalog_status: "approved", reviewed_by: reviewer.userId }).eq("family_id", reviewer.familyId).eq("program_id", programId).in("version_id", ready),
    "approve",
  );
  must(await ale().from("question_versions").update({ catalog_status: "published" }).eq("family_id", reviewer.familyId).eq("program_id", programId).in("version_id", ready), "publish");
  return { published: ready.length, held };
}

// ---------------------------------------------------------------------------------------------------
// Student

export async function enrolledPrograms(student: AleActor): Promise<ProgramRow[]> {
  requireRole(student, "student");
  const rows = must(await ale().from("enrollments").select("program_id").eq("family_id", student.familyId).eq("student_id", student.userId).is("ended_at", null), "enrollments") as {
    program_id: string;
  }[];
  const mine = new Set(rows.map((r) => r.program_id));
  return (await listPrograms(student.familyId)).filter((p) => mine.has(p.program_id));
}

async function assertEnrolled(student: AleActor, programId: string): Promise<void> {
  requireRole(student, "student");
  const row = must(
    await ale().from("enrollments").select("program_id").eq("family_id", student.familyId).eq("student_id", student.userId).eq("program_id", programId).is("ended_at", null).maybeSingle(),
    "enrollment",
  );
  if (!row) throw new AleError("Em chưa được mở chương trình này.", 404);
}

interface AttemptRow {
  id: string;
  version_id: string;
  submitted_at: string;
}

async function studentAttempts(familyId: string, studentId: string, programId: string): Promise<AttemptRow[]> {
  return must(
    await ale().from("attempts").select("id, version_id, submitted_at").eq("family_id", familyId).eq("student_id", studentId).eq("program_id", programId).order("submitted_at").limit(5000),
    "attempts",
  ) as AttemptRow[];
}

async function checksFor(familyId: string, attempts: AttemptRow[], maxByVersion: Map<string, number>): Promise<CheckRow[]> {
  if (attempts.length === 0) return [];
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const rows = must(
    await ale().from("attempt_reviews").select("attempt_id, kind, revision, total").eq("family_id", familyId).in("attempt_id", [...byId.keys()]),
    "checks",
  ) as { attempt_id: string; kind: CheckRow["kind"]; revision: number; total: number }[];
  return rows.map((r) => {
    const a = byId.get(r.attempt_id)!;
    return { ...r, total: Number(r.total), version_id: a.version_id, submitted_at: a.submitted_at, max_total: maxByVersion.get(a.version_id) ?? 0 };
  });
}

export interface StudentSkill extends SkillProgress {
  skill_id: string;
  name: string;
  available: number;
}

/** Published skills of an enrolled program with the child's progress on each. */
export async function studentSkills(student: AleActor, programId: string): Promise<StudentSkill[]> {
  await assertEnrolled(student, programId);
  const [skills, qs, attempts, crit] = await Promise.all([
    listSkills(student.familyId, programId),
    programQuestions(student.familyId, programId),
    studentAttempts(student.familyId, student.userId, programId),
    ale().from("question_versions").select("version_id, max_score").eq("family_id", student.familyId).eq("program_id", programId).eq("catalog_status", "published").limit(5000),
  ]);
  const maxBy = new Map((must(crit, "max") as { version_id: string; max_score: number }[]).map((r) => [r.version_id, Number(r.max_score)]));
  const checks = await checksFor(student.familyId, attempts, maxBy);
  const skillOf = new Map(qs.map((q) => [q.version_id, q.primary_skill]));
  return skills
    .filter((s) => s.published > 0)
    .map((s) => {
      const mineAttempts = attempts.filter((a) => skillOf.get(a.version_id) === s.skill_id);
      const ids = new Set(mineAttempts.map((a) => a.id));
      return { skill_id: s.skill_id, name: s.name, available: s.published, ...skillProgress(mineAttempts.length, checks.filter((c) => ids.has(c.attempt_id))) };
    });
}

export interface NextQuestion {
  version_id: string;
  program_id: string;
  skill_name: string;
  question: StudentQuestion;
}

export async function nextQuestion(student: AleActor, programId: string, skillId: string): Promise<NextQuestion | null> {
  await assertEnrolled(student, programId);
  const [qs, attempts, skill] = await Promise.all([
    programQuestions(student.familyId, programId),
    studentAttempts(student.familyId, student.userId, programId),
    ale().from("skills").select("name").eq("family_id", student.familyId).eq("skill_id", skillId).maybeSingle(),
  ]);
  const published = qs.filter((q) => q.primary_skill === skillId && q.catalog_status === "published");
  const last = new Map<string, string>();
  for (const a of attempts) last.set(a.version_id, a.submitted_at);
  const pick = pickNext(published, last);
  if (!pick) return null;
  const row = must(await ale().from("question_versions").select("student_payload").eq("family_id", student.familyId).eq("version_id", pick.version_id).single(), "payload") as {
    student_payload: Record<string, unknown>;
  };
  const name = (must(skill, "skill") as { name: string } | null)?.name ?? skillId;
  return { version_id: pick.version_id, program_id: programId, skill_name: name, question: toStudentQuestion(row.student_payload) };
}

export interface SubmitResult {
  attemptId: string;
  /** Released after submit (practice): the key and the worked steps of THIS question only. */
  answer: string | null;
  steps: string[];
  criteria: Criterion[];
  /** Choice items: marked by the server against the key. */
  auto: { correct: boolean; correctOptionId: string } | null;
  alreadySubmitted: boolean;
}

/** Stores one answer (idempotent on client_key) and releases this question's solution. */
export async function submitAttempt(
  student: AleActor,
  input: { programId: string; versionId: string; clientKey: string; response: Record<string, string>; startedAt: string | null },
): Promise<SubmitResult> {
  await assertEnrolled(student, input.programId);
  const q = must(
    await ale()
      .from("question_versions")
      .select("version_id, normalized_sha256, catalog_status, student_payload")
      .eq("family_id", student.familyId)
      .eq("program_id", input.programId)
      .eq("version_id", input.versionId)
      .maybeSingle(),
    "question",
  ) as { version_id: string; normalized_sha256: string; catalog_status: string; student_payload: Record<string, unknown> } | null;
  if (!q || q.catalog_status !== "published") throw new AleError("Câu này chưa được mở.", 404);

  let attemptId: string;
  let alreadySubmitted = false;
  const existing = must(
    await ale().from("attempts").select("id, version_id").eq("family_id", student.familyId).eq("student_id", student.userId).eq("client_key", input.clientKey).maybeSingle(),
    "existing",
  ) as { id: string; version_id: string } | null;
  if (existing) {
    if (existing.version_id !== input.versionId) throw new AleError("Mã gửi bài bị trùng, tải lại trang.", 409);
    attemptId = existing.id;
    alreadySubmitted = true;
  } else {
    const ins = must(
      await ale()
        .from("attempts")
        .insert({
          family_id: student.familyId,
          student_id: student.userId,
          program_id: input.programId,
          version_id: input.versionId,
          normalized_sha256: q.normalized_sha256,
          client_key: input.clientKey,
          response: input.response,
          started_at: input.startedAt,
        })
        .select("id")
        .single(),
      "attempt",
    ) as { id: string };
    attemptId = ins.id;
  }

  const [priv, crit] = await Promise.all([privateOf(student.familyId, [input.versionId]), criteriaOf(student.familyId, [input.versionId])]);
  const p = priv.get(input.versionId) ?? {};
  const criteria = crit.get(input.versionId) ?? [];
  const sq = toStudentQuestion(q.student_payload);
  let auto: SubmitResult["auto"] = null;
  const key = sq.responseType === "choice" ? correctOptionId(p, sq.options) : null;
  if (key && criteria.length > 0) {
    const correct = input.response.option_id === key;
    auto = { correct, correctOptionId: key };
    if (!alreadySubmitted) {
      const scores = Object.fromEntries(criteria.map((c) => [c.criterion_id, correct ? c.max_score : 0]));
      const total = correct ? criteria.reduce((s, c) => s + c.max_score, 0) : 0;
      must(
        await ale().from("attempt_reviews").insert({ family_id: student.familyId, student_id: student.userId, attempt_id: attemptId, kind: "auto", revision: 1, reviewer_id: null, scores, total }),
        "auto check",
      );
    }
  }
  return { attemptId, ...answerParts(p), criteria, auto, alreadySubmitted };
}

async function nextRevision(attemptId: string, kind: "self" | "parent"): Promise<number> {
  const rows = must(await ale().from("attempt_reviews").select("revision").eq("attempt_id", attemptId).eq("kind", kind).order("revision", { ascending: false }).limit(1), "revision") as {
    revision: number;
  }[];
  return (rows[0]?.revision ?? 0) + 1;
}

/** Stores a check (new revision). Self: the child on their own attempt. Parent: a reviewer of the family. */
export async function recordCheck(actor: AleActor, attemptId: string, kind: "self" | "parent", scores: Record<string, number | null>, total: number, note: string | null): Promise<void> {
  requireRole(actor, kind === "self" ? "student" : "reviewer");
  const a = must(await ale().from("attempts").select("id, student_id, family_id").eq("id", attemptId).eq("family_id", actor.familyId).maybeSingle(), "attempt") as {
    id: string;
    student_id: string;
  } | null;
  if (!a || (kind === "self" && a.student_id !== actor.userId)) throw new AleError("Không tìm thấy bài làm.", 404);
  must(
    await ale().from("attempt_reviews").insert({
      family_id: actor.familyId,
      student_id: a.student_id,
      attempt_id: a.id,
      kind,
      revision: await nextRevision(a.id, kind),
      reviewer_id: actor.userId,
      scores,
      total,
      note: note && note.trim() ? note.trim().slice(0, 1000) : null,
    }),
    "check",
  );
}

export async function criteriaForAttempt(actor: AleActor, attemptId: string): Promise<Criterion[]> {
  const a = must(await ale().from("attempts").select("version_id").eq("id", attemptId).eq("family_id", actor.familyId).maybeSingle(), "attempt") as { version_id: string } | null;
  if (!a) throw new AleError("Không tìm thấy bài làm.", 404);
  return (await criteriaOf(actor.familyId, [a.version_id])).get(a.version_id) ?? [];
}

// ---------------------------------------------------------------------------------------------------
// Parent: answers waiting for confirmation

export interface PendingItem {
  attemptId: string;
  childName: string;
  programId: string;
  versionId: string;
  submittedAt: string;
  question: StudentQuestion;
  response: Record<string, string>;
  answer: string | null;
  steps: string[];
  criteria: Criterion[];
  selfScores: Record<string, number | null> | null;
}

/** Written answers with no parent check yet (newest first, at most `limit`). */
export async function pendingConfirmations(reviewer: AleActor, limit = 20): Promise<PendingItem[]> {
  requireRole(reviewer, "reviewer");
  const db = createAdminClient();
  const attempts = must(
    await ale().from("attempts").select("id, student_id, program_id, version_id, response, submitted_at").eq("family_id", reviewer.familyId).order("submitted_at", { ascending: false }).limit(300),
    "attempts",
  ) as { id: string; student_id: string; program_id: string; version_id: string; response: Record<string, string>; submitted_at: string }[];
  if (attempts.length === 0) return [];
  const reviews = must(await ale().from("attempt_reviews").select("attempt_id, kind, revision, scores").in("attempt_id", attempts.map((a) => a.id)), "reviews") as {
    attempt_id: string;
    kind: string;
    revision: number;
    scores: Record<string, number | null>;
  }[];
  const confirmed = new Set(reviews.filter((r) => r.kind === "parent" || r.kind === "auto").map((r) => r.attempt_id));
  const selfLatest = new Map<string, { revision: number; scores: Record<string, number | null> }>();
  for (const r of reviews.filter((r) => r.kind === "self")) {
    const cur = selfLatest.get(r.attempt_id);
    if (!cur || r.revision > cur.revision) selfLatest.set(r.attempt_id, r);
  }
  const todo = attempts.filter((a) => !confirmed.has(a.id)).slice(0, limit);
  if (todo.length === 0) return [];
  const ids = [...new Set(todo.map((a) => a.version_id))];
  const [kids, payloads, priv, crit] = await Promise.all([
    db.from("profiles").select("id, display_name").eq("family_id", reviewer.familyId),
    ale().from("question_versions").select("version_id, student_payload").eq("family_id", reviewer.familyId).in("version_id", ids),
    privateOf(reviewer.familyId, ids),
    criteriaOf(reviewer.familyId, ids),
  ]);
  const names = new Map((must(kids, "kids") as { id: string; display_name: string }[]).map((k) => [k.id, k.display_name]));
  const pay = new Map((must(payloads, "payloads") as { version_id: string; student_payload: Record<string, unknown> }[]).map((p) => [p.version_id, p.student_payload]));
  return todo.map((a) => ({
    attemptId: a.id,
    childName: names.get(a.student_id) ?? "Con",
    programId: a.program_id,
    versionId: a.version_id,
    submittedAt: a.submitted_at,
    question: toStudentQuestion(pay.get(a.version_id) ?? {}),
    response: a.response,
    ...answerParts(priv.get(a.version_id) ?? {}),
    criteria: crit.get(a.version_id) ?? [],
    selfScores: selfLatest.get(a.id)?.scores ?? null,
  }));
}

/** The student view of one published question of an enrolled program (to validate an answer). */
export async function nextQuestionPayload(student: AleActor, programId: string, versionId: string): Promise<StudentQuestion> {
  await assertEnrolled(student, programId);
  const row = must(
    await ale().from("question_versions").select("student_payload, catalog_status").eq("family_id", student.familyId).eq("program_id", programId).eq("version_id", versionId).maybeSingle(),
    "payload",
  ) as { student_payload: Record<string, unknown>; catalog_status: string } | null;
  if (!row || row.catalog_status !== "published") throw new AleError("Câu này chưa được mở.", 404);
  return toStudentQuestion(row.student_payload);
}
