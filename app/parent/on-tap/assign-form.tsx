"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { sendJson } from "@/lib/api-client";
import {
  assignBody,
  assignProblem,
  DEFAULT_ASSIGN_MINUTES,
  defaultRange,
} from "@/lib/parent/assignRange";
import { WEEKDAY_LABELS } from "@/lib/subjects";

type Kid = { id: string; name: string };

/**
 * Đợt 3: "Giao cho con" one Xưởng review app for a date range — a bài bổ sung (Phần 1) linked to the
 * app, every chosen weekday from one date to another, turning itself off after the end date.
 */
export function AssignForm({
  appTitle,
  url,
  kids,
  childId,
  today,
}: {
  appTitle: string;
  url: string;
  kids: Kid[];
  childId: string | null;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn self-start bg-accent text-sm text-white"
      >
        {saved ? `${saved} · Giao thêm` : "Giao cho con"}
      </button>
    );
  return (
    <AssignFields
      appTitle={appTitle}
      url={url}
      kids={kids}
      childId={childId}
      today={today}
      onSaved={(m) => {
        setSaved(m);
        setOpen(false);
      }}
      onCancel={() => setOpen(false)}
    />
  );
}

/** The fields of one assignment (used on App ôn tập and in Giao bài's "+ Giao cho con" sheet). */
export function AssignFields({
  appTitle,
  url,
  kids,
  childId,
  today,
  onSaved,
  onCancel,
}: {
  appTitle: string;
  url: string;
  kids: Kid[];
  childId: string | null;
  today: string;
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const uid = useId();
  const choices = childId ? kids.filter((k) => k.id === childId) : kids;
  const range = defaultRange(today);
  const [v, setV] = useState({
    childId: choices.length === 1 ? choices[0]!.id : "",
    from: range.from,
    until: range.until,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    minutes: String(DEFAULT_ASSIGN_MINUTES),
    exam: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    // The link must be absolute (the template schema refuses a bare path); without NEXT_PUBLIC_APP_URL
    // studyAppUrl gives "/on-tap/<slug>", so complete it with this page's own origin.
    const link = /^https?:\/\//.test(url)
      ? url
      : new URL(url, window.location.origin).href;
    const c = {
      childId: v.childId,
      appTitle,
      url: link,
      from: v.from,
      until: v.until,
      weekdays: v.weekdays,
      minutes: Number(v.minutes),
      exam: v.exam,
    };
    const problem = assignProblem(c, today);
    if (problem) return setError(problem);
    setBusy(true);
    const err = await sendJson("POST", "/api/admin/templates", assignBody(c));
    setBusy(false);
    if (err) return setError(err);
    onSaved(
      `Đã giao cho ${kids.find((k) => k.id === v.childId)?.name ?? "con"} ✓`,
    );
    router.refresh();
  }

  const input =
    "min-h-11 rounded-xl border border-ink/30 bg-white px-3 text-base font-normal";
  const toggleDay = (d: number) =>
    setV({
      ...v,
      weekdays: v.weekdays.includes(d)
        ? v.weekdays.filter((w) => w !== d)
        : [...v.weekdays, d],
    });
  return (
    <form
      onSubmit={submit}
      aria-label={`Giao ${appTitle}`}
      className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-[#F4F8F6] p-3"
    >
      <p className="text-sm text-ink/70">
        Thành <b>bài bổ sung</b> (bắt buộc) trong những ngày đã chọn. Qua ngày
        kết thúc thì tự tắt.
      </p>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Cho con
        <select
          value={v.childId}
          onChange={(e) => setV({ ...v, childId: e.target.value })}
          className={input}
        >
          {choices.length !== 1 && <option value="">Chọn con…</option>}
          {choices.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Từ ngày
          <input
            type="date"
            required
            value={v.from}
            min={today}
            max={v.until || undefined}
            onChange={(e) => setV({ ...v, from: e.target.value })}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Đến hết ngày
          <input
            type="date"
            required
            value={v.until}
            min={v.from || today}
            onChange={(e) => setV({ ...v, until: e.target.value })}
            className={input}
          />
        </label>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Những thứ</legend>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={v.weekdays.includes(d)}
              onClick={() => toggleDay(d)}
              className={`min-h-11 rounded-lg border text-sm font-bold ${v.weekdays.includes(d) ? "border-ink bg-ink text-white" : "border-ink/30 bg-white"}`}
            >
              {WEEKDAY_LABELS[d]}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Tối thiểu mỗi ngày (phút)
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={240}
          value={v.minutes}
          onChange={(e) => setV({ ...v, minutes: e.target.value })}
          className={input}
        />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          id={`${uid}-exam`}
          type="checkbox"
          checked={v.exam}
          onChange={(e) => setV({ ...v, exam: e.target.checked })}
          className="size-5"
        />
        <span>
          Bài ôn thi{" "}
          <span className="text-ink/60">— con thấy nhãn “Ôn thi”</span>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="btn bg-accent text-sm text-white disabled:opacity-60"
        >
          {busy ? "Đang giao…" : "Giao bài"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="btn border border-ink/20 bg-white text-sm"
        >
          Thôi
        </button>
      </div>
    </form>
  );
}
