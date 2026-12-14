"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "@/lib/api-client";

export function SetupButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        className="min-h-12 rounded-2xl bg-accent px-5 font-bold text-white disabled:opacity-50"
        onClick={async () => {
          setBusy(true);
          const err = await sendJson("POST", "/api/ale/setup", {});
          setBusy(false);
          if (err) return setError(err);
          router.refresh();
        }}
      >
        Bật cho gia đình (tôi quản lý và duyệt)
      </button>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function EnrollForm({ childId, name, current, programs }: { childId: string; name: string; current: string[]; programs: { id: string; label: string }[] }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(new Set(current));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = chosen.size !== current.length || current.some((p) => !chosen.has(p));
  return (
    <fieldset className="flex flex-col gap-1 rounded-2xl bg-white p-4">
      <legend className="sr-only">Chương trình của {name}</legend>
      <p className="font-bold">{name}</p>
      {programs.map((p) => (
        <label key={p.id} className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={chosen.has(p.id)}
            onChange={(e) => {
              const next = new Set(chosen);
              if (e.target.checked) next.add(p.id);
              else next.delete(p.id);
              setChosen(next);
              setMsg(null);
            }}
          />
          <span>{p.label}</span>
        </label>
      ))}
      <button
        type="button"
        disabled={!dirty || busy}
        className="mt-2 min-h-11 self-start rounded-xl bg-accent px-4 font-semibold text-white disabled:opacity-40"
        onClick={async () => {
          setBusy(true);
          const err = await sendJson("POST", "/api/ale/admin/enroll", { childId, programIds: [...chosen] });
          setBusy(false);
          setMsg(err ?? "Đã lưu.");
          if (!err) router.refresh();
        }}
      >
        Lưu
      </button>
      {msg && <p className="text-sm text-ink/70">{msg}</p>}
    </fieldset>
  );
}

export function ApproveButton({ programId, skillId, count }: { programId: string; skillId: string; count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (count === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        className="min-h-12 rounded-2xl bg-accent px-5 font-bold text-white disabled:opacity-50"
        onClick={async () => {
          if (!confirm(`Mở ${count} câu của kỹ năng này cho con? Câu đã mở không đóng lại được, chỉ ngừng dùng.`)) return;
          setBusy(true);
          const err = await sendJson("POST", "/api/ale/admin/approve", { programId, skillId });
          setBusy(false);
          setMsg(err ?? "Đã duyệt và mở cho con.");
          if (!err) router.refresh();
        }}
      >
        Duyệt và mở {count} câu cho con
      </button>
      {msg && <p className="text-sm text-ink/70">{msg}</p>}
    </div>
  );
}

type Criterion = { criterion_id: string; label: string; max_score: number };

export function ConfirmForm({ attemptId, criteria, initial }: { attemptId: string; criteria: Criterion[]; initial: Record<string, number | null> | null }) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, string>>(
    Object.fromEntries(criteria.map((c) => [c.criterion_id, initial?.[c.criterion_id] != null ? String(initial[c.criterion_id]) : ""])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(criteria.map((c) => [c.criterion_id, scores[c.criterion_id] === "" ? null : Number(scores[c.criterion_id])]));
        setBusy(true);
        const err = await sendJson("POST", "/api/ale/admin/confirm", { attemptId, scores: body });
        setBusy(false);
        if (err) return setError(err);
        router.refresh();
      }}
    >
      {criteria.map((c) => (
        <label key={c.criterion_id} className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-sm">
            {c.label} <span className="text-ink/50">(tối đa {c.max_score})</span>
          </span>
          <span className="flex items-center gap-1">
            <button type="button" className="min-h-11 rounded-lg bg-ink/10 px-3 text-sm" onClick={() => setScores({ ...scores, [c.criterion_id]: String(c.max_score) })}>
              Đủ
            </button>
            <input
              inputMode="decimal"
              className="h-11 w-20 rounded-lg border border-ink/20 px-2 text-right"
              value={scores[c.criterion_id] ?? ""}
              onChange={(e) => setScores({ ...scores, [c.criterion_id]: e.target.value.replace(",", ".") })}
              aria-label={`Điểm ${c.label}`}
            />
          </span>
        </label>
      ))}
      <button type="submit" disabled={busy} className="min-h-11 self-start rounded-xl bg-accent px-4 font-semibold text-white disabled:opacity-50">
        Xác nhận
      </button>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
