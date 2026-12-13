import Link from "next/link";
import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { parseDay, studyLogDay, toEntry, toReview, type DbLine, type DbReview } from "@/lib/parent/studyLog";
import { addDays, localDate } from "@/lib/time";
import { dayMonth } from "@/lib/today/view";
import { ParentHeader } from "../parent-header";
import { ReviewButtons } from "./review-buttons";

export const dynamic = "force-dynamic";

const TONE = { ok: "bg-accent/10 text-accent", wait: "bg-amber-100 text-amber-900", no: "bg-red-50 text-red-800" } as const;

/**
 * "Nhật ký học" (H2c): what each child studied on a day, how long, and who vouches for it.
 * Parent's own session (RLS: this family only). Rendered on the server.
 */
export default async function StudyLogPage({ searchParams }: { searchParams: Promise<{ ngay?: string }> }) {
  const { db } = await requireParentPage();
  const children = await loadChildren(db);
  const today = localDate(new Date());
  const date = parseDay((await searchParams).ngay, today);
  const { data: lines } = await db
    .from("study_log")
    .select("id, child_id, source, report_key, work_ref, title, subject, active_minutes, result, passed, provenance, local_date, occurred_at")
    .eq("local_date", date)
    .order("occurred_at");
  const ids = (lines ?? []).map((l) => l.id as string);
  const { data: reviews } = ids.length > 0 ? await db.from("study_log_reviews").select("log_id, decision, created_at").in("log_id", ids) : { data: [] };
  const days = studyLogDay(children, ((lines ?? []) as DbLine[]).map(toEntry), ((reviews ?? []) as DbReview[]).map(toReview), date);
  const title = date === today ? "Hôm nay" : date === addDays(today, -1) ? "Hôm qua" : dayMonth(date);

  return (
    <>
      <ParentHeader title="Nhật ký học" current="/parent/study-log" />
      <main className="mx-auto flex max-w-lg lg:max-w-3xl lg:px-8 flex-col gap-6 px-4 py-6">
        <nav aria-label="Chọn ngày" className="flex items-center justify-between gap-2">
          <Link href={`/parent/study-log?ngay=${addDays(date, -1)}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 font-bold">
            ‹ Ngày trước
          </Link>
          <span className="font-extrabold">{title}</span>
          {date < today ? (
            <Link href={`/parent/study-log?ngay=${addDays(date, 1)}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 font-bold">
              Ngày sau ›
            </Link>
          ) : (
            <span className="w-24" aria-hidden />
          )}
        </nav>
        <p className="text-sm text-ink/70">
          Mỗi dòng ghi rõ ai xác nhận. <b>App ghi</b>: máy chủ của app tự ghi. <b>Có kiểm tra</b>: con đạt bài kiểm tra nhanh. <b>Bố mẹ xác nhận</b>: bố mẹ đã xem.{" "}
          <b>Tự khai</b>: con tự ghi hoặc tự bấm giờ, chờ bố mẹ xem.
        </p>
        {days.map((d) => (
          <section key={d.childId} aria-labelledby={`sl-${d.childId}`} className="flex flex-col gap-3 rounded-2xl bg-white p-4" style={{ borderTop: `5px solid ${d.color ?? "#2B5D4F"}` }}>
            <h2 id={`sl-${d.childId}`} className="text-lg font-extrabold">
              {d.name}
            </h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">App ghi hoặc có kiểm tra</dt>
                <dd className="text-xl font-extrabold">{d.summary.appMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Bố mẹ xác nhận</dt>
                <dd className="text-xl font-extrabold">{d.summary.parentMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Tự khai</dt>
                <dd className="text-xl font-extrabold">{d.summary.selfMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Chờ bố mẹ xem</dt>
                <dd className="text-xl font-extrabold">{d.summary.pending}</dd>
              </div>
            </dl>
            {d.rows.length === 0 ? (
              <p className="text-sm text-ink/70">Chưa có hoạt động nào trong ngày này.</p>
            ) : (
              <ul className="flex flex-col">
                {d.rows.map((r) => (
                  <li key={r.id} id={`dong-${r.id}`} className="flex flex-col gap-2 border-t border-ink/10 py-3 first:border-t-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex flex-col">
                        <span className="font-bold">
                          <span className="text-ink/70 tabular-nums">{r.time}</span> · {r.title}
                        </span>
                        <span className="text-sm text-ink/70">
                          {r.source}
                          {r.minutes > 0 ? ` · ${r.minutes}′` : ""}
                          {r.result ? ` · ${r.result}` : ""}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${TONE[r.tone]}`}>{r.label}</span>
                    </div>
                    {r.pending && <ReviewButtons id={r.id} label={r.title} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </>
  );
}
