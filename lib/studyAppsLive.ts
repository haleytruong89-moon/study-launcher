import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Slugs of the family's review apps that are on (study_apps.active). With a child's session RLS
 * already returns only the active apps meant for them. null on a read error (callers keep every task).
 */
export async function liveStudyAppSlugs(db: SupabaseClient, familyId: string): Promise<Set<string> | null> {
  const { data, error } = await db.from("study_apps").select("slug").eq("family_id", familyId).eq("active", true);
  if (error) {
    console.error("study_apps.live", error.message);
    return null;
  }
  return new Set(((data ?? []) as { slug: string }[]).map((r) => r.slug));
}
