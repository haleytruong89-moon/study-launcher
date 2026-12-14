"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Preview {
  tuNgay: string;
  denNgay: string;
  keys: string[];
  items: number;
  recurring: number;
  template: number;
  warnings: string[];
  summary: { perChild: { childId: string; count: number }[]; added: number; updated: number; keptDone: number; unknownSlugs: string[] } | null;
  saved: boolean;
}

/** Pick the file → preview (which child each key is, counts, warnings) → Ghi lịch. */
export function PlanUpload({ kids, lastKeys }: { kids: { id: string; name: string }[]; lastKeys: Record<string, string> }) {
  const router = useRouter();
  const [text, setText] = useState<string | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>(lastKeys);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(content: string, chosen: Record<string, string>, commit: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/lich/nhap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: content, keys: chosen, commit }),
      });
      const data = (await res.json().catch(() => null)) as (Preview & { error?: string }) | null;
      if (!res.ok || !data) {
        setPreview(null);
        setError(data?.error ?? "Chưa đọc được tệp, thử lại.");
        return;
      }
      setPreview(data);
      if (data.saved) router.refresh();
    } catch {
      setError("Mất mạng, thử lại.");
    } finally {
      setBusy(false);
    }
  }

  const name = (id: string) => kids.find((k) => k.id === id)?.name ?? "?";
  const allKeysChosen = preview ? preview.keys.every((k) => keys[k]) : false;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Tệp kế hoạch
        <input
          type="file"
          accept=".json,application/json"
          className="min-h-11 text-base"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const t = await f.text();
            setText(t);
            await send(t, keys, false);
          }}
        />
      </label>

      {preview && (
        <div className="flex flex-col gap-2 rounded-xl bg-bg p-3 text-sm">
          <p className="font-bold">
            Lịch {preview.tuNgay} đến {preview.denNgay}: {preview.items} việc, {preview.recurring} lịch lặp, {preview.template} ô tuần mẫu.
          </p>
          {preview.keys.map((k) => (
            <label key={k} className="flex min-h-11 items-center justify-between gap-2">
              <span>
                Khoá <b>{k}</b> là
              </span>
              <select
                aria-label={`Khoá ${k} là con nào`}
                className="min-h-11 rounded-lg border border-ink/20 bg-white px-2 text-base"
                value={keys[k] ?? ""}
                onChange={async (e) => {
                  const next = { ...keys, [k]: e.target.value };
                  setKeys(next);
                  if (text) await send(text, next, false);
                }}
              >
                <option value="">Chọn con…</option>
                {kids.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {preview.summary && (
            <>
              <p>
                {preview.summary.perChild.map((p) => `${name(p.childId)}: ${p.count} việc`).join(" · ")}. Mới {preview.summary.added}, cập nhật{" "}
                {preview.summary.updated} (giữ {preview.summary.keptDone} việc đã xong).
              </p>
              {preview.summary.unknownSlugs.length > 0 && (
                <p className="font-semibold text-[#8A3E10]">
                  Chưa có gói ôn: {preview.summary.unknownSlugs.join(", ")}. Việc vẫn hiện nhưng chưa có nút mở gói.
                </p>
              )}
            </>
          )}
          {preview.warnings.map((w) => (
            <p key={w} className="text-[#8A3E10]">
              {w}
            </p>
          ))}
          {preview.saved ? (
            <p className="font-bold text-accent">Đã ghi lịch.</p>
          ) : (
            <button
              type="button"
              disabled={busy || !allKeysChosen || !text}
              onClick={() => text && send(text, keys, true)}
              className="min-h-12 rounded-xl bg-accent px-4 font-bold text-white disabled:opacity-40"
            >
              Ghi lịch
            </button>
          )}
        </div>
      )}
      {error && <p className="text-sm font-semibold text-[#C2412D]">{error}</p>}
    </div>
  );
}
