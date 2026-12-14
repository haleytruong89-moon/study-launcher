import Link from "next/link";
import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { withDateRange } from "@/lib/dayState/templateDates";
import { rangeLabel } from "@/lib/parent/assignRange";
import { studyAppUrl } from "@/lib/studyApps";
import { localDate } from "@/lib/time";
import { ParentHeader } from "../parent-header";
import { AssignForm } from "./assign-form";
import { MoreMenu } from "./more-menu";
import { StudyAppActions } from "./study-app-actions";
import { StudyAppUpload } from "./upload-form";

export const dynamic = "force-dynamic";

/**
 * Thư viện app (SQL 0029; was "App ôn tập"): the .html review apps made in Xưởng ôn tập, grouped by
 * child then "Cả nhà". Each app on shows "Giao cho con" (SQL 0037 date range) and a "⋯" menu with the
 * rare actions; apps turned off wait in a closed "Đã tắt (n)". Upload / replace form at the bottom.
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
  const apps = (data ?? []) as {
    id: string;
    child_id: string | null;
    slug: string;
    title: string;
    active: boolean;
    updated_at: string;
  }[];
  const today = localDate(new Date());
  // "*": works before and after SQL 0037 (active_from / active_until).
  const { data: tplRows } = await db
    .from("task_templates")
    .select("*")
    .eq("active", true)
    .not("deep_link", "is", null);
  type Linked = {
    id: string;
    child_id: string;
    title: string;
    deep_link: string;
    activeFrom: string | null;
    activeUntil: string | null;
  };
  const linked = (
    (tplRows ?? []) as (Omit<Linked, "activeFrom" | "activeUntil"> & {
      active_from?: string | null;
      active_until?: string | null;
    })[]
  ).map(withDateRange);
  const nameOf = (id: string | null) =>
    id ? (kids.find((k) => k.id === id)?.name ?? "?") : "Cả nhà";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  type App = (typeof apps)[number];
  // One group per child, then the whole-family apps; a group with no app is left out.
  const groups = [
    ...kids.map((k) => ({
      key: k.id,
      name: k.name,
      childId: k.id as string | null,
    })),
    { key: "all", name: "Cả nhà", childId: null },
  ]
    .map((g) => ({ ...g, apps: apps.filter((a) => a.child_id === g.childId) }))
    .filter((g) => g.apps.length > 0);

  function assignedOf(a: App) {
    const url = studyAppUrl(appUrl, a.slug);
    return linked.filter(
      (t) => t.deep_link === url || t.deep_link.endsWith(`/on-tap/${a.slug}`),
    );
  }

  function actions(a: App) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-ink/70">Địa chỉ: /on-tap/{a.slug}</p>
        <StudyAppActions
          id={a.id}
          slug={a.slug}
          active={a.active}
          url={studyAppUrl(appUrl, a.slug)}
          childId={a.child_id}
          kids={kids}
        />
      </div>
    );
  }

  function row(a: App) {
    const mine = assignedOf(a);
    return (
      <li key={a.id} className="flex flex-col gap-3 rounded-2xl bg-white p-4">
        <div className="flex flex-col">
          <span className="font-bold">{a.title}</span>
          <span className="text-sm text-ink/70">
            {mine.length === 0 ? "Chưa giao" : `Đang giao ${mine.length} lần`}
          </span>
        </div>
        {mine.length > 0 && (
          <ul
            aria-label={`Đã giao ${a.title}`}
            className="flex flex-col gap-1 text-sm"
          >
            {mine.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/parent/templates?con=${t.child_id}#tpl-${t.id}`}
                  className="font-semibold text-accent underline"
                >
                  {nameOf(t.child_id)}
                </Link>{" "}
                ·{" "}
                {rangeLabel(t.activeFrom, t.activeUntil, today) ??
                  "mỗi tuần, không hạn"}
              </li>
            ))}
          </ul>
        )}
        <AssignForm
          appTitle={a.title}
          url={studyAppUrl(appUrl, a.slug)}
          kids={kids}
          childId={a.child_id}
          today={today}
        />
        <MoreMenu label={`Thao tác khác: ${a.title}`}>{actions(a)}</MoreMenu>
      </li>
    );
  }

  return (
    <>
      <ParentHeader title="Thư viện app" current="/parent/on-tap" />
      <main className="mx-auto flex max-w-lg lg:max-w-6xl lg:px-8 flex-col gap-8 px-4 py-6">
        <p className="max-w-3xl text-sm text-ink/70">
          App ôn tập làm ở Xưởng (tệp .html). Con mở app ngay trên Launcher, ở
          cả iPad lẫn laptop đang khóa. Bấm <b>Giao cho con</b> để giao app
          trong một khoảng ngày; bài hiện ở{" "}
          <Link
            href="/parent/homework"
            className="font-semibold text-accent underline"
          >
            Giao bài
          </Link>{" "}
          và tự tắt sau ngày kết thúc.
        </p>

        {groups.length === 0 ? (
          <p className="text-sm text-ink/70">
            Chưa có app nào. Thêm app ở bên dưới.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {groups.map((g) => {
              const on = g.apps.filter((a) => a.active);
              const off = g.apps.filter((a) => !a.active);
              return (
                <section
                  key={g.key}
                  aria-label={`App của ${g.name}`}
                  className="flex flex-col gap-3"
                >
                  <h2 className="text-lg font-semibold">
                    {g.name}{" "}
                    <span className="font-normal text-ink/60">
                      · {on.length} app đang bật
                    </span>
                  </h2>
                  {on.length === 0 ? (
                    <p className="text-sm text-ink/70">
                      Không có app nào đang bật.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">{on.map(row)}</ul>
                  )}
                  {off.length > 0 && (
                    <details className="rounded-2xl border border-ink/10 p-3">
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
                        Đã tắt ({off.length})
                      </summary>
                      <ul className="mt-2 flex flex-col gap-3">
                        {off.map((a) => (
                          <li
                            key={a.id}
                            className="flex flex-col gap-2 rounded-2xl bg-white p-4 opacity-80"
                          >
                            <span className="font-bold">{a.title}</span>
                            {actions(a)}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
              );
            })}
          </div>
        )}
        <Link
          href="/on-tap"
          className="text-sm font-semibold text-accent underline"
        >
          Xem trang Ôn tập như con thấy
        </Link>

        <section
          aria-labelledby="app-new"
          className="flex max-w-xl flex-col gap-3"
        >
          <h2 id="app-new" className="text-lg font-semibold">
            Thêm app · thay tệp
          </h2>
          <p className="text-sm text-ink/70">
            Tải lên tệp cùng <b>địa chỉ</b> với một app đã có thì app đó được
            thay bằng tệp mới (link giữ nguyên). Tiến độ con đã làm vẫn còn, trừ
            khi app mới đổi cách lưu.
          </p>
          <StudyAppUpload
            kids={kids}
            existing={apps.map((a) => ({
              slug: a.slug,
              title: a.title,
              childId: a.child_id,
            }))}
          />
        </section>
      </main>
    </>
  );
}
