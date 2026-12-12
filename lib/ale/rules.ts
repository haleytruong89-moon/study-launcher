/**
 * ALE learning rules (ALE-DEV-05+, parent decisions 12/12/2026). Pure helpers, no I/O:
 * tests/aleRules.test.ts. The server DAL (lib/ale/dal.ts) is the only caller that touches data.
 *
 *  - What a child may see of a question: an allowlist of the stored student payload, never the key.
 *  - Checks (self / parent) per rubric criterion: 0..max, null = not observed, total = sum.
 *  - Progress per skill: practice counts everything; "thành thạo" counts ONLY confirmed checks (the
 *    parent's, or the server's for choice items), on 3 different days (the family's "đúng ở 3 buổi"
 *    rule), on different questions. A child's self-check never counts toward mastery.
 *  - Which question comes next for a skill.
 */
import { localDate } from "@/lib/time";

export interface StudentOption {
  id: string;
  text: string;
}

export interface StudentQuestion {
  prompt: string;
  options: StudentOption[];
  /** SVG markup, shown only through <img src="data:image/svg+xml,..."> so no script can run. */
  figureSvg: string | null;
  passageText: string | null;
  responseType: "text" | "choice";
  minutes: number | null;
}

const MAX_TEXT = 20_000;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

/**
 * The student view of a question version. Options in the catalog are either [{id, text}] or plain
 * strings (English phonetics items); plain strings get ids A, B, C... in their source order.
 */
export function toStudentQuestion(payload: Record<string, unknown>): StudentQuestion {
  const rawOptions = Array.isArray(payload.options) ? payload.options : [];
  const options: StudentOption[] = rawOptions
    .map((o, i): StudentOption | null => {
      if (typeof o === "string") return { id: String.fromCharCode(65 + i), text: o };
      if (o && typeof o === "object" && typeof (o as { id?: unknown }).id === "string") {
        const t = (o as { text?: unknown }).text;
        return { id: (o as { id: string }).id, text: typeof t === "string" ? t : String(t ?? "") };
      }
      return null;
    })
    .filter((o): o is StudentOption => o !== null);
  const prompt = str(payload.display_prompt) ?? str(payload.prompt) ?? "";
  const minutes = typeof payload.minutes === "number" ? payload.minutes : null;
  return {
    prompt,
    options,
    figureSvg: str(payload.figure_svg) ?? str(payload.diagram_svg),
    passageText: str(payload.passage_text),
    responseType: options.length > 0 && payload.response_type !== "written" ? "choice" : "text",
    minutes,
  };
}

export interface Criterion {
  criterion_id: string;
  label: string;
  max_score: number;
}

export type Scores = Record<string, number | null>;

export type CheckResult = { ok: true; scores: Scores; total: number } | { ok: false; error: string };

/** Validates a check against the frozen rubric (the database checks the same rules again). */
export function validateCheck(criteria: Criterion[], input: unknown): CheckResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Thiếu điểm từng tiêu chí." };
  const byId = new Map(criteria.map((c) => [c.criterion_id, c]));
  const scores: Scores = {};
  let total = 0;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const c = byId.get(k);
    if (!c) return { ok: false, error: `Tiêu chí ${k} không có trong đáp án.` };
    if (v === null) {
      scores[k] = null;
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > c.max_score) {
      return { ok: false, error: `Điểm "${c.label}" phải từ 0 đến ${c.max_score}.` };
    }
    scores[k] = v;
    total += v;
  }
  if (Object.keys(scores).length === 0) return { ok: false, error: "Thiếu điểm từng tiêu chí." };
  return { ok: true, scores, total: Math.round(total * 1000) / 1000 };
}

/** Parses a child's answer. Text up to 20.000 characters, or one option id of the question. */
export function parseResponse(q: StudentQuestion, input: unknown): { ok: true; response: Record<string, string> } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Chưa có câu trả lời." };
  const { text, option_id } = input as { text?: unknown; option_id?: unknown };
  if (q.responseType === "choice") {
    if (typeof option_id !== "string" || !q.options.some((o) => o.id === option_id)) return { ok: false, error: "Hãy chọn một đáp án." };
    return { ok: true, response: { option_id } };
  }
  if (typeof text !== "string" || text.trim() === "") return { ok: false, error: "Hãy viết câu trả lời (hoặc các bước làm)." };
  if (text.length > MAX_TEXT) return { ok: false, error: "Câu trả lời dài quá 20.000 ký tự." };
  return { ok: true, response: { text } };
}

export interface CheckRow {
  attempt_id: string;
  version_id: string;
  kind: "auto" | "self" | "parent";
  revision: number;
  total: number;
  max_total: number;
  submitted_at: string;
}

