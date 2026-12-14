import Link from "next/link";
import { endingSoon, minutesText, nowView, templateNote, toMin } from "@/lib/plan/day";
import type { PlanDays } from "@/lib/plan/load";
import { vnTime } from "@/lib/today/view";
import { PlanColumns } from "../plan-ui";

/**
 * "Lịch tối" on the parent's Hôm nay (14/12/2026, letter of Xưởng ôn tập): what each child does now,
 * the next start with a countdown, then each child's day by time. Display only.
 */
export function PlanToday({ plan, kids, date, now }: { plan: PlanDays; kids: { id: string; name: string; color: string }[]; date: string; now: Date }) {
  if (!plan.hasPlan) {
    return (
      <Link href="/parent/plan" className="flex min-h-12 items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold">
        <span>
          Lịch tối từ Xưởng <span className="font-semibold text-ink/70">· chưa nhập lịch</span>
        </span>
        <span aria-hidden>›</span>
      </Link>
    );
  }
  const nowMin = toMin(vnTime(now.toISOString()));
  const view = nowView(plan.days, nowMin);
  const name = (id: string) => kids.find((k) => k.id === id)?.name ?? "";
  const soon = endingSoon(plan.lastDate, date);
  const template = plan.days.some((d) => d.usingTemplate) ? templateNote(plan.lastDate, date) : null;
  const title = view.current.size === 0 ? (view.next ? "Chưa đến giờ theo lịch" : "Hết việc theo lịch hôm nay") : view.shift !== null ? `Ca ${view.shift}` : "Đang diễn ra";
  const nextLine = view.next
    ? `${view.next.row.shift !== null ? `Ca ${view.next.row.shift}` : view.next.row.kindLabel} bắt đầu lúc ${view.next.row.starts} · còn ${minutesText(view.next.inMinutes)}`
    : "Mục chưa xong có thể dời sang mai.";
  const columns = kids.flatMap((k) => {
    const day = plan.days.find((d) => d.childId === k.id);
    return day ? [{ childId: k.id, name: k.name, color: k.color, day }] : [];
  });

  return (
    <section id="lich-toi" aria-labelledby="plan-h" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="plan-h" className="text-xs font-extrabold tracking-wider text-ink/70 uppercase">
          Lịch tối của các con
        </h2>
        <Link href="/parent/plan" className="text-sm font-bold text-accent">
          Nhập lịch ›
        </Link>
      </div>
      {template && <p className="rounded-xl bg-[#ECECE8] px-4 py-2.5 text-sm font-semibold">{template}</p>}
      {soon && <p className="rounded-xl bg-[#FFF3D6] px-4 py-2.5 text-sm font-semibold text-[#6B4705]">{soon}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3.5 text-white">
        <div className="flex min-w-56 flex-col gap-0.5">
          <span className="text-xs font-bold tracking-wider text-white/75 uppercase">Bây giờ · {vnTime(now.toISOString())}</span>
          <span className="text-xl font-extrabold">{title}</span>
          <span className="text-sm text-white/85">{nextLine}</span>
        </div>
        {view.current.size > 0 && (
          <ul className="flex flex-wrap gap-2">
            {[...view.current].map(([childId, r]) => (
              <li key={childId} className="flex max-w-80 flex-col rounded-xl bg-white/10 px-3 py-2">
                <span className="text-xs font-extrabold text-white/80">{name(childId)}</span>
                <span className="text-sm font-bold">
                  {r.kindLabel}
                  {r.subject ? ` · ${r.subject}` : ""}: {r.content}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <PlanColumns columns={columns} viewer="parent" nowRowKeys={[...view.current.values()].map((r) => r.key)} date={date} nowMin={nowMin} />
    </section>
  );
}
