import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { ParentHeader } from "../parent-header";
import { PlanImport } from "./plan-import";

export const dynamic = "force-dynamic";

const when = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hour12: false }).format(new Date(iso));
const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

type ImportRow = { id: string; from_date: string; to_date: string; item_count: number; pattern_count: number; created_at: string };

/**
 * Lịch › Nhập lịch Xưởng (14/12/2026): the parents upload the evening plan Xưởng ôn tập exports
 * (JSON, letter of 14/12 §3), check the preview, then save. Display only: the plan never changes
 * lock/unlock or free time.
 */
export default async function PlanPage() {
  const { db } = await requireParentPage();
  const [children, importsRes, keysRes] = await Promise.all([
    loadChildren(db),
    db.from("plan_imports").select("id, from_date, to_date, item_count, pattern_count, created_at").order("created_at", { ascending: false }).limit(10),
    db.from("plan_child_keys").select("key, child_id").order("key"),
  ]);
  const kids = children.map((c) => ({ id: c.id, name: c.display_name }));
  const names = new Map(kids.map((k) => [k.id, k.name]));
  const imports = (importsRes.data ?? []) as ImportRow[];
  const keys = (keysRes.data ?? []) as { key: string; child_id: string }[];

  return (
    <>
      <ParentHeader title="Nhập lịch Xưởng" current="/parent/plan" />
      <main className="mx-auto flex max-w-lg flex-col gap-5 px-4 py-6 lg:max-w-3xl lg:px-8">
        <p className="text-sm text-ink/75">
          Tải tệp kế hoạch Xưởng gửi (.json). Bố mẹ xem trước rồi mới ghi. Mục trùng mã được cập nhật, mục đã đánh <b>xong</b> giữ nguyên. Lịch chỉ để xem và đánh dấu, không đổi khóa/mở hay giờ tự do.
        </p>

        <PlanImport kids={kids} />

        <section aria-labelledby="imports-h" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <h2 id="imports-h" className="text-lg font-extrabold">
            Đã nhập
          </h2>
          {imports.length === 0 ? (
            <p className="text-sm text-ink/70">Chưa nhập tệp nào.</p>
          ) : (
            <ul className="flex flex-col">
              {imports.map((i) => (
                <li key={i.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-t border-ink/10 py-2.5 text-sm first:border-t-0">
                  <span className="font-bold">
                    {dm(i.from_date)} – {dm(i.to_date)}
                  </span>
                  <span className="text-ink/70">
                    {i.item_count} mục · {i.pattern_count} ca lặp/mẫu · nhập {when(i.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {keys.length > 0 && (
          <section aria-labelledby="keys-h" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <h2 id="keys-h" className="text-lg font-extrabold">
              Mã con trong tệp
            </h2>
            <ul className="flex flex-col gap-1 text-sm">
              {keys.map((k) => (
                <li key={k.key}>
                  <code className="rounded bg-bg px-1.5 py-0.5">{k.key}</code> là <b>{names.get(k.child_id) ?? "?"}</b>
                </li>
              ))}
            </ul>
            <p className="text-xs text-ink/60">Muốn đổi: nhập lại tệp và chọn con khác ở màn xem trước.</p>
          </section>
        )}
      </main>
    </>
  );
}