export interface SkillProgress {
  attempts: number;
  selfChecked: number;
  parentConfirmed: number;
  /** Mean percent of the latest parent check per attempt, null when none. */
  confirmedPercent: number | null;
  /** Distinct local days with a parent-confirmed check >= the pass mark on a distinct question. */
  passDays: number;
  mastered: boolean;
}

export const PASS_PERCENT = 80;
export const MASTERY_DAYS = 3;

/** Latest revision per (attempt, kind). */
export function latestChecks(rows: CheckRow[]): CheckRow[] {
  const best = new Map<string, CheckRow>();
  for (const r of rows) {
    const k = `${r.attempt_id}|${r.kind}`;
    const cur = best.get(k);
    if (!cur || r.revision > cur.revision) best.set(k, r);
  }
  return [...best.values()];
}

/**
 * Progress of one skill from its attempts and checks. Self-checks show practice only; mastery needs
 * parent-confirmed passes on MASTERY_DAYS different days, each on a question not counted before.
 */
export function skillProgress(attemptCount: number, rows: CheckRow[]): SkillProgress {
  const latest = latestChecks(rows);
  const self = latest.filter((r) => r.kind === "self");
  // Confirmed = marked by the parent, or by the server against the key (choice items). Per attempt the
  // parent's mark wins over the automatic one.
  const byAttempt = new Map<string, CheckRow>();
  for (const r of latest) {
    if (r.max_total <= 0 || (r.kind !== "parent" && r.kind !== "auto")) continue;
    const cur = byAttempt.get(r.attempt_id);
    if (!cur || (cur.kind === "auto" && r.kind === "parent")) byAttempt.set(r.attempt_id, r);
  }
  const parent = [...byAttempt.values()];
  const pct = (r: CheckRow) => (100 * r.total) / r.max_total;
  const days = new Set<string>();
  const usedQuestions = new Set<string>();
  for (const r of [...parent].sort((a, b) => a.submitted_at.localeCompare(b.submitted_at))) {
    if (pct(r) < PASS_PERCENT || usedQuestions.has(r.version_id)) continue;
    const day = localDate(new Date(r.submitted_at));
    if (days.has(day)) continue;
    days.add(day);
    usedQuestions.add(r.version_id);
  }
  return {
    attempts: attemptCount,
    selfChecked: self.length,
    parentConfirmed: parent.length,
    confirmedPercent: parent.length ? Math.round(parent.reduce((s, r) => s + pct(r), 0) / parent.length) : null,
    passDays: days.size,
    mastered: days.size >= MASTERY_DAYS,
  };
}

const MODE_ORDER: Record<string, number> = { diagnostic: 0, worked: 1, independent: 2, transfer: 3, mastery: 4 };

export interface Candidate {
  version_id: string;
  mode: string;
  difficulty: number | null;
}

/**
 * Next question for a skill: one the child has not answered yet, easiest mode/difficulty first;
 * when all were answered, the one answered longest ago (spaced revisit). null when none published.
 */
export function pickNext(candidates: Candidate[], lastAnswered: Map<string, string>): Candidate | null {
  if (candidates.length === 0) return null;
  const key = (c: Candidate) => [MODE_ORDER[c.mode] ?? 9, c.difficulty ?? 9, c.version_id] as const;
  const cmp = (a: Candidate, b: Candidate) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2].localeCompare(kb[2]);
  };
  const fresh = candidates.filter((c) => !lastAnswered.has(c.version_id)).sort(cmp);
  if (fresh.length > 0) return fresh[0] ?? null;
  return [...candidates].sort((a, b) => (lastAnswered.get(a.version_id) ?? "").localeCompare(lastAnswered.get(b.version_id) ?? "") || cmp(a, b))[0] ?? null;
}

/**
 * The correct option id of a choice question, from the PRIVATE part of its envelope (server only).
 * The catalog stores it three ways: private.answer_option ("C"), private.correct_option_index (0-based)
 * or an answer starting with the letter ("C. 81"). null when it cannot be read: then the item is
 * checked like a written one, never guessed.
 */
export function correctOptionId(priv: Record<string, unknown>, options: StudentOption[]): string | null {
  const ids = new Set(options.map((o) => o.id));
  const a = priv.answer_option;
  if (typeof a === "string" && ids.has(a)) return a;
  const i = priv.correct_option_index;
  if (typeof i === "number" && Number.isInteger(i) && i >= 0 && i < options.length) return options[i]?.id ?? null;
  const m = typeof priv.answer === "string" ? /^\s*([A-Z])[.)]/.exec(priv.answer) : null;
  const letter = m?.[1];
  if (letter && ids.has(letter)) return letter;
  return null;
}
