import { claimOwner } from "@/lib/ale/dal";
import { aleJson, withAle } from "@/lib/ale/route";

/** A Launcher parent turns "Học theo kỹ năng" on for the family: explicit owner + reviewer grant. */
export async function POST() {
  return withAle("ale.setup", async (me) => {
    await claimOwner(me);
    return aleJson({ ok: true });
  });
}
