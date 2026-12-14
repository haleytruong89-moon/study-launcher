import Link from "next/link";
import { loadChildren, requireParentPage, type ChildSummary } from "@/lib/admin/page";
import { loadTimetables } from "@/lib/timetable/load";
import { addDays } from "@/lib/admin/dates";
import { KIND_LABEL, attachmentViews } from "@/lib/files";
import { daysBetween } from "@/lib/parent/overview";
import { localDate, startOfLocalDay, weekStart } from "@/lib/time";
import { ParentHeader } from "../parent-header";
import { Tag } from "../task-rows";
import { ArchiveButton } from "./archive-button";
import { DoneButton } from "./done-button";
import { HomeworkEdit } from "./homework-edit";
import { ExtendButton } from "./extend-button";
import { GiveSheet } from "./give-sheet";
import { withDateRange } from "@/lib/dayState/templateDates";
import { homeworkAttention, rangeProgress, splitTemplates, weekLoad, xuongEndingSoon, type BoardTemplate } from "@/lib/parent/assignBoard";
import { rangeLabel } from "@/lib/parent/assignRange";
import { studyAppUrl } from "@/lib/studyApps";
import { formatWeekdays, shortDate } from "@/lib/subjects";
import type { SlotOption } from "../templates/values";

export const dynamic = "force-dynamic";

interface HomeworkRow {
  id: string;
  child_id: string;
  subject: string;
  due_date: string;
  note: string | null;
  photo_paths: string[];
  done_at: string | null;
}

/**
 * "Giao bài" by child (audit 14/12/2026, prototype approved): one column per child (side by side on a
 * laptop, one at a time on a phone), each with Cần chú ý → Đang giao (bài trên lớp · ôn app Xưởng ·
 * việc lặp lại) → Đã xong tuần này, and ONE "+ Giao cho <con>" button with three choices.
 */
