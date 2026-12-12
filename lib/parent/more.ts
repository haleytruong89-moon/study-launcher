/**
 * Links of the parent's "Thêm" page and of the desktop side menu (UI review 19/10/2026; tutor link
 * L-2, 15/11/2026; regrouped by how often parents use them, parent UI audit 13/12/2026).
 */

export type MoreLink = { href: string; label: string; sub: string; badge?: "feedback"; external?: boolean };

/** L-2 (15/11/2026): the tutor app's parent page, another zone behind the /gia-su rewrite (D20). */
const TUTOR_LINK: MoreLink = {
  href: "/gia-su/bo-me",
  label: "Gia sư AI Toán",
  sub: "Hồ sơ dạy học, bật/tắt cô gia sư cho từng con",
  external: true,
};

/** The group the tutor link joins (last line) when the tutor is set up. */
export const STUDY_GROUP = "Học tập";

const GROUPS: { title: string; links: MoreLink[] }[] = [
  {
    title: STUDY_GROUP,
    links: [
      { href: "/parent/week", label: "Tổng kết tuần", sub: "Tuần qua của các con, gợi ý kèm con cuối tuần (tối Thứ Sáu)" },
      { href: "/parent/study-log", label: "Nhật ký học", sub: "Con học gì, bao lâu, ai xác nhận; xác nhận việc con tự ghi" },
      { href: "/parent/on-tap", label: "App ôn tập", sub: "App ôn tập của Xưởng: tải lên, bật/tắt, chép link giao bài" },
      { href: "/parent/hoc", label: "Học theo kỹ năng", sub: "Mở chương trình cho con, duyệt câu theo kỹ năng, xác nhận bài làm" },
    ],
  },
  {
    title: "Việc giao lặp lại",
    links: [
      { href: "/parent/templates", label: "Lịch việc mỗi tuần", sub: "Bài bổ sung + kỹ năng theo thứ" },
      { href: "/parent/slots", label: "App môn học", sub: "Nút mở app trên màn của con" },
    ],
  },
  {
    title: "Máy & luật",
    links: [
      { href: "/parent/allowlist", label: "Trang học được mở", sub: "Trang con mở được trong giờ học, trang luôn chặn" },
      { href: "/parent/devices", label: "Thiết bị", sub: "Ghép laptop của con, xem máy đã ghép" },
      { href: "/parent/settings", label: "Luật trong nhà", sub: "Giờ tự do, nghỉ, thẻ miễn, giờ ngủ" },
    ],
  },
  {
    title: "Gia đình",
    links: [
      { href: "/parent/children", label: "Các con", sub: "Tên, lớp, màu, mật khẩu, chế độ Tin tưởng" },
      { href: "/parent/feedback", label: "Góp ý của con", sub: "Con thích / chưa thích gì, ý tưởng cho app", badge: "feedback" },
      { href: "/parent/notifications", label: "Thông báo", sub: "Báo lên điện thoại khi con xin mở trang, nhờ xem bài" },
      { href: "/parent/log", label: "Lịch sử thao tác", sub: "Ai đã làm gì: mở/khóa, giao bài, xin mở trang, Tin tưởng…" },
    ],
  },
];

/** The groups of "Thêm"; "Gia sư AI Toán" ends the "Học tập" group when the tutor is set up. */
export function moreGroups(hasTutor: boolean): { title: string; links: MoreLink[] }[] {
  return GROUPS.map((g) => (hasTutor && g.title === STUDY_GROUP ? { ...g, links: [...g.links, TUTOR_LINK] } : g));
}
