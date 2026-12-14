import Link from "next/link";
import { pendingForParent } from "@/lib/admin/pending";
import { createClient } from "@/lib/supabase/server";
import { RequestsBadge } from "./requests-badge";
import { unseenTalkCount } from "@/lib/binhYen/parent";
import { TalkBanner } from "./talk-banner";
import { moreGroups } from "@/lib/parent/more";
import { tutorOrigin } from "@/lib/tutor/entry";

/**
 * Every parent page; the tab it belongs to. UI review 19/10/2026 had 4 tabs; the parent UI audit
 * (13/12/2026) adds "Lịch" and renames "Con nhờ" to "Duyệt".
 */
const PAGES = {
  "/parent": "home",
  "/parent/review": "home",
  "/parent/homework": "homework",
  "/parent/requests": "requests",
  "/parent/talk": "requests",
  "/parent/timetable": "calendar",
  "/parent/plan": "calendar",
  "/parent/more": "more",
  "/parent/week": "more",
  "/parent/children": "more",
  "/parent/templates": "more",
  "/parent/slots": "more",
  "/parent/on-tap": "more",
  "/parent/hoc": "more",
  "/parent/allowlist": "more",
  "/parent/devices": "more",
  "/parent/settings": "more",
  "/parent/notifications": "more",
  "/parent/log": "more",
  "/parent/study-log": "more",
  "/parent/feedback": "more",
} as const;

export type ParentPage = keyof typeof PAGES;
type Tab = (typeof PAGES)[ParentPage];

const ICONS: Record<Tab, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  requests: (
    <>
      <path d="M4 13l3-8h10l3 8v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M4 13h5l1 2h4l1-2h5" />
    </>
  ),
  homework: (
    <>
      <path d="M4 4h12l4 4v12H4z" />
      <path d="M8 12h8M8 16h5" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </>
  ),
};

/** Bottom tabs on a phone; the first four also open the desktop side menu ("Lịch" as "Lịch học"). */
const TABS: { tab: Tab; href: ParentPage; label: string; sideLabel: string }[] = [
  { tab: "home", href: "/parent", label: "Hôm nay", sideLabel: "Hôm nay" },
  { tab: "requests", href: "/parent/requests", label: "Duyệt", sideLabel: "Cần duyệt" },
  { tab: "homework", href: "/parent/homework", label: "Giao bài", sideLabel: "Giao bài" },
  { tab: "calendar", href: "/parent/timetable", label: "Lịch", sideLabel: "Lịch học" },
  { tab: "more", href: "/parent/more", label: "Thêm", sideLabel: "Thêm" },
];

function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[tab]}
    </svg>
  );
}

/**
 * Navigation of every parent page: 5 tabs fixed at the bottom of a phone (thumb reach), and on a
 * wide screen (lg, ≥ 1024 px) a side menu with every parent page instead (parent UI audit 13/12/2026).
 */
export async function ParentTabs({ current }: { current: ParentPage }) {
  // Pending child requests for the red badge (RLS: this family only).
  const count = (await pendingForParent(await createClient())) ?? 0;
  const active = PAGES[current];
  // Without TUTOR_APP_ORIGIN there is no /gia-su rewrite, so no link either.
  const groups = moreGroups(tutorOrigin(process.env.TUTOR_APP_ORIGIN) !== null);
  return (
    <>
      <nav aria-label="Trang phụ huynh" className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/10 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {TABS.map((t) => (
            <li key={t.tab}>
              <Link
                href={t.href}
                aria-current={t.tab === active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs ${t.tab === active ? "font-extrabold text-accent" : "font-semibold text-ink/70"}`}
              >
                <span className="relative inline-flex">
                  <TabIcon tab={t.tab} />
                  {t.tab === "requests" && (
                    <span className="absolute -top-2 -right-3">
                      <RequestsBadge initial={count} />
                    </span>
                  )}
                </span>
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav
        aria-label="Menu phụ huynh"
        className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-5 overflow-y-auto border-r border-ink/10 bg-white px-3 py-5 lg:flex"
      >
        <Link href="/parent" className="flex flex-col px-3">
          <span className="text-xs font-bold tracking-wider text-ink/70 uppercase">Phụ huynh</span>
          <span className="text-lg font-extrabold text-accent">Study Launcher</span>
        </Link>
        <ul className="flex flex-col gap-0.5">
          {TABS.filter((t) => t.tab !== "more").map((t) => (
            <li key={t.tab}>
              <SideLink href={t.href} label={t.sideLabel} on={t.tab === active}>
                {t.tab === "requests" && <RequestsBadge initial={count} />}
              </SideLink>
            </li>
          ))}
        </ul>
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title} className="flex flex-col gap-0.5">
            <h2 className="px-3 pb-1 text-xs font-extrabold tracking-wider text-ink/70 uppercase">{g.title}</h2>
            <ul className="flex flex-col gap-0.5">
              {g.links.map((l) => (
                <li key={l.href}>
                  <SideLink href={l.href} label={l.label} on={l.href === current} external={l.external} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </>
  );
}

function SideLink({ href, label, on, external, children }: { href: string; label: string; on: boolean; external?: boolean; children?: React.ReactNode }) {
  const cls = `flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-[15px] ${on ? "bg-[#E3ECE8] font-extrabold text-accent" : "font-semibold text-ink hover:bg-bg"}`;
  // Another zone (the tutor app behind the rewrite): a plain <a>, never next/link (D20).
  return external ? (
    <a href={href} className={cls}>
      <span>{label}</span>
    </a>
  ) : (
    <Link href={href} aria-current={on ? "page" : undefined} className={cls}>
      <span>{label}</span>
      {children}
    </Link>
  );
}

/** Content width of a parent page: phone column, wider on a desktop (parent UI audit 13/12/2026). */
export const PAGE_WIDTH = "max-w-lg lg:max-w-3xl lg:px-8";
/** The same for "Hôm nay", which lays the children side by side on a desktop. */
export const WIDE_WIDTH = "max-w-lg lg:max-w-6xl lg:px-8";

/**
 * Shared header for parent pages: a plain title (+ "‹ Thêm" on the less used pages, phone only:
 * the side menu replaces it on a desktop) and the navigation.
 */
export async function ParentHeader({ title, current, wide = false }: { title: string; current: ParentPage; wide?: boolean }) {
  const back = PAGES[current] === "more" && current !== "/parent/more";
  // Góc bình yên: an unseen "Con muốn nói chuyện" shows on top of every parent page.
  const talk = await unseenTalkCount(await createClient());
  return (
    <>
      <TalkBanner initial={talk} />
      <header className="border-b border-ink/10 bg-white">
        <div className={`mx-auto flex flex-col px-4 pt-3 pb-3 ${wide ? WIDE_WIDTH : PAGE_WIDTH}`}>
          {back && (
            <Link href="/parent/more" className="-ml-1 inline-flex min-h-11 items-center self-start px-1 text-sm font-bold text-accent lg:hidden">
              ‹ Thêm
            </Link>
          )}
          <span className={`pt-2 text-xs font-bold tracking-wider text-ink/70 uppercase ${back ? "hidden lg:inline" : ""}`}>Phụ huynh</span>
          <h1 className="text-2xl font-extrabold">{title}</h1>
        </div>
      </header>
      <ParentTabs current={current} />
    </>
  );
}
