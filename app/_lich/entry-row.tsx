"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Entry } from "@/lib/lich/day";
import { KIND_COLOR, KIND_LABEL, STATUS_LABEL } from "./labels";

type Status = keyof typeof STATUS_LABEL;
const PARENT_CHOICES: Status[] = ["chua", "dang", "xong", "doi"];
const CHILD_CHOICES: Status[] = ["dang", "xong"];

/**
 * One row of lịch Hôm nay: time, kind, subject, what to do, the goal, the pack button and the
 * one-tap status (parents: any item; the child: own "con" items, Đang làm / Xong only).
 */
export function EntryRow({ entry, date, viewer, current }: { entry: Entry; date: string; viewer: "parent" | "child"; current: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = entry.status !== null && (viewer === "parent" || entry.owner === "con");
  const choices = viewer === "parent" ? PARENT_CHOICES : CHILD_CHOICES;
  const done = entry.status === "xong";
  const moved = entry.status === "doi" || entry.status === "bo";

  async function set(status: Status) {
    if (busy || status === entry.status) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/lich/trang-thai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, key: entry.key, status }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) setError(data?.error ?? "Chưa lưu được, thử lại.");
      else router.refresh();
    } catch {
      setError("Mất mạng, thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      data-key={entry.key}
      aria-current={current ? "true" : undefined}
      className={`flex flex-col gap-1.5 rounded-2xl border p-3 ${current ? "border-accent bg-accent/5 ring-2 ring-accent" : "border-ink/10 bg-white"} ${moved ? "opacity-55" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {entry.start && (
          <span className="font-bold tabular-nums">
            {entry.start}–{entry.end}
          </span>
        )}
        <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: KIND_COLOR[entry.kind] }}>
          {KIND_LABEL[entry.kind]}
        </span>
        {entry.subject && <span className="font-semibold text-ink/70">{entry.subject}</span>}
        {current && <span className="font-extrabold text-accent">Đang diễn ra</span>}
        {entry.fromYesterday && <span className="rounded-full bg-[#FBE7D6] px-2 py-0.5 text-xs font-bold text-[#8A3E10]">từ hôm qua</span>}
        {entry.note && <span className="text-xs font-semibold text-[#8A3E10]">{entry.note}</span>}
      </div>
      <p className={`font-semibold ${done ? "line-through decoration-ink/40" : ""}`}>{entry.title}</p>
      {entry.goal && <p className="text-sm text-ink/75">Đích: {entry.goal}</p>}
      {entry.yieldFor && entry.status === "chua" && (
        <p className="text-sm font-semibold text-[#8A3E10]">Gợi ý: nhường ca này cho bài cô giao ({entry.yieldFor}), chuyển việc này sang mai.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {entry.slug && (
          <a href={`/on-tap/${entry.slug}`} className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-bold text-white">
            Mở gói
          </a>
        )}
        {editable &&
          choices.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              aria-pressed={entry.status === s}
              onClick={() => set(s)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold disabled:opacity-50 ${entry.status === s ? "border-accent bg-accent text-white" : "border-ink/20 bg-white"}`}
            >
              {s === "doi" && entry.yieldFor ? "Nhường, dời sang mai" : s === "doi" ? "Dời sang mai" : STATUS_LABEL[s]}
            </button>
          ))}
        {!editable && entry.status && <span className="text-sm text-ink/60">{STATUS_LABEL[entry.status]} · bố mẹ đánh dấu</span>}
      </div>
      {error && <p className="text-sm text-[#C2412D]">{error}</p>}
    </li>
  );
}
