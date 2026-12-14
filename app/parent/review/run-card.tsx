import { addDays } from "@/lib/admin/dates";
import { extraLine, type ExtraSummary } from "@/lib/parent/extraRuns";
import { templateName } from "@/lib/parent/overview";
import { localDate } from "@/lib/time";
import { vnTime } from "@/lib/today/view";
import { VerdictButtons } from "./verdict-buttons";

/** A finished task run as "Ngày của con" and the "Duyệt" page read it. */
export interface RunRow {
  id: string;
  child_id: string;
  local_date: string;
  source: "homework" | "template";
  template_id: string | null;
  started_at: string | null;
  done_at: string;
  proof_paths: string[];
  parent_verdict: "ok" | "not_ok" | null;
  task_templates: { title: string; subject: string | null; part: "extra" | "skill" } | null;
  homework_items: { subject: string; note: string | null; due_date: string } | null;
}

export type PhotoNote = { expired: true; days: number } | { expired: false };

/**
 * One finished task with its photos and Đạt / Chưa đạt. `who` names the child (the "Duyệt" page
 * shows both children; "Ngày của con" is one child already).
 */
export function RunCard({
  run: r,
  signed,
  photoNote,
  extra,
  big = false,
  who,
}: {
  run: RunRow;
  signed: Map<string, string>;
  photoNote: PhotoNote;
  extra?: ExtraSummary;
  big?: boolean;
  who?: { name: string; color: string; day: string | null };
}) {
  const title = r.source === "homework" ? `${r.homework_items?.subject ?? "Bài"} · bài trên lớp` : (r.task_templates ? templateName(r.task_templates.title, r.task_templates.subject) : "Việc");
  const early = r.source === "homework" && !!r.homework_items && localDate(new Date(r.done_at)) <= addDays(r.homework_items.due_date, -2);
  const kind = r.source === "homework" ? (early ? " · ★ sớm" : "") : r.task_templates?.part === "skill" ? " · kỹ năng" : " · bài bổ sung";
  const photos = r.proof_paths.map((p) => signed.get(p)).filter((u): u is string => !!u);
  const missing = r.proof_paths.length > 0 && photos.length === 0;
  return (
    <li aria-label={title} className="flex flex-col gap-2.5 rounded-2xl bg-white p-3">
      <div className="flex gap-3">
        {photos.length > 0 && (
          <div className="flex shrink-0 gap-1.5">
            {photos.slice(0, big ? 2 : 1).map((u, n) => (
              <a key={u} href={u} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img src={u} alt={`Ảnh ${n === 0 ? "bài" : n + 1} ${title}`} className={big ? "h-28 w-22 rounded-lg object-cover" : "h-14 w-11 rounded-md object-cover"} />
              </a>
            ))}
          </div>
        )}
        <div className="flex min-w-0 grow flex-col gap-1">
          {who && (
            <span className="flex items-center gap-2 text-sm font-bold">
              <span aria-hidden className="size-3 rounded-full" style={{ background: who.color }} />
              {who.name}
              {who.day ? ` · ${who.day}` : ""}
            </span>
          )}
          <span className={big ? "text-base font-extrabold" : "font-bold"}>{title}</span>
          {r.homework_items?.note && big && <span className="text-sm text-ink/80">{r.homework_items.note}</span>}
          <span className="text-[13px] text-ink/70">
            {minutesOf(r)} phút{kind} · xong {vnTime(r.done_at)}
            {photos.length > 1 ? ` · ${photos.length} ảnh` : ""}
          </span>
          {extra && <span className="text-[13px] font-semibold text-accent">{extraLine(extra)}</span>}
          {missing && (
            <span className="self-start rounded-md bg-ink/6 px-2 py-0.5 text-[13px] font-semibold text-ink/65">
              {photoNote.expired ? `Ảnh đã xóa sau ${photoNote.days} ngày` : "Không mở được ảnh"}
            </span>
          )}
          {!big && <VerdictButtons runId={r.id} initial={r.parent_verdict} label={title} />}
        </div>
      </div>
      {big && <VerdictButtons runId={r.id} initial={r.parent_verdict} label={title} big />}
    </li>
  );
}

export function minutesOf(r: RunRow): number {
  if (!r.started_at) return 0;
  return Math.max(0, Math.round((new Date(r.done_at).getTime() - new Date(r.started_at).getTime()) / 60_000));
}
