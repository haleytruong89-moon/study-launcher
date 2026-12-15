import type { DayState } from "@/lib/dayState";
import { prepDone, tickableKeys, type PrepView } from "@/lib/schedule/prep";

export type StepState = "done" | "now" | "wait";

export interface StudyStep {
  key: "work" | "prep" | "free";
  label: string;
  /** "3/6", "2/4" or "" (nothing to count yet). */
  count: string;
  state: StepState;
}

/**
 * The three steps at the top of Góc học tập (parent, 15/12/2026): ① today's work → ② get ready for
 * tomorrow → ③ free time. Display only: free time still opens when Phần 1 + Phần 2 are complete,
 * whether or not the bag is packed (lock rules are the parents' decision, CLAUDE.md).
 *
 * - `hasSchool`: the child has a timetable with a next school day; without one there is no step ②.
 * - `prep`: the checklist, sent by the server from 19:00 or once the day is complete (null before).
 */
export function studySteps(s: DayState, input: { hasSchool: boolean; prep: PrepView | null }): StudyStep[] {
  const complete = s.part1.complete && s.part2.complete;
  const steps: StudyStep[] = [
    {
      key: "work",
      label: "Làm bài hôm nay",
      count: `${s.part1.done + s.part2.done}/${s.part1.total + s.part2.total}`,
      state: complete ? "done" : "now",
    },
  ];
  const items = input.prep?.items ?? [];
  if (input.hasSchool && (input.prep === null || items.length > 0)) {
    const keys = tickableKeys(items);
    const ticked = (input.prep?.ticked ?? []).filter((k) => keys.includes(k)).length;
    const packed = input.prep !== null && prepDone(items, input.prep.ticked);
    steps.push({
      key: "prep",
      label: "Soạn bài ngày mai",
      count: input.prep ? `${ticked}/${keys.length}` : "",
      state: packed ? "done" : complete ? "now" : "wait",
    });
  }
  steps.push({
    key: "free",
    label: "Giờ tự do",
    count: "",
    state: s.free.startedAt !== null ? "done" : complete ? "now" : "wait",
  });
  return steps;
}
