import { describe, expect, it } from "vitest";
import {
  correctOptionId,
  latestChecks,
  parseResponse,
  pickNext,
  skillProgress,
  toStudentQuestion,
  validateCheck,
  type CheckRow,
} from "@/lib/ale/rules";

describe("toStudentQuestion (ALE: what a child may see)", () => {
  it("keeps only allowlisted fields and never the key", () => {
    const q = toStudentQuestion({ prompt: "Tính 3^4", options: [{ id: "A", text: "12" }, { id: "C", text: "81" }], answer: "C", private: { answer: "C" } });
    expect(q).toEqual({ prompt: "Tính 3^4", options: [{ id: "A", text: "12" }, { id: "C", text: "81" }], figureSvg: null, passageText: null, responseType: "choice", minutes: null });
    expect(JSON.stringify(q)).not.toContain("private");
  });
  it("plain string options get ids A, B, C in source order", () => {
    const q = toStudentQuestion({ prompt: "Odd one out", options: ["c[u]t", "b[u]s", "c[a]r"], response_type: "single_choice" });
    expect(q.options.map((o) => o.id)).toEqual(["A", "B", "C"]);
    expect(q.responseType).toBe("choice");
  });
  it("written items are text; display_prompt wins; figure kept for <img>", () => {
    const q = toStudentQuestion({ prompt: "raw", display_prompt: "Đề", response_type: "written", diagram_svg: "<svg/>", minutes: 7 });
    expect(q).toMatchObject({ prompt: "Đề", responseType: "text", figureSvg: "<svg/>", minutes: 7 });
  });
});

describe("correctOptionId", () => {
  const opts = ["A", "B", "C", "D"].map((id) => ({ id, text: id }));
  it("reads the three stored forms", () => {
    expect(correctOptionId({ answer_option: "C" }, opts)).toBe("C");
    expect(correctOptionId({ correct_option_index: 1 }, opts)).toBe("B");
    expect(correctOptionId({ answer: "D. 243" }, opts)).toBe("D");
  });
  it("never guesses", () => {
    expect(correctOptionId({ answer: "Wide" }, opts)).toBeNull();
    expect(correctOptionId({ answer_option: "E" }, opts)).toBeNull();
    expect(correctOptionId({ correct_option_index: 9 }, opts)).toBeNull();
  });
});

describe("validateCheck", () => {
  const criteria = [
    { criterion_id: "R1", label: "Lập phương trình", max_score: 20 },
    { criterion_id: "R2", label: "Kết luận", max_score: 10 },
  ];
  it("sums scores, null = not observed", () => {
    expect(validateCheck(criteria, { R1: 15, R2: null })).toEqual({ ok: true, scores: { R1: 15, R2: null }, total: 15 });
  });
  it("refuses unknown criteria, out of range, empty", () => {
    expect(validateCheck(criteria, { R9: 1 }).ok).toBe(false);
    expect(validateCheck(criteria, { R1: 21 }).ok).toBe(false);
    expect(validateCheck(criteria, { R1: -1 }).ok).toBe(false);
    expect(validateCheck(criteria, {}).ok).toBe(false);
    expect(validateCheck(criteria, null).ok).toBe(false);
  });
});

describe("parseResponse", () => {
  const choice = toStudentQuestion({ prompt: "p", options: [{ id: "A", text: "1" }] });
  const text = toStudentQuestion({ prompt: "p", response_type: "written" });
  it("choice needs an option of the question", () => {
    expect(parseResponse(choice, { option_id: "A" })).toEqual({ ok: true, response: { option_id: "A" } });
    expect(parseResponse(choice, { option_id: "Z" }).ok).toBe(false);
  });
  it("text needs words, at most 20.000 characters", () => {
    expect(parseResponse(text, { text: "x = 12" })).toEqual({ ok: true, response: { text: "x = 12" } });
    expect(parseResponse(text, { text: "  " }).ok).toBe(false);
    expect(parseResponse(text, { text: "a".repeat(20_001) }).ok).toBe(false);
  });
});

