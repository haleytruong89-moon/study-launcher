import Link from "next/link";
import { redirect } from "next/navigation";
import { requireParentPage } from "@/lib/admin/page";
import { getActor, pendingConfirmations } from "@/lib/ale/dal";
import { ParentHeader } from "../../parent-header";
import { ConfirmForm } from "../forms";
import { QuestionView } from "../question-view";

export const dynamic = "force-dynamic";

/** Written answers waiting for the parent: the child's answer, the key, the child's self-check prefilled. */
export default async function ConfirmPage() {
  const { me } = await requireParentPage();
  const actor = await getActor(me);
  if (!actor?.roles.has("reviewer")) redirect("/parent/hoc");
  const items = await pendingConfirmations(actor, 20);

  return (
    <>
      <ParentHeader title="Xác nhận bài làm" current="/parent/hoc" />
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        <Link href="/parent/hoc" className="min-h-11 self-start py-2 font-semibold text-ink/70">
          ← Học theo kỹ năng
        </Link>
        {items.length === 0 ? (
          <p className="rounded-2xl bg-white p-5 text-ink/70">Không có bài nào chờ xác nhận.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {items.map((i) => (
              <li key={i.attemptId} className="flex flex-col gap-3 rounded-2xl bg-white p-4">
                <p className="text-sm text-ink/60">
                  {i.childName} · {i.programId} · {new Date(i.submittedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                </p>
                <QuestionView q={i.question} />
                <div className="rounded-xl bg-bg p-3">
                  <p className="text-sm font-semibold text-ink/70">Con trả lời</p>
                  <p className="whitespace-pre-wrap">{i.response.text ?? i.response.option_id}</p>
                </div>
                <details>
                  <summary className="min-h-11 cursor-pointer font-semibold text-accent">Đáp án</summary>
                  {i.answer && <p className="whitespace-pre-wrap">{i.answer}</p>}
                  {i.steps.length > 0 && (
                    <ol className="list-decimal pl-5 text-sm">
                      {i.steps.map((s, k) => (
                        <li key={k}>{s}</li>
                      ))}
                    </ol>
                  )}
                </details>
                <p className="text-sm text-ink/60">{i.selfScores ? "Đã điền sẵn điểm con tự chấm, bố mẹ sửa nếu cần." : "Con chưa tự chấm."}</p>
                <ConfirmForm attemptId={i.attemptId} criteria={i.criteria} initial={i.selfScores} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
