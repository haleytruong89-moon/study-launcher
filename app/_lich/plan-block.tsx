import type { DayView } from "@/lib/lich/day";
import { loadDay } from "@/lib/lich/server";
import { PlanDay } from "./family-day";

/** Loads today's plan for the parent's home or the child's Hôm nay. A failure hides the block only. */
export async function PlanBlock({ familyId, childId }: { familyId: string; childId: string | null }) {
  let view: DayView | null = null;
  try {
    view = await loadDay(familyId, new Date(), childId);
  } catch (e) {
    console.error("plan block failed", e instanceof Error ? e.message : e);
  }
  return view ? <PlanDay view={view} viewer={childId ? "child" : "parent"} /> : null;
}
