"use client";

import { useState } from "react";
import { NETWORK_ERROR } from "@/lib/api-client";
import { NEXT_STATUS, PLAN_STATUS_LABEL, yieldHints, type ChildDay, type DayRow, type PlanStatus, type TopCard } from "@/lib/plan/day";
import type { PlanKind } from "@/lib/plan/file";

/**
 * Lịch Hôm nay của cả nhà (14/12/2026): one child's column of the evening plan, shared by the parent's
 * Hôm nay (two columns) and the child's Hôm nay (own column only). Display only: a mark never changes
 * lock/unlock or free time. Marks go to /api/plan/status; the screen keeps the new state locally.
 * P2 (14/12/2026): week-template cells are markable too (the first mark saves the cell as a plan
 * item); the parent sees "Nhường, dời sang mai" on a Xưởng row when the row before ran late, and a
 * red card for English homework still open from 21:00 when tomorrow has an English class.
 */

const KIND_STYLE: Record<PlanKind, string> = {
  me: "bg-[#F3E3EE] text-[#7A2D62]",
  xuong: "bg-[#E2EEE9] text-[#1F4A3E]",
  de: "bg-[#F6E7D6] text-[#7A3F10]",
  gia_su: "bg-[#E3E8F4] text-[#25467A]",
  online: "bg-[#E7E3F4] text-[#4A3A85]",
  thi: "bg-[#FBE1DC] text-[#8E2A1A]",
  nghi: "bg-[#ECECE8] text-[#4A4D4B]",
  ale: "bg-[#E2EEE9] text-[#1F4A3E]",
};
const STATUS_STYLE: Record<PlanStatus, string> = {
  chua: "border-ink/30 bg-white text-ink",
  dang: "border-[#C98A12] bg-[#FFF3D6] text-[#6B4705]",
  xong: "border-accent bg-accent text-white",
  doi: "border-ink/20 bg-[#ECECE8] text-ink/80",
};

export type Viewer = "parent" | "child";

function canMark(viewer: Viewer, owner: string | null) {
  return viewer === "parent" || owner === "con";
}

/** What a tap marks: a saved plan item, or a week-template cell not saved yet. */
export type MarkTarget = { key: string; itemId: string | null; cell: { childId: string; date: string; starts: string } | null };
type MarkFn = (target: MarkTarget, status: PlanStatus, before: PlanStatus) => void;

