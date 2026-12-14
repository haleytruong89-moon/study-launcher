"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "@/lib/api-client";
import { addDays } from "@/lib/time";
import type { BoardTemplate } from "@/lib/parent/assignBoard";

/** "Gia hạn 3 ngày" for a Xưởng assignment ending soon: the same template, end date + 3 days. */
export function ExtendButton({ t }: { t: BoardTemplate }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!t.activeUntil) return null;
  const until = addDays(t.activeUntil, 3);
  async function extend() {
    setBusy(true);
    setError(null);
    const err = await sendJson("PATCH", `/api/admin/templates/${t.id}`, {
      childId: t.child_id,
      part: t.part,
      title: t.title,
      subject: t.subject,
      appSlotId: t.app_slot_id,
      weekdays: t.weekdays,
      minMinutes: t.min_minutes,
      deepLink: t.deep_link,
      sort: t.sort,
      active: t.active,
      activeFrom: t.activeFrom,
      activeUntil: until,
    });
    setBusy(false);
    if (err) return setError(err);
    router.refresh();
  }
  return (
    <div className="flex shrink-0 flex-col items-end">
      <button
        type="button"
        disabled={busy}
        onClick={() => void extend()}
        className="btn border border-ink/20 bg-white text-sm disabled:opacity-60"
      >
        {busy ? "Đang lưu…" : "Gia hạn 3 ngày"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
