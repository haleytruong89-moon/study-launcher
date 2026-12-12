import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AleError, getActor, nextQuestion } from "@/lib/ale/dal";
import { Practice } from "./practice";

export const dynamic = "force-dynamic";

/** One question of a skill at a time: the server picks it (new first, then the oldest revisit). */
export default async function SkillPractice({ params }: { params: Promise<{ program: string; skill: string }> }) {
  const me = await getCurrentUser();
  if (!me?.profile) redirect("/login?next=/hoc");
  const { program, skill } = await params;
  const programId = decodeURIComponent(program);
  const skillId = decodeURIComponent(skill);
  const actor = await getActor(me);
  let next = null;
  try {
    next = actor ? await nextQuestion(actor, programId, skillId) : null;
  } catch (e) {
    if (!(e instanceof AleError)) throw e;
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <Link href="/hoc" className="min-h-11 self-start py-2 font-semibold text-ink/70">
        ← Các kỹ năng
      </Link>
      {next ? (
        <Practice key={next.version_id} programId={programId} versionId={next.version_id} skillName={next.skill_name} question={next.question} />
      ) : (
        <p className="rounded-2xl bg-white p-5 text-ink/70">Chưa có câu nào mở cho kỹ năng này.</p>
      )}
    </main>
  );
}