const row = (p: Partial<CheckRow>): CheckRow => ({
  attempt_id: "a1", version_id: "q1", kind: "parent", revision: 1, total: 100, max_total: 100, submitted_at: "2026-12-26T03:00:00Z", ...p,
});

describe("skillProgress (thành thạo = đúng ở 3 buổi, đã xác nhận)", () => {
  it("latest revision per attempt and kind wins", () => {
    expect(latestChecks([row({ revision: 1, total: 10 }), row({ revision: 2, total: 90 })])).toEqual([row({ revision: 2, total: 90 })]);
  });
  it("self-checks never count toward mastery", () => {
    const rows = ["2026-12-26", "2026-12-27", "2026-12-28"].map((d, i) => row({ attempt_id: `a${i}`, version_id: `q${i}`, kind: "self", submitted_at: `${d}T03:00:00Z` }));
    expect(skillProgress(3, rows)).toMatchObject({ selfChecked: 3, parentConfirmed: 0, mastered: false, passDays: 0 });
  });
  it("3 confirmed passes on 3 days, 3 different questions = mastered", () => {
    const rows = ["2026-12-26", "2026-12-27", "2026-12-28"].map((d, i) => row({ attempt_id: `a${i}`, version_id: `q${i}`, submitted_at: `${d}T03:00:00Z` }));
    expect(skillProgress(3, rows)).toMatchObject({ parentConfirmed: 3, passDays: 3, mastered: true, confirmedPercent: 100 });
  });
  it("same day twice, same question again, or below 80% do not add a day", () => {
    const rows = [
      row({ attempt_id: "a1", version_id: "q1", submitted_at: "2026-12-26T01:00:00Z" }),
      row({ attempt_id: "a2", version_id: "q2", submitted_at: "2026-12-26T10:00:00Z" }),
      row({ attempt_id: "a3", version_id: "q1", submitted_at: "2026-12-27T03:00:00Z" }),
      row({ attempt_id: "a4", version_id: "q4", total: 70, submitted_at: "2026-12-28T03:00:00Z" }),
    ];
    expect(skillProgress(4, rows)).toMatchObject({ passDays: 1, mastered: false });
  });
  it("auto marks of choice items count; the parent's mark wins over auto", () => {
    const rows = [
      row({ attempt_id: "a1", version_id: "q1", kind: "auto", submitted_at: "2026-12-26T03:00:00Z" }),
      row({ attempt_id: "a1", version_id: "q1", kind: "parent", total: 0, submitted_at: "2026-12-26T03:00:00Z" }),
      row({ attempt_id: "a2", version_id: "q2", kind: "auto", submitted_at: "2026-12-27T03:00:00Z" }),
    ];
    expect(skillProgress(2, rows)).toMatchObject({ parentConfirmed: 2, passDays: 1, confirmedPercent: 50 });
  });
  it("a VN day boundary: 23:30 and 00:30 local are two days", () => {
    const rows = [
      row({ attempt_id: "a1", version_id: "q1", submitted_at: "2026-12-26T16:30:00Z" }),
      row({ attempt_id: "a2", version_id: "q2", submitted_at: "2026-12-26T17:30:00Z" }),
    ];
    expect(skillProgress(2, rows).passDays).toBe(2);
  });
});

describe("pickNext", () => {
  const c = (version_id: string, mode: string, difficulty: number | null) => ({ version_id, mode, difficulty });
  it("unanswered first, worked before independent before transfer, easier first", () => {
    const list = [c("t", "transfer", 1), c("i2", "independent", 2), c("i1", "independent", 1), c("w", "worked", 3)];
    expect(pickNext(list, new Map())?.version_id).toBe("w");
    expect(pickNext(list, new Map([["w", "2026-12-26"]]))?.version_id).toBe("i1");
  });
  it("all answered: the one answered longest ago", () => {
    const list = [c("a", "independent", 1), c("b", "independent", 1)];
    expect(pickNext(list, new Map([["a", "2026-12-27"], ["b", "2026-12-26"]]))?.version_id).toBe("b");
  });
  it("nothing published: null", () => {
    expect(pickNext([], new Map())).toBeNull();
  });
});
