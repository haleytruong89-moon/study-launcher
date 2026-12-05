import { DESK_SOURCES, type DeskSource, type WorkItem } from "./types";

/**
 * "Phải làm hôm nay" (spec decision B5): one tray per source that has open work for this child;
 * a source with nothing open gets no tray and is listed in `empty`. Late work first, then by due
 * date, undated last. PURE.
 */
export interface TrayItem extends WorkItem {
  late: boolean;
}
export interface Tray {
  source: DeskSource;
  items: TrayItem[];
  lateCount: number;
}

const OPEN = new Set(["assigned", "in_progress"]);

function byUrgency(a: TrayItem, b: TrayItem): number {
  if (a.late !== b.late) return a.late ? -1 : 1;
  if (a.dueOn !== b.dueOn) {
    if (a.dueOn === null) return 1;
    if (b.dueOn === null) return -1;
    return a.dueOn < b.dueOn ? -1 : 1;
  }
  return a.title.localeCompare(b.title, "vi");
}

export function buildTrays(items: readonly WorkItem[], childId: string, today: string): { trays: Tray[]; empty: DeskSource[] } {
  const trays: Tray[] = [];
  const empty: DeskSource[] = [];
  for (const source of DESK_SOURCES) {
    const mine = items
      .filter((i) => i.source === source && i.childId === childId && OPEN.has(i.status))
      .map((i) => ({ ...i, late: i.dueOn !== null && i.dueOn < today }))
      .sort(byUrgency);
    if (mine.length > 0) trays.push({ source, items: mine, lateCount: mine.filter((i) => i.late).length });
    else empty.push(source);
  }
  return { trays, empty };
}

/** Open work due today or earlier: "xong việc phải làm" needs this to reach 0 (spec §6). */
export function dueByTodayLeft(trays: readonly Tray[], today: string): number {
  return trays.reduce((n, t) => n + t.items.filter((i) => i.dueOn !== null && i.dueOn <= today).length, 0);
}
