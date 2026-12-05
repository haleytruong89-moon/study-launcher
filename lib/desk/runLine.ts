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
