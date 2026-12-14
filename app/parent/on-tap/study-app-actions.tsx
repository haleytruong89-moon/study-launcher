"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "@/lib/api-client";

type Kid = { id: string; name: string };

/** One app's buttons: try it, copy its address (for a task's Link), turn it on / off, change who it is for. */
export function StudyAppActions({
  id,
  slug,
  active,
  url,
  childId,
  kids,
}: {
  id: string;
  slug: string;
  active: boolean;
  url: string;
  childId: string | null;
  kids: Kid[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(`Không chép được, chép tay: ${url}`);
    }
  }

  async function toggle() {
    setError(null);
    setBusy(true);
    const err = await sendJson("PATCH", `/api/admin/study-apps/${id}`, {
      active: !active,
    });
    setBusy(false);
    if (err) return setError(err);
    router.refresh();
  }

  async function changeFor(value: string) {
    setError(null);
    setBusy(true);
    // "" = whole family (child_id null); the server checks the child is in this family.
    const err = await sendJson("PATCH", `/api/admin/study-apps/${id}`, {
      childId: value || null,
    });
    setBusy(false);
    if (err) return setError(err);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {/* The app is a standalone page, not a Next.js route: plain <a>. */}
        <a
          href={`/on-tap/${slug}`}
          className="btn border border-ink/20 bg-white text-sm no-underline"
        >
          Mở thử
        </a>
        <button
          type="button"
          onClick={() => void copy()}
          className="btn border border-ink/20 bg-white text-sm"
        >
          {copied ? "Đã chép link ✓" : "Chép link"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggle()}
          className="btn border border-ink/20 bg-white text-sm"
        >
          {busy ? "Đang lưu…" : active ? "Tắt app" : "Bật lại"}
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        Dành cho
        <select
          value={childId ?? ""}
          disabled={busy}
          onChange={(e) => void changeFor(e.target.value)}
          className="min-h-11 rounded-xl border border-ink/30 bg-white px-3 text-base font-normal"
        >
          <option value="">Cả nhà</option>
          {kids.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
