import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { enrolledPrograms, getActor, studentSkills } from "@/lib/ale/dal";
import { MASTERY_DAYS } from "@/lib/ale/rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Học theo kỹ năng" };

/** The child's programs and, per skill, what is open and how far they are. */
export default async function AleHome() {
  const me = await getCurrentUser();
  if (!me?.profile) redirect(`/login?next=${encodeURIComponent("/hoc")}`);
  if (me.profile.role === "parent") redirect("/parent/hoc");
  const actor = await getActor(me);
  const color = me.profile.color ?? "#2B5D4F";
  const programs = actor?.roles.has("student") ? await enrolledPrograms(actor) : [];
  const withSkills = actor ? await Promise.all(programs.map(async (p) => ({ p, skills: await studentSkills(actor, p.program_id) }))) : [];

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-6">
      <Link href="/today" className="min-h-11 self-start py-2 font-semibold text-ink/70">
        ← Về Hôm nay
      </Link>
      <h1 className="text-2xl font-extrabold">Học theo kỹ năng</h1>
      {withSkills.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 text-ink/70">Bố mẹ chưa mở chương trình nào cho em.</p>
      ) : (
        withSkills.map(({ p, skills }) => (
          <section key={p.program_id} className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">{p.title}</h2>
            {skills.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-ink/70">Chưa có kỹ năng nào được mở. Bố mẹ đang duyệt.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {skills.map((s) => (
                  <li key={s.skill_id}>
                    <Link
                      href={`/hoc/${encodeURIComponent(p.program_id)}/${encodeURIComponent(s.skill_id)}`}
                      className="flex min-h-14 flex-col gap-1 rounded-2xl bg-white px-5 py-3 no-underline"
                      style={{ borderLeft: `6px solid ${color}` }}
                    >
                      <span className="font-bold text-ink">{s.name}</span>
                      <span className="text-sm text-ink/60">
                        {s.mastered
                          ? "✓ Thành thạo"
                          : s.attempts === 0
                            ? `${s.available} câu đang chờ em`
                            : `Đã làm ${s.attempts} · đạt ${s.passDays}/${MASTERY_DAYS} ngày${s.confirmedPercent !== null ? ` · ${s.confirmedPercent}%` : ""}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))
      )}
      <p className="text-sm text-ink/60">Thành thạo: làm đúng (bố mẹ xác nhận) ở {MASTERY_DAYS} ngày khác nhau, mỗi ngày một câu mới.</p>
    </main>
  );
}
