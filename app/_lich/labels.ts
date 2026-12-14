import type { Entry } from "@/lib/lich/day";

export const KIND_LABEL: Record<Entry["kind"], string> = {
  me: "Mẹ kèm",
  xuong: "Xưởng",
  de: "Đề",
  gia_su: "Gia sư",
  online: "Online",
  thi: "Thi",
  nghi: "Nghỉ",
  ale: "Học kỹ năng",
  bai: "Bài cô giao",
};

export const KIND_COLOR: Record<Entry["kind"], string> = {
  me: "#2B5D4F",
  xuong: "#2F5D9E",
  de: "#C2412D",
  gia_su: "#8A4FA8",
  online: "#8A4FA8",
  thi: "#C2412D",
  nghi: "#9AA39C",
  ale: "#2F5D9E",
  bai: "#B85A1C",
};

export const STATUS_LABEL = { chua: "Chưa làm", dang: "Đang làm", xong: "Xong", doi: "Dời", bo: "Bỏ" } as const;

export function untilText(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}
