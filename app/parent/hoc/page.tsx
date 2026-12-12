import Link from "next/link";
import { requireParentPage } from "@/lib/admin/page";
import { familyHasOwner, getActor, listChildEnrollments, listPrograms, listSkills, pendingConfirmations } from "@/lib/ale/dal";
import { ParentHeader } from "../parent-header";
import { EnrollForm, SetupButton } from "./forms";

export const dynamic = "force-dynamic";

/**
 * Học theo kỹ năng (ALE, decisions 12/12/2026): turn the engine on (explicit owner grant), choose each
 * child's programs, review content skill by skill, confirm answers. Nothing reaches a child before the
 * parent opens it here.
 */
export default async function AleParentPage() {
  const { me } = await requireParentPage();
  const actor = await getActor(me);
  const hasOwner = await familyHasOwner(me.profile.family_id);

  if (!actor?.roles.has("owner")) {
    return (
      <>
        <ParentHeader title="Học theo kỹ năng" current="/parent/hoc" />
        <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
          <p className="text-ink/80">
            Con luyện từng kỹ năng yếu (Nguyên: Toán, Văn; An: Toán, Anh), có lời giải sau khi nộp, theo dõi tiến bộ theo kỹ năng. Câu hỏi chỉ hiện
            cho con sau khi bố mẹ duyệt.
          </p>
          {hasOwner ? (
            <p className="rounded-2xl bg-white p-5 text-ink/70">Gia đình đã bật, người bật đang quản lý.</p>
          ) : (
            <SetupButton />
          )}
        </main>
      </>
    );
  }

  const [programs, kids, pending] = await Promise.all([listPrograms(actor.familyId), listChildEnrollments(actor), pendingConfirmations(actor, 50)]);
  const open = programs.filter((p) => p.status !== "Future" && p.question_count > 0);
  const skillsByProgram = await Promise.all(open.map(async (p) => ({ p, skills: await listSkills(actor.familyId, p.program_id) })));

  return (
    <>
      <ParentHeader title="Học theo kỹ năng" current="/parent/hoc" />
      <main className="mx-auto flex max-w-lg flex-col gap-8 px-4 py-6">
        <section className="flex flex-col gap-2">
          <Link href="/parent/hoc/xac-nhan" className="flex min-h-14 items-center justify-between rounded-2xl bg-white px-5 py-4 no-underline">
            <span className="font-bold text-ink">Bài chờ bố mẹ xác nhận</span>
            <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold text-white">{pending.length >= 50 ? "50+" : pending.length}</span>
          </Link>
          <p className="text-sm text-ink/60">Thành thạo chỉ tính bài bố mẹ đã xác nhận (hoặc câu trắc nghiệm máy chấm), đúng ở 3 ngày khác nhau.</p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Chương trình của từng con</h2>
          {kids.map((k) => (
            <EnrollForm
              key={k.childId}
              childId={k.childId}
              name={k.displayName}
              current={k.programs}
              programs={open.map((p) => ({ id: p.program_id, label: `${p.title} · ${p.program_id}` }))}
            />
          ))}
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Duyệt nội dung theo kỹ năng</h2>
          <p className="text-sm text-ink/60">
            Mở một kỹ năng, xem các câu kèm đáp án, bấm Duyệt để mở cả nhóm cho con. Câu bị giữ vì nguồn tài liệu không mở được.
          </p>
          {skillsByProgram.map(({ p, skills }) => (
            <details key={p.program_id} className="rounded-2xl bg-white p-4">
              <summary className="min-h-11 cursor-pointer font-bold">
                {p.title} · {p.program_id} <span className="font-normal text-ink/60">({p.published_count}/{p.question_count} câu đã mở)</span>
              </summary>
              <ul className="mt-2 flex flex-col divide-y divide-ink/10">
                {skills.map((s) => (
                  <li key={s.skill_id}>
                    <Link
                      href={`/parent/hoc/duyet/${encodeURIComponent(p.program_id)}/${encodeURIComponent(s.skill_id)}`}
                      className="flex min-h-11 items-center justify-between gap-2 py-2 no-underline"
                    >
                      <span className="text-ink">
                        <b>{s.skill_id}</b> {s.name}
                      </span>
                      <span className="shrink-0 text-sm text-ink/60">
                        {s.published > 0 ? `✓ ${s.published}` : ""} {s.review > 0 ? `· chờ ${s.review}` : ""} {s.held > 0 ? `· giữ ${s.held}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      </main>
    </>
  );
}
