import Link from "next/link";
import { redirect } from "next/navigation";
import { requireParentPage } from "@/lib/admin/page";
import { getActor, reviewSkill } from "@/lib/ale/dal";
import { ParentHeader } from "../../../../parent-header";
import { ApproveButton } from "../../../forms";
import { QuestionView } from "../../../question-view";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { review: "Chờ duyệt", approved: "Đã duyệt", published: "Đã mở", retired: "Ngừng dùng" };

/** All questions of one skill with their key and rubric; one button opens the group for the children. */
export default async function ReviewSkillPage({ params }: { params: Promise<{ program: string; skill: string }> }) {
  const { me } = await requireParentPage();
  const actor = await getActor(me);
  if (!actor?.roles.has("reviewer")) redirect("/parent/hoc");
  const { program, skill } = await params;
  const programId = decodeURIComponent(program);
  const skillId = decodeURIComponent(skill);
  const items = await reviewSkill(actor, programId, skillId);
  const ready = items.filter((i) => i.status === "review" && !i.held).length;

  return (
    <>
      <ParentHeader title={`Duyệt ${skillId}`} current="/parent/hoc" />
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        <Link href="/parent/hoc" className="min-h-11 self-start py-2 font-semibold text-ink/70">
          ← Học theo kỹ năng
        </Link>
        <p className="text-sm text-ink/70">
          {programId} · {items.length} câu. Đọc lướt vài câu, nếu ổn thì duyệt cả nhóm. Sai thì để nguyên và báo Claude sửa bằng phiên bản mới.
        </p>
        <ApproveButton programId={programId} skillId={skillId} count={ready} />
        <ol className="flex flex-col gap-3">
          {items.map((i, n) => (
            <li key={i.version_id} className="flex flex-col gap-2 rounded-2xl bg-white p-4">
              <p className="text-sm text-ink/60">
                {n + 1}. {i.version_id} · {i.mode} · {STATUS[i.status] ?? i.status} {i.held && <b className="text-red-700">· bị giữ (nguồn)</b>}
              </p>
              <QuestionView q={i.question} />
              <details>
                <summary className="min-h-11 cursor-pointer font-semibold text-accent">Đáp án và tiêu chí</summary>
                {i.answer && <p className="whitespace-pre-wrap"><b>Đáp án:</b> {i.answer}</p>}
                {i.steps.length > 0 && (
                  <ol className="list-decimal pl-5 text-sm">
                    {i.steps.map((s, k) => (
                      <li key={k}>{s}</li>
                    ))}
                  </ol>
                )}
                <ul className="mt-2 text-sm text-ink/70">
                  {i.criteria.map((c) => (
                    <li key={c.criterion_id}>
                      {c.criterion_id}: {c.label} ({c.max_score})
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