export default async function HomeworkPage({ searchParams }: { searchParams: Promise<{ con?: string }> }) {
  const { me, db } = await requireParentPage();
  const children = await loadChildren(db);
  // 18/11/2026: the timetables, for the due date Giao bài suggests.
  const timetables = await loadTimetables(
    db,
    children.map((c) => c.id),
  );
  const today = localDate(new Date());
  const tomorrow = addDays(today, 1);
  const { con } = await searchParams;
  const shownOnPhone = children.find((c) => c.id === con) ?? children[0] ?? null;
  const weekFrom = startOfLocalDay(weekStart(today)).toISOString();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  const [{ data }, { data: tplRows }, { data: appRows }, { data: slotRows }, { data: settings }] = await Promise.all([
    db
      .from("homework_items")
      .select("id, child_id, subject, due_date, note, photo_paths, done_at")
      .is("archived_at", null)
      .or(`done_at.is.null,due_date.gte.${today},done_at.gte.${weekFrom}`)
      .order("due_date")
      .order("created_at"),
    // "*": works before and after SQL 0037 (active_from / active_until).
    db.from("task_templates").select("*").eq("active", true).order("sort").order("created_at"),
    db.from("study_apps").select("id, child_id, slug, title").eq("active", true).order("title"),
    db.from("app_slots").select("id, child_id, label, active").eq("active", true).order("subject"),
    db.from("family_settings").select("extra_min_minutes, skill_min_minutes").eq("family_id", me.profile.family_id).maybeSingle(),
  ]);
  const items = (data ?? []) as HomeworkRow[];
  const templates = ((tplRows ?? []) as Omit<BoardTemplate, "activeFrom" | "activeUntil">[]).map(withDateRange);
  const apps = (appRows ?? []) as { id: string; child_id: string | null; slug: string; title: string }[];
  const slots: SlotOption[] = (slotRows ?? []).map((s) => ({ id: s.id, childId: s.child_id, label: s.label }));
  const defaults = { extra: settings?.extra_min_minutes ?? 20, skill: settings?.skill_min_minutes ?? 20 };
  const kids = children.map((c) => ({ id: c.id, name: c.display_name, color: c.color }));
  const kidOf = (id: string) => children.find((c) => c.id === id);
  const itemProps = { today, tomorrow, familyId: me.profile.family_id, showChild: false, kidOf };

  return (
    <>
      <ParentHeader title="Giao bài" current="/parent/homework" wide />
      <main className="mx-auto flex max-w-lg flex-col gap-5 px-4 py-4 pb-24 lg:max-w-6xl lg:px-8">
        {children.length === 0 ? (
          <p className="text-sm text-ink/70">Hãy tạo tài khoản con ở Thêm › Các con trước.</p>
        ) : (
          <>
            {children.length > 1 && (
              <nav aria-label="Chọn con" className="grid gap-1 rounded-xl bg-ink/8 p-1 lg:hidden" style={{ gridTemplateColumns: `repeat(${children.length}, minmax(0, 1fr))` }}>
                {children.map((c) => {
                  const on = c.id === shownOnPhone?.id;
                  return (
                    <Link
                      key={c.id}
                      href={`/parent/homework?con=${c.id}`}
                      aria-current={on ? "page" : undefined}
                      className={`flex min-h-11 items-center justify-center rounded-lg px-1 text-center font-extrabold ${on ? "text-white shadow-sm" : ""}`}
                      style={on ? { background: c.color ?? "#2B5D4F" } : { color: c.color ?? undefined }}
                    >
                      {c.display_name}
                    </Link>
                  );
                })}
              </nav>
            )}
            <div className="grid items-start gap-5 lg:grid-cols-2">
              {children.map((c) => {
                const kid = { id: c.id, name: c.display_name, color: c.color };
                const mine = items.filter((i) => i.child_id === c.id);
                const att = mine.filter((i) => homeworkAttention(i, today));
                const waiting = mine.filter((i) => !i.done_at && !homeworkAttention(i, today));
                const done = mine.filter((i) => !!i.done_at).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
                const myTemplates = templates.filter((t) => t.child_id === c.id);
                const { xuong, weekly } = splitTemplates(myTemplates, today);
                const ending = xuong.filter((t) => xuongEndingSoon(t, today));
                const running = xuong.filter((t) => !xuongEndingSoon(t, today));
                const load = weekLoad(myTemplates, today, defaults);
                const attCount = att.length + ending.length;
                const pending = mine.filter((i) => !i.done_at).length;
                const myApps = apps.filter((a) => a.child_id === null || a.child_id === c.id).map((a) => ({ id: a.id, title: a.title, url: studyAppUrl(appUrl, a.slug) }));
                const color = c.color ?? "#2B5D4F";
                return (
                  <section
                    key={c.id}
                    aria-label={`Việc của ${c.display_name}`}
                    className={`${c.id === shownOnPhone?.id ? "flex" : "hidden lg:flex"} min-w-0 flex-col overflow-hidden rounded-2xl bg-white`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-white" style={{ background: color }}>
                      <div className="flex flex-col">
                        <h2 className="text-xl font-extrabold">{c.display_name}</h2>
                        <span className="text-sm opacity-90">
                          {pending + xuong.length + weekly.length} việc đang giao · {attCount > 0 ? `${attCount} cần chú ý` : "không có gì gấp"}
                        </span>
                      </div>
                      <GiveSheet
                        kid={kid}
                        kids={kids}
                        familyId={me.profile.family_id}
                        today={today}
                        tomorrow={tomorrow}
                        timetables={timetables}
                        apps={myApps}
                        slots={slots.filter((s) => s.childId === null || s.childId === c.id)}
                        defaults={defaults}
                      />
                    </div>
                    <div className="flex flex-col gap-5 p-4">
                      {attCount > 0 ? (
                        <section aria-label={`Cần chú ý (${attCount})`} className="flex flex-col gap-2">
                          <h3 className="text-base font-extrabold text-[#8A2B1F]">Cần chú ý ({attCount})</h3>
                          <ul className="flex flex-col gap-2">
                            {att.map((i) => (
                              <Item key={i.id} item={i} {...itemProps} />
                            ))}
                            {ending.map((t) => (
                              <li key={t.id} aria-label={t.title} className="flex items-center gap-3 rounded-2xl border-[1.5px] border-[#E7C58A] bg-[#FBF3E4] p-3">
                                <div className="flex min-w-0 grow flex-col">
                                  <Tag label={xuongEndingSoon(t, today) ?? ""} tone="wait" />
                                  <span className="mt-1 font-extrabold">{t.title}</span>
                                  <span className="text-[13px] text-ink/70">Ôn app Xưởng · {rangeLabel(t.activeFrom, t.activeUntil, today)}</span>
                                </div>
                                <ExtendButton t={t} />
                              </li>
                            ))}
                          </ul>
                        </section>
                      ) : (
                        <p className="rounded-xl bg-[#EEF4F1] px-3 py-2.5 text-sm font-semibold text-[#1E443A]">Không có việc gấp. Mọi bài đều còn hạn.</p>
                      )}

                      <div className="flex flex-col gap-4">
                        <h3 className="text-base font-extrabold">Đang giao</h3>
                        <section aria-label={`Bài trên lớp (${waiting.length})`} className="flex flex-col gap-2">
                          <h4 className="text-sm font-bold text-ink/70">Bài trên lớp ({waiting.length})</h4>
                          {waiting.length === 0 ? (
                            <p className="text-sm text-ink/60">{pending === 0 ? "Không có bài nào đang chờ." : "Các bài còn lại nằm ở Cần chú ý."}</p>
                          ) : (
                            <ul className="flex flex-col gap-2">
                              {waiting.map((i) => (
                                <Item key={i.id} item={i} {...itemProps} />
                              ))}
                            </ul>
                          )}
                        </section>
                        <section aria-label={`Ôn bằng app Xưởng (${running.length})`} className="flex flex-col gap-2">
                          <h4 className="text-sm font-bold text-ink/70">Ôn bằng app Xưởng ({running.length})</h4>
                          {running.length === 0 ? (
                            <p className="text-sm text-ink/60">Chưa giao app ôn nào.</p>
                          ) : (
                            <ul className="flex flex-col gap-2">
                              {running.map((t) => {
                                const p = rangeProgress(t, today);
                                return (
                                  <li key={t.id} aria-label={t.title} className="flex flex-col gap-1.5 rounded-xl border border-ink/10 p-3">
                                    <div className="flex items-baseline justify-between gap-2">
                                      <Link href={`/parent/templates?con=${c.id}#tpl-${t.id}`} className="font-extrabold text-ink no-underline">
                                        {t.title}
                                      </Link>
                                      {p && (
                                        <span className="shrink-0 text-[13px] font-extrabold" style={{ color }}>
                                          {p.left}
                                        </span>
                                      )}
                                    </div>
                                    {p && (
                                      <div aria-hidden className="h-1.5 rounded-full bg-ink/10">
                                        <div className="h-1.5 rounded-full" style={{ width: `${p.pct}%`, background: color }} />
                                      </div>
                                    )}
                                    <span className="text-[13px] text-ink/70">
                                      {rangeLabel(t.activeFrom, t.activeUntil, today) ?? "mỗi tuần, không hạn"} · tối thiểu {t.min_minutes ?? defaults.extra}′/ngày
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </section>
                        <section aria-label={`Việc lặp lại mỗi tuần (${weekly.length})`} className="flex flex-col gap-2">
                          <h4 className="text-sm font-bold text-ink/70">Việc lặp lại mỗi tuần ({weekly.length})</h4>
                          <ol aria-label="Số phút mỗi ngày tuần này" className="grid grid-cols-7 gap-1">
                            {load.map((d) => (
                              <li
                                key={d.date}
                                aria-label={`${d.label}: ${d.minutes} phút`}
                                className={`flex flex-col items-center rounded-lg py-1.5 ${d.today ? "ring-2 ring-ink" : ""}`}
                                style={d.minutes >= 60 ? { background: color, color: "#fff" } : d.minutes > 0 ? { background: `${color}22` } : { background: "#F1F2EE" }}
                              >
                                <span className="text-xs font-bold">{d.label}</span>
                                <span className="text-[13px] font-extrabold">{d.minutes > 0 ? `${d.minutes}′` : "–"}</span>
                              </li>
                            ))}
                          </ol>
                          {weekly.length > 0 && (
                            <ul className="flex flex-col">
                              {weekly.map((t) => (
                                <li key={t.id} className="flex items-baseline justify-between gap-3 border-t border-ink/10 py-2 text-sm first:border-t-0">
                                  <Link href={`/parent/templates?con=${c.id}#tpl-${t.id}`} className="font-semibold text-ink no-underline">
                                    {t.title}
                                  </Link>
                                  <span className="shrink-0 text-ink/70">
                                    {formatWeekdays(t.weekdays)} · {t.min_minutes ?? (t.part === "extra" ? defaults.extra : defaults.skill)}′
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <Link href={`/parent/templates?con=${c.id}`} className="self-start text-sm font-semibold text-accent">
                            Sửa lịch việc mỗi tuần ›
                          </Link>
                        </section>
                      </div>

                      {done.length > 0 && (
                        <details className="border-t border-ink/10 pt-2">
                          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-extrabold">
                            Đã xong tuần này ({done.length})<span className="text-sm font-semibold text-ink/70">Xem ›</span>
                          </summary>
                          <ul className="flex flex-col gap-2 pb-1">
                            {done.map((i) => (
                              <Item key={i.id} item={i} {...itemProps} />
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </main>
    </>
  );
}

interface ItemProps {
  today: string;
  tomorrow: string;
  familyId: string;
  showChild: boolean;
  kidOf: (id: string) => ChildSummary | undefined;
}

function Item({ item: i, today, tomorrow, familyId, showChild, kidOf }: ItemProps & { item: HomeworkRow }) {
  const kid = kidOf(i.child_id);
  const files = attachmentViews(i.photo_paths);
  const images = files.filter((f) => f.kind === "image");
  const docs = files.filter((f) => f.kind !== "image");
  const early = !!i.done_at && localDate(new Date(i.done_at)) <= addDays(i.due_date, -2);
  const label = `${i.subject} nộp ${shortDate(i.due_date)}`;
  const tag = i.done_at
    ? { label: early ? "Xong sớm ★" : "Đã xong", tone: "ok" as const }
    : i.due_date < today
      ? { label: `Trễ ${daysBetween(i.due_date, today)} ngày`, tone: "late" as const }
      : { label: i.due_date === today ? "Nộp hôm nay" : i.due_date === tomorrow ? "Nộp mai" : `Nộp ${shortDate(i.due_date)}`, tone: i.due_date <= tomorrow ? ("wait" as const) : ("todo" as const) };
  return (
    <li aria-label={label} className={`flex flex-col gap-2 rounded-2xl bg-white p-3 ${!i.done_at && i.due_date < today ? "border-[1.5px] border-[#E7B4AA]" : ""}`}>
      <div className="flex items-start gap-2.5">
        {kid && <span aria-hidden className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: kid.color ?? "#999" }} />}
        <div className="flex min-w-0 grow flex-col">
          <span className="font-extrabold">{i.subject}</span>
          <span className="text-[13px] text-ink/70">
            {showChild && kid ? `${kid.display_name} · ` : ""}hạn {i.due_date === today ? "hôm nay" : shortDate(i.due_date)}
            {files.length > 0 ? ` · ${files.length} tệp` : ""}
          </span>
        </div>
        <Tag {...tag} />
      </div>
      {i.note && <p className="text-sm">{i.note}</p>}
      {files.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {images.map((f, n) => (
            <a key={f.path} href={f.url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- private file streamed by our own route */}
              <img src={f.url} alt={`Ảnh ${n + 1} bài ${i.subject}`} className="h-16 w-12 rounded-lg object-cover" />
            </a>
          ))}
          {docs.map((f, n) => (
            <a key={f.path} href={f.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-accent/50 px-3 text-sm font-bold text-accent">
              {KIND_LABEL[f.kind]} {n + 1} ↗
            </a>
          ))}
        </div>
      )}
      {kid && (
        <div className="-mb-1 flex flex-wrap justify-end gap-1 border-t border-ink/10 pt-1">
          {!i.done_at && <DoneButton id={i.id} label={label} />}
          <HomeworkEdit
            item={{ id: i.id, childId: i.child_id, subject: i.subject, dueDate: i.due_date, note: i.note, paths: i.photo_paths }}
            kid={{ id: kid.id, name: kid.display_name, color: kid.color }}
            familyId={familyId}
            today={today}
            tomorrow={tomorrow}
            label={label}
          />
          <ArchiveButton id={i.id} label={label} />
        </div>
      )}
    </li>
  );
}
