/**
 * Bàn làm việc (docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md §4): the shapes every
 * source of work and every study report share. PURE: types and constant lists only.
 */
export const DESK_SOURCES = ["english", "tutor", "xuong", "school"] as const;
export type DeskSource = (typeof DESK_SOURCES)[number];

/** Sources a study-log line can have: the desk sources, plus the child's own notes. */
export const LOG_SOURCES = [...DESK_SOURCES, "self", "parent"] as const;
export type LogSource = (typeof LOG_SOURCES)[number];

export const WORK_STATUSES = ["assigned", "in_progress", "submitted", "graded", "cancelled"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

/** Who vouches for a line: the app's server, the Launcher quiz, a parent, or nobody (self). */
export const PROVENANCES = ["app", "quiz", "parent", "self"] as const;
export type Provenance = (typeof PROVENANCES)[number];

/** One piece of assigned work, as a source exposes it to the Launcher (spec §4.1). */
export interface WorkItem {
  source: DeskSource;
  externalId: string;
  childId: string;
  title: string;
  subject: string | null;
  dueOn: string | null; // YYYY-MM-DD, Vietnam time
  estMinutes: number | null;
  openUrl: string | null;
  status: WorkStatus;
}

/** One line of the study log (table public.study_log). */
export interface StudyLogEntry {
  id: string;
  childId: string;
  source: LogSource;
  reportKey: string;
  workRef: string | null;
  title: string;
  subject: string | null;
  activeMinutes: number;
  result: string | null;
  passed: boolean | null;
  provenance: Provenance;
  localDate: string;
  occurredAt: string;
}

/** A parent's decision on a line (table public.study_log_reviews). Latest wins. */
export interface StudyLogReview {
  logId: string;
  decision: "confirmed" | "rejected";
  createdAt: string;
}
