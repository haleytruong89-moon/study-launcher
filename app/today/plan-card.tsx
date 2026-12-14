"use client";

import { useEffect, useState } from "react";
import { minutesText, nowView, toMin, type ChildDay } from "@/lib/plan/day";
import { vnTime } from "@/lib/today/view";
import { PlanColumns } from "../plan-ui";

type PlanToday = { date: string; serverNow: string; hasPlan: boolean; lastDate: string | null; day: ChildDay | null };

const vnClock = (ms: number) => vnTime(new Date(ms).toISOString());

/**
 * "Lịch tối nay" on the child's Hôm nay (14/12/2026): the child's own evening plan only (the server
 * reads own rows). Re-read every 5 minutes. Hidden when no plan was ever imported. Display only.
 */
export function PlanCard({ nowMs, color }: { nowMs: number; color: string }) {
  const [plan, setPlan] = useState<PlanToday | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/plan/today", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<PlanToday>) : null))
        .then((p) => {
          if (!stop && p) setPlan(p);
        })
        .catch(() => undefined);
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  if (!plan?.hasPlan || !plan.day || (plan.day.rows.length === 0 && plan.day.top.length === 0)) return null;

  const view = nowView([plan.day], toMin(vnClock(nowMs)));
  const cur = view.current.get(plan.day.childId);
  return (
    <section aria-labelledby="plan-card-h" className="flex flex-col gap-3 rounded-[20px] bg-white p-4" style={{ boxShadow: "0 6px 18px rgba(28,31,29,0.08)" }}>
      <h2 id="plan-card-h" className="text-lg font-extrabold">
        Lịch tối nay
      </h2>
      <div className="flex flex-col gap-0.5 rounded-2xl px-4 py-3 text-white" style={{ background: color }}>
        <span className="text-xs font-bold tracking-wider text-white/80 uppercase">
          Bây giờ{cur?.shift ? ` · Ca ${cur.shift}` : ""}
          {cur ? ` · còn ${minutesText(toMin(cur.ends) - toMin(vnClock(nowMs)))}` : ""}
        </span>
        <span className="text-lg font-extrabold">{cur ? cur.content : view.next ? `Tiếp theo lúc ${view.next.row.starts}: ${view.next.row.content}` : "Hết việc theo lịch hôm nay"}</span>
        {cur?.goal && <span className="text-sm">Đích: {cur.goal}</span>}
      </div>
      <PlanColumns columns={[{ childId: plan.day.childId, name: "", color, day: plan.day }]} viewer="child" nowRowKeys={cur ? [cur.key] : []} date={plan.date} nowMin={toMin(vnClock(nowMs))} />
      <p className="text-xs text-ink/60">Lịch chỉ để con biết việc theo giờ, không đổi khóa/mở máy.</p>
    </section>
  );
}
