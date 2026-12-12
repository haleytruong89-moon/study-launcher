"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { StudentQuestion } from "@/lib/ale/rules";
import { NETWORK_ERROR } from "@/lib/api-client";

type Criterion = { criterion_id: string; label: string; max_score: number };
type Result = { attemptId: string; answer: string | null; steps: string[]; criteria: Criterion[]; auto: { correct: boolean; correctOptionId: string } | null };

/** Answer → submit → see the solution → tick each criterion yourself → next question. */
export function Practice({ programId, versionId, skillName, question }: { programId: string; versionId: string; skillName: string; question: StudentQuestion }) {
  const router = useRouter();
  const clientKey = useMemo(() => crypto.randomUUID(), []);
  const [startedAt] = useState(() => new Date().toISOString());
  const [text, setText] = useState("");
  const [option, setOption] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [self, setSelf] = useState<Record<string, "full" | "half" | "zero">>({});
  const [selfDone, setSelfDone] = useState(false);

  async function post(url: string, body: unknown): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return res.ok ? { ok: true, data } : { ok: false, error: data?.error ?? "Có lỗi, thử lại sau." };
    } catch {
      return { ok: false, error: NETWORK_ERROR };
    }
  }

  async function submit() {
    setError(null);
    setBusy(true);
    // The same clientKey on a retry: the server stores the answer once.
    const r = await post("/api/ale/attempts", {
      programId,
      versionId,
      clientKey,
      startedAt,
      response: question.responseType === "choice" ? { option_id: option } : { text },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setResult(r.data as Result);
  }

  async function sendSelf() {
    if (!result) return;
    const scores = Object.fromEntries(
      result.criteria.map((c) => {
        const v = self[c.criterion_id];
        return [c.criterion_id, v === "full" ? c.max_score : v === "half" ? c.max_score / 2 : v === "zero" ? 0 : null];
      }),
    );
    setBusy(true);
    const r = await post(`/api/ale/attempts/${result.attemptId}/self`, { scores });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSelfDone(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm font-semibold text-ink/60">{skillName}</p>
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-5">
        {question.passageText && <blockquote className="whitespace-pre-wrap rounded-xl bg-bg p-3">{question.passageText}</blockquote>}
        <p className="whitespace-pre-wrap text-lg">{question.prompt}</p>
        {question.figureSvg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="Hình của đề" className="max-h-80 w-full object-contain" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(question.figureSvg)}`} />
        )}
        {question.responseType === "choice" ? (
          <div className="flex flex-col gap-2" role="radiogroup">
            {question.options.map((o) => {
              const mark = result?.auto ? (o.id === result.auto.correctOptionId ? "✓" : o.id === option ? "✗" : "") : "";
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={option === o.id}
                  disabled={!!result}
                  onClick={() => setOption(o.id)}
                  className={`min-h-12 rounded-xl border px-4 text-left ${option === o.id ? "border-accent bg-accent/10 font-semibold" : "border-ink/20"}`}
                >
                  {o.id}. {o.text} {mark}
                </button>
              );
            })}
          </div>
        ) : (
          <textarea
            className="min-h-40 rounded-xl border border-ink/20 p-3"
            placeholder="Viết các bước làm và đáp số (làm ra vở cũng được, chép lại ý chính)."
            value={text}
            disabled={!!result}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        {!result && (
          <button type="button" disabled={busy} onClick={submit} className="min-h-12 rounded-xl bg-accent font-bold text-white disabled:opacity-50">
            Nộp bài
          </button>
        )}
      </div>

      {result && (
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-5">
          {result.auto ? (
            <p className="text-lg font-bold">{result.auto.correct ? "✓ Đúng rồi!" : `Chưa đúng. Đáp án: ${result.auto.correctOptionId}`}</p>
          ) : (
            <p className="font-bold">Lời giải để em đối chiếu</p>
          )}
          {result.answer && <p className="whitespace-pre-wrap"><b>Đáp án:</b> {result.answer}</p>}
          {result.steps.length > 0 && (
            <ol className="list-decimal pl-5">
              {result.steps.map((s, k) => (
                <li key={k} className="whitespace-pre-wrap">{s}</li>
              ))}
            </ol>
          )}
          {!result.auto && !selfDone && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-ink/70">Em tự chấm từng ý (bố mẹ sẽ xem lại):</p>
              {result.criteria.map((c) => (
                <div key={c.criterion_id} className="flex flex-col gap-1">
                  <span className="text-sm">{c.label}</span>
                  <div className="flex gap-2">
                    {(["full", "half", "zero"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSelf({ ...self, [c.criterion_id]: v })}
                        className={`min-h-11 flex-1 rounded-lg border text-sm ${self[c.criterion_id] === v ? "border-accent bg-accent/10 font-semibold" : "border-ink/20"}`}
                      >
                        {v === "full" ? "Đủ" : v === "half" ? "Một nửa" : "Chưa có"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="button"
                disabled={busy || result.criteria.some((c) => !self[c.criterion_id])}
                onClick={sendSelf}
                className="min-h-12 rounded-xl bg-accent font-bold text-white disabled:opacity-40"
              >
                Gửi tự chấm
              </button>
            </div>
          )}
          {(result.auto || selfDone) && (
            <button type="button" onClick={() => router.refresh()} className="min-h-12 rounded-xl bg-accent font-bold text-white">
              Câu tiếp theo →
            </button>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
