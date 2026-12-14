import Link from "next/link";
import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { withDateRange } from "@/lib/dayState/templateDates";
import { rangeLabel } from "@/lib/parent/assignRange";
import { studyAppUrl } from "@/lib/studyApps";
import { localDate } from "@/lib/time";
import { ParentHeader } from "../parent-header";
import { AssignForm } from "./assign-form";
import { StudyAppActions } from "./study-app-actions";
import { StudyAppUpload } from "./upload-form";

export const dynamic = "force-dynamic";

/**
 * App ôn tập (SQL 0029): the parent uploads the .html review apps made in Xưởng ôn tập, turns apps
 * on / off and (Đợt 3, SQL 0037) "Giao cho con" each app for a date range: a bài bổ sung linked to
 * the app's address. The tasks already linked to an app are listed under it.
 */
export default async function StudyAppsPage() {
  const { db } = await requireParentPage();
  const children = await loadChildren(db);
  const kids = children.map((c) => ({ id: c.id, name: c.display_name }));
  const { data } = await db
    .from("study_apps")
    .select("id, child_id, slug, title, active, updated_at")
    .order("active", { ascending: false })
    .order("title");
  const apps = (data ?? []) as { id: string; child_id: string | null; slug: string; title: string; active: boolean; updated_at: string }[];
  const today = localDate(new Date());
  // "*": works before and after SQL 0037 (active_from / active_until).
  const { data: tplRows } = await db.from("task_templates").select("*").eq("active", true).not("deep_link", "is", null);
  type Linked = { id: string; child_id: string; title: string; deep_link: string; activeFrom: string | null; activeUntil: string | null };
  const linked = ((tplRows ?? []) as (Omit<Linked, "activeFrom" | "activeUntil"> & { active_from?: string | null; active_until?: string | null })[]).map(withDateRange);
  const nameOf = (id: string | null) => (id ? (kids.find((k) => k.id === id)?.name ?? "?") : "Cả nhà");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  return (
    <>
      <ParentHeader title="App ôn tập" current="/parent/on-tap" />
      <main className="mx-auto flex max-w-lg lg:max-w-3xl lg:px-8 flex-col gap-8 px-4 py-6">
        <div className="flex flex-col gap-2 text-sm text-ink/70">
          <p>
            Tải lên app ôn tập (tệp .html làm ở Xưởng ôn tập). Con mở app ngay trên Launcher, ở cả iPad lẫn laptop đang khóa, không cần
            đăng nhập gì thêm. App không gọi được trang nào khác.
          </p>
          <p>
            Để giao làm bài: bấm <b>Giao cho con</b> dưới app, chọn con và khoảng ngày. Bài hiện ở{" "}
            <Link href="/parent/templates" className="font-semibold text-accent underline">
              Lịch việc mỗi tuần
            </Link>{" "}
            và tự tắt sau ngày kết thúc.
          </p>
        </div>

        <section aria-labelledby="app-list" className="flex flex-col gap-3">
          <h2 id="app-list" className="text-lg font-semibold">
            Danh sách app
          </h2>
          {apps.length === 0 ? (
            <p className="text-sm text-ink/70">Chưa có app nào.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {apps.map((a) => (
                <li key={a.id} className={`flex flex-col gap-2 rounded-2xl bg-white p-4 ${a.active ? "" : "opacity-70"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex flex-col">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-sm text-ink/70">
                        {nameOf(a.child_id)} · /on-tap/{a.slug}
                        {a.active ? "" : " · đang tắt"}
                      </span>
                    </span>
                  </div>
                  {(() => {
                    const url = studyAppUrl(appUrl, a.slug);
                    const mine = linked.filter((t) => t.deep_link === url || t.deep_link.endsWith(`/on-tap/${a.slug}`));
                    return (
                      <>
                        {mine.length > 0 && (
                          <ul aria-label={`Đã giao ${a.title}`} className="flex flex-col gap-1 text-sm">
                            {mine.map((t) => (
                              <li key={t.id}>
                                <Link href={`/parent/templates?con=${t.child_id}#tpl-${t.id}`} className="font-semibold text-accent underline">
                                  {nameOf(t.child_id)}
                                </Link>{" "}
                                · {rangeLabel(t.activeFrom, t.activeUntil, today) ?? "mỗi tuần, không hạn"}
                              </li>
                            ))}
                          </ul>
                        )}
                        {a.active && <AssignForm appTitle={a.title} url={url} kids={kids} childId={a.child_id} today={today} />}
                      </>
                    );
                  })()}
                  <StudyAppActions
                    id={a.id}
                    slug={a.slug}
                    active={a.active}
                    url={studyAppUrl(appUrl, a.slug)}
                    childId={a.child_id}
                    kids={kids}
                  />
                </li>
              ))}
            </ul>
          )}
          <Link href="/on-tap" className="text-sm font-semibold text-accent underline">
            Xem trang Ôn tập
          </Link>
        </section>

        <section aria-labelledby="app-new" className="flex flex-col gap-3">
          <h2 id="app-new" className="text-lg font-semibold">
            Thêm app · thay tệp
          </h2>
          <p className="text-sm text-ink/70">
            Tải lên tệp cùng <b>địa chỉ</b> với một app đã có thì app đó được thay bằng tệp mới (link giữ nguyên). Tiến độ con đã làm
            nằm trên máy của con nên vẫn còn, trừ khi app mới đổi cách lưu.
          </p>
          <StudyAppUpload kids={kids} existing={apps.map((a) => ({ slug: a.slug, title: a.title, childId: a.child_id }))} />
        </section>
      </main>
    </>
  );
}
