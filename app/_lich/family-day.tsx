import Link from "next/link";
import type { DayView } from "@/lib/lich/day";
import { EntryRow } from "./entry-row";
import { untilText } from "./labels";

const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/**
 * Lịch "Hôm nay của cả nhà" (P1, bố mẹ chọn 14/12/2026: a block in the screens that exist).
 * Parent: both children side by side. Child: own column only (the server loaded only it).
 */
export function PlanDay({ view, viewer }: { view: DayView; viewer: "parent" | "child" }) {
  const hasFile = view.hasFile;
  const anything = view.children.some((c) => c.entries.length > 0);
  if (viewer === "child" && !anything) return null;
  return (
    <section aria-labelledby="lich-h" className="flex flex-col gap-3 rounded-[20px] border border-ink/10 bg-white/70 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="lich-h" className="text-lg font-extrabold">
          {viewer === "parent" ? "Lịch hôm nay của cả nhà" : "Lịch của em hôm nay"}
        </h2>
        {viewer === "parent" && (
          <Link href="/parent/lich" className="min-h-11 py-2 text-sm font-bold text-accent">
            {hasFile ? "Tải lịch mới ›" : "Tải lịch Xưởng ›"}
          </Link>
        )}
      </div>
      {viewer === "parent" && view.template && (
        <p className="rounded-xl bg-[#FFF4D6] px-3 py-2 text-sm font-semibold">
          Đang dùng lịch mẫu{view.template.expiredSince ? `, lịch chi tiết hết hạn từ ${shortDate(view.template.expiredSince)}` : ""}.
        </p>
      )}
      {viewer === "parent" && view.expiresInDays !== null && (
        <p className="rounded-xl bg-[#FFF4D6] px-3 py-2 text-sm font-semibold">
          {view.expiresInDays === 0 ? "Lịch Xưởng hết hôm nay" : `Lịch Xưởng còn ${view.expiresInDays} ngày`}, nhờ Xưởng soạn lịch tuần sau.
        </p>
      )}
      {viewer === "parent" &&
        view.englishLate.map((e) => (
          <p key={e.childId} className="rounded-xl bg-[#FBE7D6] px-3 py-2 text-sm font-bold text-[#8A3E10]">
            21h rồi: {e.name} chưa xong bài {e.subject} cô giao, mai có buổi học.
          </p>
        ))}
      {viewer === "parent" && !hasFile && !anything && (
        <p className="text-sm text-ink/70">Chưa có lịch. Tải tệp kế hoạch Xưởng gửi để thấy ca của hai con ở đây.</p>
      )}
      <div className={`grid gap-4 ${viewer === "parent" && view.children.length > 1 ? "md:grid-cols-2" : ""}`}>
        {view.children.map((c) => (
          <div key={c.childId} className="flex min-w-0 flex-col gap-2">
            {viewer === "parent" && <h3 className="font-extrabold">{c.name}</h3>}
            {c.next && (
              <p className="text-sm text-ink/70">
                Ca sau lúc <b>{c.next.start}</b> (còn {untilText(c.next.inMinutes)})
              </p>
            )}
            {c.entries.length === 0 ? (
              <p className="text-sm text-ink/60">Hôm nay không có việc trong lịch.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {[...c.entries]
                  .sort((a, b) => (a.key === c.currentKey ? -1 : b.key === c.currentKey ? 1 : 0))
                  .map((e) => (
                    <EntryRow key={e.key} entry={e} date={view.date} viewer={viewer} current={e.key === c.currentKey} />
                  ))}
              </ol>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
