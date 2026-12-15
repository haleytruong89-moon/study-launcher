"use client";

import { useEffect, useRef, useState } from "react";
import type { DayState } from "@/lib/dayState";
import type { DeskData } from "@/lib/desk/deskData";
import { deskTrays, type DeskTray } from "@/lib/desk/deskView";
import { SELF_KINDS, type SelfReport } from "@/lib/desk/selfReport";

const TONE = { ok: "bg-accent/10 text-accent", wait: "bg-amber-100 text-amber-900", no: "bg-red-50 text-red-800" } as const;
const TRAY_ICON: Record<DeskTray["key"], string> = { school: "📷", tasks: "✅", xuong: "🧪" };

/**
 * The desk data of the band, kept by the Today screen (not by the band): the band mounts each time
 * the child opens Góc học tập, and a fetch on mount drew the page without the band first, then
 * pushed everything down when it arrived (the "old screen" flashing, 15/12/2026). The page reads
 * it on the server for the first paint; it is read again when a task is finished (its line
 * appears in "Hôm nay con đã làm") and after a self-report (`reload`).
 */
export function useDesk(initial: DeskData | null, doneCount: number): { desk: DeskData | null; reload: () => void } {
  const [desk, setDesk] = useState<DeskData | null>(initial);
  const [tick, setTick] = useState(0);
  // The server already read it for this render: skip the first read when it did.
  const skip = useRef(initial !== null);
  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    let live = true;
    fetch("/api/desk", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<DeskData>) : null))
      .then((d) => {
        if (live && d) setDesk(d);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [doneCount, tick]);
  return { desk, reload: () => setTick((t) => t + 1) };
}

/**
 * H2b "Bàn làm việc" (parent decisions 05/12/2026): a band on top of Góc học tập, shown when the
 * family switch is on (Luật trong nhà). Trays by source with open work only, the Xưởng review
 * apps to open, "Tự ghi việc ngoài app", and today's study log with its labels. Display only:
 * the list, the work panel, lock/unlock below are unchanged.
 */
