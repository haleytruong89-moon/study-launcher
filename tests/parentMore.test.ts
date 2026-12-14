import { describe, expect, it } from "vitest";
import { STUDY_GROUP, moreGroups } from "@/lib/parent/more";

describe("Thêm → Học tập (L-2, regrouped 13/12/2026)", () => {
  it("ends Học tập with Gia sư AI Toán when the tutor is set up", () => {
    const links = moreGroups(true).find((g) => g.title === STUDY_GROUP)!.links;
    expect(links[links.length - 1]).toMatchObject({ href: "/gia-su/bo-me", label: "Gia sư AI Toán", external: true });
  });
  it("without TUTOR_APP_ORIGIN the page is as before", () => {
    const all = moreGroups(false).flatMap((g) => g.links);
    expect(all.some((l) => l.href.startsWith("/gia-su"))).toBe(false);
    expect(all.some((l) => l.external)).toBe(false);
  });
});

describe("Thêm → Học tập → Nhật ký học (H2c)", () => {
  it("sits right under Tổng kết tuần", () => {
    const links = moreGroups(false).find((g) => g.title === STUDY_GROUP)!.links;
    const i = links.findIndex((l) => l.href === "/parent/week");
    expect(links[i + 1]).toMatchObject({ href: "/parent/study-log", label: "Nhật ký học" });
  });
});

describe("Thêm after the parent UI audit (13/12/2026)", () => {
  const all = moreGroups(true).flatMap((g) => g.links);
  it("leaves out the pages that have their own tab (Lịch học is the Lịch tab)", () => {
    expect(all.some((l) => l.href === "/parent/timetable")).toBe(false);
  });
  it("lists every other parent page once, and the family log as Lịch sử thao tác", () => {
    const hrefs = all.map((l) => l.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const h of ["/parent/week", "/parent/study-log", "/parent/on-tap", "/parent/templates", "/parent/slots", "/parent/allowlist", "/parent/devices", "/parent/settings", "/parent/children", "/parent/feedback", "/parent/notifications", "/parent/log"]) {
      expect(hrefs).toContain(h);
    }
    expect(all.find((l) => l.href === "/parent/log")?.label).toBe("Lịch sử thao tác");
  });
});