async function sendStatus(target: MarkTarget, status: PlanStatus): Promise<{ error: string | null; itemId?: string }> {
  const body = target.itemId ? { itemId: target.itemId, status } : { cell: target.cell, status };
  try {
    const res = await fetch("/api/plan/status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as { error?: string; itemId?: string } | null;
    if (res.ok) return { error: null, itemId: data?.itemId };
    return { error: data?.error ?? "Không lưu được, thử lại sau." };
  } catch {
    return { error: NETWORK_ERROR };
  }
}

function useMarks() {
  const [marks, setMarks] = useState<Record<string, PlanStatus>>({});
  // Row key → plan item id saved from a template cell, so the next tap updates that item.
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const mark: MarkFn = async (target, status, before) => {
    setError(null);
    setMarks((m) => ({ ...m, [target.key]: status }));
    const res = await sendStatus({ ...target, itemId: target.itemId ?? saved[target.key] ?? null }, status);
    if (res.error) {
      setMarks((m) => ({ ...m, [target.key]: before }));
      setError(res.error);
    } else if (res.itemId) {
      const id = res.itemId;
      setSaved((m) => ({ ...m, [target.key]: id }));
    }
  };
  return { marks, mark, error };
}

function StatusControls({ target, status, owner, viewer, mark }: { target: MarkTarget; status: PlanStatus; owner: string | null; viewer: Viewer; mark: MarkFn }) {
  if (!canMark(viewer, owner)) {
    return <span className="text-xs font-semibold text-[#7A2D62]">Bố mẹ đánh dấu · {PLAN_STATUS_LABEL[status]}</span>;
  }
  const next = viewer === "child" && status !== "xong" ? "xong" : NEXT_STATUS[status];
  const label = viewer === "child" ? (status === "xong" ? "Xong rồi ✓" : "Con xong rồi") : status === "xong" ? "Xong ✓" : PLAN_STATUS_LABEL[status];
  return (
    <div className="flex flex-col items-stretch gap-0.5">
      <button
        type="button"
        onClick={() => mark(target, viewer === "child" && status === "xong" ? "chua" : next, status)}
        aria-label={`${label}. Chạm để đổi`}
        className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${STATUS_STYLE[status]}`}
      >
        {label}
      </button>
      {viewer === "parent" && status !== "xong" && status !== "doi" && (
        <button type="button" onClick={() => mark(target, "doi", status)} className="min-h-9 text-sm font-semibold text-accent underline">
          Dời sang mai
        </button>
      )}
    </div>
  );
}

function TopItem({ t, viewer, status, mark }: { t: TopCard; viewer: Viewer; status: PlanStatus | null; mark: MarkFn }) {
  const hw = t.tag === "Bài cô giao";
  // The red alert is for the parents only (the child's card stays calm).
  const alert = t.alert && viewer === "parent";
  return (
    <li
      className={`flex flex-col gap-1.5 rounded-2xl px-3.5 py-3 ${alert ? "border-2 border-[#C2412D] bg-[#FBE1DC]" : hw ? "border border-dashed border-[#B85A1C]/50 bg-[#FFF8F1]" : "border border-dashed border-ink/25 bg-white"}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${hw ? "bg-[#FBE1DC] text-[#8E2A1A]" : "bg-[#ECECE8] text-[#4A4D4B]"}`}>{t.tag}</span>
        <span className="text-xs font-semibold text-ink/70">{t.meta}</span>
      </div>
      <span className="font-bold">{t.text}</span>
      {alert && <span className="text-sm font-extrabold text-[#8E2A1A]">Đã qua 21:00, bài Anh cho mai chưa xong · mai có lớp Anh</span>}
      <div className="flex flex-wrap items-center gap-2">
        {t.slug && (
          <a href={`/on-tap/${t.slug}`} className="btn min-h-10 bg-accent px-3 text-sm text-white">
            Mở gói
          </a>
        )}
        {t.itemId && status && status !== "doi" && <span className="text-xs font-semibold text-ink/70">{PLAN_STATUS_LABEL[status]}</span>}
        {t.itemId && status === "doi" && canMark(viewer, t.owner) && (
          <button type="button" onClick={() => mark({ key: t.key, itemId: t.itemId, cell: null }, "xong", status)} className="min-h-10 rounded-xl border border-ink/30 bg-white px-3 text-sm font-bold">
            {viewer === "child" ? "Con xong rồi" : "Đánh dấu xong"}
          </button>
        )}
      </div>
    </li>
  );
}

function Row({ r, now, viewer, status, mark, target, lateMin }: { r: DayRow; now: boolean; viewer: Viewer; status: PlanStatus | null; mark: MarkFn; target: MarkTarget | null; lateMin: number | null }) {
  return (
    <li
      className={`grid grid-cols-[76px_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-2xl bg-white px-3.5 py-3 sm:grid-cols-[84px_minmax(0,1fr)_128px] ${now ? "ring-2 ring-accent" : ""} ${status === "xong" && !now ? "opacity-70" : ""}`}
    >
      <div className="flex flex-col">
        <span className="font-extrabold">
          {r.starts}–{r.ends}
        </span>
        {r.shift !== null && <span className="text-xs font-semibold text-ink/70">Ca {r.shift}</span>}
        {now && <span className="text-xs font-extrabold text-accent">ĐANG DIỄN RA</span>}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${KIND_STYLE[r.kind]}`}>{r.kindLabel}</span>
          {r.subject && <span className="text-sm font-bold">{r.subject}</span>}
          {r.source === "extra" && <span className="text-xs text-ink/70">từ Lịch học</span>}
          {r.source === "week" && <span className="text-xs text-ink/70">lịch mẫu</span>}
        </div>
        <span>{r.content}</span>
        {r.goal && (
          <span className="text-sm text-ink/80">
            <b>Đích:</b> {r.goal}
          </span>
        )}
        {r.slug && (
          <a href={`/on-tap/${r.slug}`} className="btn min-h-10 self-start bg-accent px-3 text-sm text-white">
            Mở gói
          </a>
        )}
        {lateMin !== null && target && status && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FFF3D6] px-3 py-2 text-sm font-semibold text-[#6B4705]">
            <span>Ca trước lố {lateMin}′</span>
            <button type="button" onClick={() => mark(target, "doi", status)} className="min-h-10 rounded-xl border border-[#C98A12] bg-white px-3 font-bold">
              Nhường, dời sang mai
            </button>
          </div>
        )}
      </div>
      <div className="col-span-2 sm:col-span-1">
        {target && status && <StatusControls target={target} status={status} owner={r.owner} viewer={viewer} mark={mark} />}
      </div>
    </li>
  );
}

