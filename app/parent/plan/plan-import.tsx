"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { NETWORK_ERROR } from "@/lib/api-client";
import { PLAN_FILE_MAX_BYTES } from "@/lib/plan/file";
import type { PlanPreview, WarningLevel } from "@/lib/plan/preview";

type Kid = { id: string; name: string };
type PreviewResponse = { ok: true; preview: PlanPreview; keyMap: Record<string, string> };
type SaveResponse = { ok: true; preview: PlanPreview; saved: { inserted: number; updated: number; keptDone: number } };

const TONE: Record<WarningLevel, string> = {
  error: "bg-[#FBE1DC] text-[#7A2414]",
  warn: "bg-[#FFF3D6] text-[#5C3D05]",
  info: "bg-[#E2EEE9] text-[#1F4A3E]",
};
const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

async function post(body: unknown): Promise<{ data: unknown; error: string | null }> {
  try {
    const res = await fetch("/api/admin/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return { data: null, error: data?.error ?? "Có lỗi, thử lại sau." };
    return { data, error: null };
  } catch {
    return { data: null, error: NETWORK_ERROR };
  }
}

/** Pick a plan file → preview (counts, child keys, warnings) → save. Nothing is saved before "Ghi". */
export function PlanImport({ kids }: { kids: Kid[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [keyMap, setKeyMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function reset() {
    setText(null);
    setFileName("");
    setPreview(null);
    setKeyMap({});
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function check(nextText: string, nextMap: Record<string, string>) {
    setBusy(true);
    setError(null);
    const { data, error: err } = await post({ text: nextText, keyMap: nextMap, save: false });
    setBusy(false);
    if (err) {
      setPreview(null);
      return setError(err);
    }
    const r = data as PreviewResponse;
    setPreview(r.preview);
    setKeyMap(r.keyMap);
  }

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    setDone(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > PLAN_FILE_MAX_BYTES) {
      reset();
      return setError("Tệp lớn quá 512 KB.");
    }
    const t = await file.text();
    setText(t);
    setFileName(file.name);
    await check(t, {});
  }

  async function choose(key: string, childId: string) {
    const next = { ...keyMap, [key]: childId };
    setKeyMap(next);
    if (text) await check(text, next);
  }

  async function save() {
    if (!text || !preview?.canSave) return;
    setBusy(true);
    setError(null);
    const { data, error: err } = await post({ text, keyMap, save: true });
    setBusy(false);
    if (err) return setError(err);
    const { saved, preview: p } = data as SaveResponse;
    reset();
    setDone(`Đã ghi lịch ${dm(p.fromDate)} – ${dm(p.toDate)}: ${saved.inserted} mục mới, ${saved.updated} mục cập nhật${saved.keptDone ? `, ${saved.keptDone} mục giữ "xong"` : ""}.`);
    router.refresh();
  }

  const select = "min-h-11 rounded-xl border border-ink/30 bg-white px-3 text-base";
  return (
    <section aria-label="Nhập tệp" className="flex flex-col gap-4 rounded-2xl bg-white p-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Tệp kế hoạch (.json, tối đa 512 KB)
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={pick} disabled={busy} className="min-h-11 text-base font-normal" />
      </label>
      {busy && !preview && <p className="text-sm text-ink/70">Đang đọc tệp…</p>}

      {preview && (
        <>
          <h2 className="text-lg font-extrabold">Xem trước{fileName ? `: ${fileName}` : ""}</h2>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [`${dm(preview.fromDate)} – ${dm(preview.toDate)}`, "áp dụng"],
              [String(preview.itemCount), `mục theo ngày (${preview.newCount} mới, ${preview.updatedCount} cập nhật)`],
              [String(preview.repeatCount), "lịch lặp"],
              [String(preview.weekCount), "ca trong tuần mẫu"],
            ].map(([big, small]) => (
              <div key={small} className="flex flex-col rounded-xl bg-bg p-3">
                <dt className="order-2 text-xs text-ink/70">{small}</dt>
                <dd className="text-xl font-extrabold">{big}</dd>
              </div>
            ))}
          </dl>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-bold">Mã con trong tệp</legend>
            <div className="flex flex-wrap gap-4">
              {preview.childKeys.map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm font-semibold">
                  <code className="rounded bg-bg px-2 py-1">{k}</code> là
                  <select value={keyMap[k] ?? ""} onChange={(e) => choose(k, e.target.value)} disabled={busy} className={select}>
                    <option value="">— Chọn con —</option>
                    {kids.map((kid) => (
                      <option key={kid.id} value={kid.id}>
                        {kid.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="text-xs text-ink/60">Chỉ hỏi lần đầu, lần sau Launcher nhớ.</p>
          </fieldset>

          {preview.warnings.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Cần bố mẹ biết">
              {preview.warnings.map((w) => (
                <li key={w.title} className={`flex flex-col gap-0.5 rounded-xl px-3 py-2 text-sm ${TONE[w.level]}`}>
                  <b>{w.title}</b>
                  <span>{w.detail}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={busy || !preview.canSave} className="btn bg-accent text-white disabled:opacity-50">
              {busy ? "Đang ghi…" : `Ghi ${preview.itemCount} mục`}
            </button>
            <button type="button" onClick={reset} disabled={busy} className="btn border border-ink/30 bg-white">
              Chọn tệp khác
            </button>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm font-semibold text-green-800">
          {done}
        </p>
      )}
    </section>
  );
}
