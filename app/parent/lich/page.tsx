import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { latestFile } from "@/lib/lich/server";
import { ParentHeader } from "../parent-header";
import { PlanBlock } from "../../_lich/plan-block";
import { PlanUpload } from "./upload";

export const dynamic = "force-dynamic";

const vnDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Lịch "Hôm nay của cả nhà": upload the plan file of Xưởng (L4), see what is in use now. */
export default async function PlanPage() {
  const { me, db } = await requireParentPage();
  const [children, file] = await Promise.all([loadChildren(db), latestFile(me.profile.family_id).catch(() => null)]);
  return (
    <>
      <ParentHeader title="Lịch hôm nay" current="/parent/lich" />
      <main className="mx-auto flex max-w-lg flex-col gap-5 px-4 py-6 lg:max-w-4xl">
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <h2 className="text-lg font-extrabold">Tải lịch Xưởng</h2>
          <p className="text-sm text-ink/75">
            Chọn tệp kế hoạch (.json) Xưởng gửi, xem trước rồi ghi. Tải lại tệp đã sửa thì các việc đã đánh dấu vẫn giữ nguyên. Lịch chỉ để xem, không
            đổi khóa/mở máy hay giờ tự do.
          </p>
          {file && (
            <p className="text-sm font-semibold">
              Đang dùng: lịch {vnDate(file.tu_ngay)} đến {vnDate(file.den_ngay)}, tải lúc{" "}
              {new Date(file.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}.
            </p>
          )}
          <PlanUpload kids={children.map((c) => ({ id: c.id, name: c.display_name }))} lastKeys={file?.child_keys ?? {}} />
        </section>
        <PlanBlock familyId={me.profile.family_id} childId={null} />
      </main>
    </>
  );
}