export function PlanColumns({
  columns,
  viewer,
  nowRowKeys,
  date,
  nowMin,
}: {
  columns: { childId: string; name: string; color: string; day: ChildDay }[];
  viewer: Viewer;
  /** Keys of the rows happening now (server clock). */
  nowRowKeys: readonly string[];
  /** The plan's day (YYYY-MM-DD), for marking template cells. */
  date: string;
  /** Minutes since 00:00 Vietnam time, for the parent's yield suggestion. */
  nowMin: number;
}) {
  const { marks, mark, error } = useMarks();
  const rowStatus = (r: DayRow): PlanStatus | null => marks[r.key] ?? r.status ?? (r.templateStarts ? "chua" : null);
  const topStatus = (t: TopCard): PlanStatus | null => marks[t.key] ?? t.status;
  const targetOf = (r: DayRow, childId: string): MarkTarget | null =>
    r.kind === "nghi" ? null : r.itemId ? { key: r.key, itemId: r.itemId, cell: null } : r.templateStarts ? { key: r.key, itemId: null, cell: { childId, date, starts: r.templateStarts } } : null;
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className={`grid gap-4 ${columns.length > 1 ? "xl:grid-cols-2" : ""}`}>
        {columns.map(({ childId, name, color, day }) => {
          const done = day.rows.filter((r) => targetOf(r, childId) && rowStatus(r) === "xong").length;
          const hints = viewer === "parent" ? yieldHints(day.rows, rowStatus, nowMin) : new Map<string, number>();
          return (
            <section key={childId} aria-label={`Lịch của ${name}`} className="flex min-w-0 flex-col gap-2">
              {columns.length > 1 && (
                <h3 className="flex items-center gap-2 px-0.5 text-lg font-extrabold">
                  <span aria-hidden className="inline-block size-3.5 rounded" style={{ background: color }} />
                  {name}
                  {day.tracked > 0 && (
                    <span className="text-sm font-semibold text-ink/70">
                      · xong {done}/{day.tracked}
                    </span>
                  )}
                </h3>
              )}
              {day.top.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {day.top.map((t) => (
                    <TopItem key={t.key} t={t} viewer={viewer} status={topStatus(t)} mark={mark} />
                  ))}
                </ul>
              )}
              {day.rows.length === 0 ? (
                <p className="rounded-2xl bg-white px-3.5 py-3 text-sm text-ink/70">Hôm nay không có việc theo lịch.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {day.rows.map((r) => (
                    <Row
                      key={r.key}
                      r={r}
                      now={nowRowKeys.includes(r.key)}
                      viewer={viewer}
                      status={rowStatus(r)}
                      mark={mark}
                      target={targetOf(r, childId)}
                      lateMin={hints.get(r.key) ?? null}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
