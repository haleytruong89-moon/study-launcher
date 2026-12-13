import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { breakTiersOf, DEFAULT_BREAK_MAX_PER_DAY, DEFAULT_BREAK_RUN_CAP_MINUTES } from "@/lib/dayState";
import { talkRecipients } from "@/lib/binhYen/talk";
import { ParentHeader } from "../parent-header";
import { PhotoCleanup } from "./photo-cleanup";
import { SettingsForm, type SettingsValues } from "./settings-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { me, db } = await requireParentPage();
  const children = await loadChildren(db);
  const { data: s } = await db.from("family_settings").select("*").eq("family_id", me.profile.family_id).maybeSingle();

  return (
    <>
      <ParentHeader title="Luật trong nhà" current="/parent/settings" />
      <main className="mx-auto flex max-w-lg lg:max-w-3xl lg:px-8 flex-col gap-6 px-4 py-6">
        <p className="text-sm text-ink/70">
          Luật trong app = luật trong Thỏa thuận gia đình. Đổi ở đây có hiệu lực ở lần máy của con hỏi trạng thái kế tiếp.
        </p>
        {s ? (
          <SettingsForm
            initial={
              {
                breakMinutes: s.break_minutes,
                freeMinutes: s.free_minutes,
                extraMinMinutes: s.extra_min_minutes,
                skillMinMinutes: s.skill_min_minutes,
                passesPerWeek: s.passes_per_week,
                trustUpPct: s.trust_up_pct,
                trustUpWeeks: s.trust_up_weeks,
                trustDownPct: s.trust_down_pct,
                homeworkLookaheadDays: s.homework_lookahead_days,
                ...(typeof s.homework_min_upcoming === "number" ? { homeworkMinUpcoming: s.homework_min_upcoming } : {}),
                photoRetentionDays: s.photo_retention_days,
                ...(typeof s.allow_local_files === "boolean" ? { allowLocalFiles: s.allow_local_files } : {}),
                // R8b (0014): shown once the columns exist; a malformed stored value shows the defaults.
                ...("break_tiers" in s && "break_max_per_day" in s
                  ? {
                      breakTiers: breakTiersOf(s.break_tiers).map(([f, b]): [number, number] => [f, b]),
                      breakMaxPerDay: typeof s.break_max_per_day === "number" ? s.break_max_per_day : DEFAULT_BREAK_MAX_PER_DAY,
                      breakRunCapMinutes:
                        typeof s.break_run_cap_minutes === "number" ? s.break_run_cap_minutes : DEFAULT_BREAK_RUN_CAP_MINUTES,
                    }
                  : {}),
                // 0028: the night lock (Postgres "HH:MM:SS" → "HH:MM").
                ...(typeof s.night_lock_from === "string" && typeof s.night_lock_to === "string"
                  ? { nightLockFrom: s.night_lock_from.slice(0, 5), nightLockTo: s.night_lock_to.slice(0, 5) }
                  : {}),
                ...(typeof s.desk_enabled === "boolean" ? { deskEnabled: s.desk_enabled } : {}),
                ...(typeof s.by_enabled === "boolean"
                  ? { byEnabled: s.by_enabled, byStudyMinutes: s.by_study_minutes }
                  : {}),
              } satisfies SettingsValues
            }
            byPushReady={(await talkRecipients(me.profile.family_id)).length > 0}
            kids={children.map((c) => ({ id: c.id, name: c.display_name, bedtime: c.bedtime.slice(0, 5) }))}
          />
        ) : (
          <p role="alert" className="text-sm font-medium text-red-700">
            Chưa có cài đặt gia đình. Hãy báo Claude (thiếu dòng family_settings).
          </p>
        )}
        {s && <PhotoCleanup retentionDays={s.photo_retention_days} />}
      </main>
    </>
  );
}
