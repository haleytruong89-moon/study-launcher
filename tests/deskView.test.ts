import { describe, expect, it } from "vitest";
import type { DayState, TaskView } from "@/lib/dayState";
import { deskTrays } from "@/lib/desk/deskView";

const task = (p: Partial<TaskView>): TaskView => ({ source: "template", state: "todo", group: null, overdue: false, ...p }) as TaskView;
const day = (part1: TaskView[], part2: TaskView[] = []) => ({ part1: { items: part1 }, part2: { items: part2 } }) as unknown as Pick<DayState, "part1" | "part2">;

describe("deskTrays", () => {
  it("shows a tray only for sources with open work, in desk order", () => {
    const s = day([task({ source: "homework", group: "due" }), task({ source: "template" })], [task({ source: "template" }), task({ state: "done" })]);
    const { trays, empty } = deskTrays(s, [{ slug: "hoa-9", title: "Ôn HK1 Hóa" }]);
    expect(trays.map((t) => [t.key, t.count])).toEqual([["school", 1], ["tasks", 2], ["xuong", 1]]);
    expect(empty).toEqual([]);
  });
  it("leaves out done, placeholder and upcoming homework; lists empty sources", () => {
    const s = day([task({ source: "homework", group: "upcoming" }), task({ source: "homework", state: "done", group: "due" }), task({ state: "placeholder" })]);
    const { trays, empty } = deskTrays(s, []);
    expect(trays).toEqual([]);
    expect(empty).toEqual(["Bài trên lớp", "Việc hôm nay", "Ôn tập (Xưởng)"]);
  });
  it("warns when homework is overdue", () => {
    const { trays } = deskTrays(day([task({ source: "homework", group: "due", overdue: true })]), []);
    expect(trays[0]).toMatchObject({ key: "school", sub: "Có bài quá hạn" });
  });
});
