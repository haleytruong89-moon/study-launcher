"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "@/lib/api-client";

/** "Xác nhận" / "Không đúng" for a study-log line that waits for a parent (H2c). */
export function ReviewButtons({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (decision: "confirmed" | "rejected") => {
    setBusy(true);
    setError(null);
    const err = await sendJson("POST", `/api/admin/study-log/${id}/review`, { decision });
    setBusy(false);
    if (err) setError(err);
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={`Xác nhận: ${label}`} className="grid grid-cols-[2fr_1fr] gap-2">
        <button type="button" disabled={busy} onClick={() => void send("confirmed")} className="min-h-11 rounded-xl bg-accent font-bold text-white disabled:opacity-60">
          Xác nhận
        </button>
        <button type="button" disabled={busy} onClick={() => void send("rejected")} className="min-h-11 rounded-xl border border-ink/30 bg-white font-bold disabled:opacity-60">
          Không đúng
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
