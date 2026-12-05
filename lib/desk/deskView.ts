import type { DayState, TaskView } from "@/lib/dayState";

/**
 * H2b "Bàn làm việc" on top of Góc học tập (parent decisions 05/12/2026: 3A, the page keeps its
 * name). One tray per source that has open work today; a source with nothing open gets no tray
 * and is listed in `empty`. Display only: lock/unlock and "done" stay with the day state. PURE.
 */
export interface DeskApp {
  slug: string;
  title: string;
}
export interface DeskTray {
  key: "school" | "tasks" | "xuong";
  label: string;
  count: number;
  sub: string;
}

const open = (i: TaskView) => i.state !== "done" && i.state !== "placeholder";

export function deskTrays(s: Pick<DayState, "part1" | "part2">, apps: readonly DeskApp[]): { trays: DeskTray[]; empty: string[] } {
  const homework = s.part1.items.filter((i) => i.source === "homework" && i.group !== "upcoming" && open(i));
  const tasks = [...s.part1.items, ...s.part2.items].filter((i) => i.source === "template" && open(i));
  const all: DeskTray[] = [
    { key: "school", label: "Bài trên lớp", count: homework.length, sub: homework.some((i) => i.overdue) ? "Có bài quá hạn" : "Xong thì nộp ảnh vở" },
    { key: "tasks", label: "Việc hôm nay", count: tasks.length, sub: "Bài bổ sung và kỹ năng" },
    { key: "xuong", label: "Ôn tập (Xưởng)", count: apps.length, sub: "App ôn bố mẹ giao" },
  ];
  return { trays: all.filter((t) => t.count > 0), empty: all.filter((t) => t.count === 0).map((t) => t.label) };
}