export function DeskBand({ s, color, desk, onSaved }: { s: DayState; color: string; desk: DeskData | null; onSaved: () => void }) {
  const [writing, setWriting] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!desk || !desk.enabled) return null;
  const { trays, empty } = deskTrays(s, desk.apps);
  const studied = desk.summary ? desk.summary.appMinutes + desk.summary.parentMinutes + desk.summary.selfMinutes : 0;

  return (
    <section aria-labelledby="desk-h" className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="desk-h" className="text-[19px] font-bold">
          Phải làm hôm nay
        </h3>
        <span className="text-sm font-semibold text-ink/75">Hôm nay con đã học {studied}′</span>
      </div>

      {trays.length === 0 ? (
        <p className="font-semibold">✓ Hôm nay không còn bài nào phải làm.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {trays.map((t) => (
            <article key={t.key} aria-label={t.label} className="flex flex-col gap-2 rounded-xl border border-ink/10 p-3" style={{ borderTop: `5px solid ${color}` }}>
              <h4 className="flex items-center justify-between gap-2 font-bold">
                <span>
                  <span aria-hidden>{TRAY_ICON[t.key]} </span>
                  {t.label}
                </span>
                <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: color }}>
                  {t.count} {t.key === "xuong" ? "app" : "việc"}
                </span>
              </h4>
              <p className={`text-[13px] ${t.sub === "Có bài quá hạn" ? "font-bold text-amber-800" : "text-ink/70"}`}>{t.sub}</p>
              {t.key === "xuong" ? (
                <ul className="flex flex-col gap-1">
                  {desk.apps.map((a) => (
                    <li key={a.slug}>
                      {/* The app is a standalone page, not a Next.js route: plain <a>. */}
                      <a href={`/on-tap/${a.slug}`} className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-bg px-3 font-semibold no-underline">
                        <span className="text-ink">{a.title}</span>
                        <span className="text-sm whitespace-nowrap" style={{ color }}>
                          Vào ôn ›
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <a href="#ht-list" className="mt-auto inline-flex min-h-11 items-center text-sm font-bold no-underline" style={{ color }}>
                  Xem trong danh sách ↓
                </a>
              )}
            </article>
          ))}
        </div>
      )}
      {empty.length > 0 && trays.length > 0 && <p className="text-[13px] text-ink/60">✓ Không có bài: {empty.join(", ")}</p>}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-base font-bold">Hôm nay con đã làm</h4>
          {!writing && (
            <button
              type="button"
              onClick={() => {
                setWriting(true);
                setSaved(false);
              }}
              className="btn border-[1.5px] bg-white text-sm"
              style={{ borderColor: color, color }}
            >
              ✏️ Tự ghi việc ngoài app
            </button>
          )}
        </div>
        {saved && (
          <p role="status" className="text-sm font-semibold text-accent">
            Đã ghi. Bố mẹ sẽ xác nhận.
          </p>
        )}
        {writing && (
          <SelfReportForm
            color={color}
            onCancel={() => setWriting(false)}
            onSaved={() => {
              setWriting(false);
              setSaved(true);
              onSaved();
            }}
          />
        )}
        {desk.rows.length === 0 ? (
          <p className="text-sm text-ink/70">Chưa có. Con bấm Xong một việc, hoặc tự ghi việc ngoài app, là hiện ở đây.</p>
        ) : (
          <ul className="flex flex-col">
            {desk.rows.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 border-t border-ink/10 py-2 first:border-t-0">
                <span className="flex flex-col">
                  <span className="font-semibold">
                    <span className="text-ink/60 tabular-nums">{r.time}</span> · {r.title}
                  </span>
                  <span className="text-[13px] text-ink/70">
                    {r.source}
                    {r.minutes > 0 ? ` · ${r.minutes}′` : ""}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${TONE[r.tone]}`}>{r.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const KINDS = Object.entries(SELF_KINDS) as [SelfReport["kind"], string][];

/** "Tự ghi việc ngoài app": what the Launcher cannot see; a parent confirms it, it never reaches the wallet. */
function SelfReportForm({ color, onCancel, onSaved }: { color: string; onCancel: () => void; onSaved: () => void }) {
  const [clientId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<SelfReport["kind"] | null>(null);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState("30");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const m = Number(minutes);
    if (!kind) return setError("Con chọn loại việc trước đã.");
    if (!Number.isInteger(m) || m < 0 || m > 180) return setError("Số phút từ 0 đến 180.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/desk/self-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, note: note.trim(), minutes: m, clientId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Chưa ghi được, con thử lại nhé.");
        return;
      }
      onSaved();
    } catch {
      setError("Chưa ghi được, con thử lại nhé.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      aria-label="Tự ghi việc ngoài app"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-3 rounded-xl bg-bg p-3"
    >
      <p className="text-[13px] text-ink/70">Việc con làm ngoài các app: học thêm, đọc sách giấy, điểm kiểm tra… Bố mẹ sẽ xác nhận. Phần này không cộng giờ chơi.</p>
      <div role="group" aria-label="Loại việc" className="flex flex-wrap gap-2">
        {KINDS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setError(null);
            }}
            className="min-h-11 rounded-full border-[1.5px] bg-white px-3 text-sm font-semibold"
            style={kind === k ? { borderColor: color, color } : { borderColor: "#D3D8D0" }}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Ghi thêm (môn, điểm…)
        <input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} className="min-h-11 rounded-xl border border-ink/30 bg-white px-3 text-base font-normal" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Số phút
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={180}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          className="min-h-11 w-32 rounded-xl border border-ink/30 bg-white px-3 text-base font-normal"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn text-white disabled:opacity-60" style={{ background: color }}>
          Lưu
        </button>
        <button type="button" onClick={onCancel} className="btn border-[1.5px] border-ink/20 bg-white">
          Thôi
        </button>
      </div>
    </form>
  );
}
