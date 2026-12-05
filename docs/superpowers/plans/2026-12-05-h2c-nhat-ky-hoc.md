# H2c Nhật ký học (màn bố mẹ) Implementation Plan

> **For agentic workers:** Implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Parents see, day by day, what each child studied, for how long and who vouches for it ("Nhật ký học"), and confirm or reject the lines that wait for them. Children's screens do not change.

**Architecture:** A pure view-model (`lib/parent/studyLog.ts`) turns `study_log` lines and reviews into one section per child: the day's summary and labelled rows (rules from `lib/desk/provenance.ts`). A server page `/parent/study-log` reads with the parent's session (RLS: own family). A parent route adds a review with the parent's session (RLS insert policy of 0032). "Thêm" gets the link; "Con nhờ bố mẹ" lists the child's own notes waiting for a parent.

**Tech Stack:** Next.js server components + one client component, Supabase (parent session, RLS), zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md` §4.4, §5 (Nhật ký học), §7 (H2c). Data from H1 (#117) and H2a (#120).

## Global Constraints

- No change to children's screens, lock/unlock, or any existing parent action. Parent-only page and route.
- Reads and the review insert use the **parent's session** (RLS), never service_role.
- Labels exactly as `lib/desk/provenance.ts`: "App ghi", "Có kiểm tra", "Bố mẹ xác nhận", "Tự khai", "Chờ bố mẹ xem", "Bố mẹ: chưa đúng".
- Rows that wait for a parent (`entryStatus` = `pending`) get "Xác nhận" / "Không đúng". Lines of Launcher tasks also change through the evening Đạt / Chưa đạt (H2a); both write a review, the latest wins.
- "Con nhờ bố mẹ" lists only the child's **own notes** (`source = 'self'`) still waiting, last 14 days, at most 5, each linking to its day. Timed tasks are graded in the evening review as before.
- Date in the address: `?ngay=YYYY-MM-DD`, never after today; anything else → today.
- No SQL. No new dependency.
- One branch `feature/h2c-nhat-ky-hoc`, one PR into `main`. Do not merge.

## File structure

| File | Responsibility |
|---|---|
| `lib/parent/studyLog.ts` | Pure: source names, row/summary view-model per child, pending own notes, day parsing |
| `tests/parentStudyLog.test.ts` | Its tests |
| `app/api/admin/study-log/[id]/review/route.ts` | Parent adds Xác nhận / Không đúng |
| `app/parent/study-log/page.tsx`, `review-buttons.tsx` | The page and its two buttons |
| `app/parent/parent-header.tsx`, `lib/parent/more.ts`, `tests/parentMore.test.ts` | The page under "Thêm" |
| `app/parent/requests/page.tsx` | "Con tự ghi, chờ bố mẹ xác nhận" block |
| `e2e/h2c.spec.ts` | Page, confirm, the Con nhờ block |

---

### Task 1: View-model

**Files:** Create `lib/parent/studyLog.ts`; Test `tests/parentStudyLog.test.ts`

**Interfaces:**
- Consumes: `daySummary`, `entryStatus`, `statusLabel`, `DaySummary` (`lib/desk/provenance.ts`); `LogSource`, `StudyLogEntry`, `StudyLogReview` (`lib/desk/types.ts`); `addDays` (`lib/time.ts`).
- Produces: `SOURCE_NAME`, `interface DbLine`, `interface DbReview`, `toEntry(r: DbLine): StudyLogEntry`, `toReview(r: DbReview): StudyLogReview`, `interface StudyRow`, `interface ChildStudyDay`, `studyLogDay(children, entries, reviews, date): ChildStudyDay[]`, `pendingOwnNotes(entries, reviews, limit?): StudyLogEntry[]`, `parseDay(raw: string | undefined, today: string): string`.

- [ ] **Step 1: Write the failing test** — `tests/parentStudyLog.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { parseDay, pendingOwnNotes, studyLogDay, toEntry, toReview, type DbLine } from "@/lib/parent/studyLog";

const day = "2026-12-05";
const db = (p: Partial<DbLine>): DbLine => ({
  id: Math.random().toString(36).slice(2), child_id: "c1", source: "english", report_key: "k", work_ref: null, title: "Bài",
  subject: null, active_minutes: 30, result: null, passed: null, provenance: "app", local_date: day, occurred_at: `${day}T09:00:00Z`, ...p,
});
const kids = [
  { id: "c1", display_name: "Nguyên", color: "#2F5D9E" },
  { id: "c2", display_name: "An", color: "#B85A1C" },
];

describe("studyLogDay", () => {
  it("gives each child the day's summary and labelled rows in time order", () => {
    const self = db({ source: "self", provenance: "self", title: "Học thêm ở trung tâm: Toán", active_minutes: 90, occurred_at: `${day}T11:00:00Z` });
    const timed = db({ source: "parent", provenance: "self", title: "Nghe tiếng Anh", active_minutes: 25, occurred_at: `${day}T10:00:00Z` });
    const app = db({ title: "Unit 5 · Reading", active_minutes: 45, result: "Đã nộp" });
    const lines = [self, timed, app, db({ child_id: "c1", local_date: "2026-12-04" })].map(toEntry);
    const reviews = [toReview({ log_id: timed.id, decision: "confirmed", created_at: `${day}T13:00:00Z` })];
    const [nguyen, an] = studyLogDay(kids, lines, reviews, day);
    expect(nguyen!.summary).toEqual({ appMinutes: 45, parentMinutes: 25, selfMinutes: 90, pending: 1 });
    expect(nguyen!.rows.map((r) => [r.title, r.source, r.label, r.pending])).toEqual([
      ["Unit 5 · Reading", "English OS", "App ghi", false],
      ["Nghe tiếng Anh", "Việc bố mẹ giao", "Bố mẹ xác nhận", false],
      ["Học thêm ở trung tâm: Toán", "Con tự ghi", "Chờ bố mẹ xem", true],
    ]);
    expect(nguyen!.rows[0]).toMatchObject({ time: "16:00", minutes: 45, result: "Đã nộp", tone: "ok" });
    expect(an!.rows).toEqual([]);
  });
  it("marks a rejected line", () => {
    const l = db({});
    const [n] = studyLogDay(kids, [toEntry(l)], [toReview({ log_id: l.id, decision: "rejected", created_at: `${day}T12:00:00Z` })], day);
    expect(n!.rows[0]).toMatchObject({ label: "Bố mẹ: chưa đúng", tone: "no", pending: false });
  });
});

describe("pendingOwnNotes", () => {
  it("lists only the child's own notes still waiting, oldest first, at most 5", () => {
    const notes = Array.from({ length: 7 }, (_, i) => db({ source: "self", provenance: "self", occurred_at: `${day}T0${i}:00:00Z`, title: `n${i}` }));
    const confirmed = notes[0]!;
    const entries = [...notes, db({ source: "parent", provenance: "self" })].map(toEntry);
    const list = pendingOwnNotes(entries, [toReview({ log_id: confirmed.id, decision: "confirmed", created_at: `${day}T12:00:00Z` })]);
    expect(list.map((e) => e.title)).toEqual(["n1", "n2", "n3", "n4", "n5"]);
  });
});

describe("parseDay", () => {
  it("accepts a past or today's date, else today", () => {
    expect(parseDay("2026-12-01", day)).toBe("2026-12-01");
    expect(parseDay(undefined, day)).toBe(day);
    expect(parseDay("2026-12-06", day)).toBe(day);
    expect(parseDay("2026-02-30", day)).toBe(day);
    expect(parseDay("hôm qua", day)).toBe(day);
  });
});
```

- [ ] **Step 2: Run it to see it fail** — `npx vitest run tests/parentStudyLog.test.ts` → FAIL, module not found.

- [ ] **Step 3: Write `lib/parent/studyLog.ts`**

```ts
import { daySummary, entryStatus, statusLabel, type DaySummary } from "@/lib/desk/provenance";
import type { LogSource, Provenance, StudyLogEntry, StudyLogReview } from "@/lib/desk/types";

/**
 * "Nhật ký học" (H2c, spec §5): one section per child for a day — the summary by who vouches
 * for the minutes, and each line with its label. PURE: the page reads, this shapes.
 */
export const SOURCE_NAME: Record<LogSource, string> = {
  english: "English OS",
  tutor: "Gia sư AI Toán",
  xuong: "Xưởng ôn tập",
  school: "Bài trên lớp",
  parent: "Việc bố mẹ giao",
  self: "Con tự ghi",
};

export interface DbLine {
  id: string;
  child_id: string;
  source: string;
  report_key: string;
  work_ref: string | null;
  title: string;
  subject: string | null;
  active_minutes: number;
  result: string | null;
  passed: boolean | null;
  provenance: string;
  local_date: string;
  occurred_at: string;
}
export interface DbReview {
  log_id: string;
  decision: string;
  created_at: string;
}

export const toEntry = (r: DbLine): StudyLogEntry => ({
  id: r.id,
  childId: r.child_id,
  source: r.source as LogSource,
  reportKey: r.report_key,
  workRef: r.work_ref,
  title: r.title,
  subject: r.subject,
  activeMinutes: r.active_minutes,
  result: r.result,
  passed: r.passed,
  provenance: r.provenance as Provenance,
  localDate: r.local_date,
  occurredAt: r.occurred_at,
});
export const toReview = (r: DbReview): StudyLogReview => ({
  logId: r.log_id,
  decision: r.decision === "rejected" ? "rejected" : "confirmed",
  createdAt: r.created_at,
});

export interface StudyRow {
  id: string;
  time: string; // HH:MM, Vietnam
  title: string;
  source: string;
  minutes: number;
  result: string | null;
  label: string;
  tone: "ok" | "wait" | "no";
  pending: boolean;
}
export interface ChildStudyDay {
  childId: string;
  name: string;
  color: string | null;
  summary: DaySummary;
  rows: StudyRow[];
}

const vnTime = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(11, 16);

export function studyLogDay(
  children: readonly { id: string; display_name: string; color: string | null }[],
  entries: readonly StudyLogEntry[],
  reviews: readonly StudyLogReview[],
  date: string,
): ChildStudyDay[] {
  return children.map((c) => {
    const rows = entries
      .filter((e) => e.childId === c.id && e.localDate === date)
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0))
      .map((e): StudyRow => {
        const st = entryStatus(e, reviews);
        return {
          id: e.id,
          time: vnTime(e.occurredAt),
          title: e.title,
          source: SOURCE_NAME[e.source] ?? e.source,
          minutes: e.activeMinutes,
          result: e.result,
          label: statusLabel(e, st),
          tone: st === "rejected" ? "no" : st === "pending" ? "wait" : "ok",
          pending: st === "pending",
        };
      });
    return { childId: c.id, name: c.display_name, color: c.color, summary: daySummary(entries, reviews, c.id, date), rows };
  });
}

/** The child's own notes ("Con tự ghi") still waiting for a parent, oldest first. */
export function pendingOwnNotes(entries: readonly StudyLogEntry[], reviews: readonly StudyLogReview[], limit = 5): StudyLogEntry[] {
  return entries
    .filter((e) => e.source === "self" && entryStatus(e, reviews) === "pending")
    .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
    .slice(0, limit);
}

/** `?ngay=YYYY-MM-DD`: a real date not after today; anything else is today. */
export function parseDay(raw: string | undefined, today: string): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return today;
  return raw > today ? today : raw;
}
```

- [ ] **Step 4: Run it to see it pass** — `npx vitest run tests/parentStudyLog.test.ts` → PASS (4 tests).
- [ ] **Step 5: Commit** — `git commit -m "feat(parent): study-log day view-model"`

---

### Task 2: Review route, page, buttons, menu link

**Files:** Create `app/api/admin/study-log/[id]/review/route.ts`, `app/parent/study-log/page.tsx`, `app/parent/study-log/review-buttons.tsx`; Modify `app/parent/parent-header.tsx` (PAGES), `lib/parent/more.ts`, `tests/parentMore.test.ts`.

- [ ] **Step 1: Failing test** — add to `tests/parentMore.test.ts`:

```ts
describe("Thêm → Việc của con → Nhật ký học (H2c)", () => {
  it("sits right under Tổng kết tuần", () => {
    const links = moreGroups(false).find((g) => g.title === "Việc của con")!.links;
    const i = links.findIndex((l) => l.href === "/parent/week");
    expect(links[i + 1]).toMatchObject({ href: "/parent/study-log", label: "Nhật ký học" });
  });
});
```

Run `npx vitest run tests/parentMore.test.ts` → FAIL.

- [ ] **Step 2: Link** — in `lib/parent/more.ts`, after the `/parent/week` link:

```ts
      { href: "/parent/study-log", label: "Nhật ký học", sub: "Con học gì, bao lâu, ai xác nhận; xác nhận việc con tự ghi" },
```

and in `app/parent/parent-header.tsx` `PAGES`, after `"/parent/log": "more",`:

```ts
  "/parent/study-log": "more",
```

Run the test → PASS.

- [ ] **Step 3: Route** — `app/api/admin/study-log/[id]/review/route.ts`

```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, readJson, requireParent } from "@/lib/admin/guard";

const bodySchema = z.object({ decision: z.enum(["confirmed", "rejected"]) });

/**
 * "Nhật ký học" (H2c): a parent confirms ("Xác nhận") or rejects ("Không đúng") a study-log line.
 * Appends a review (the latest wins); the line itself never changes. Parent's own session: RLS
 * lets a parent read only the family's lines and insert reviews only for them (SQL 0032).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireParent();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError("Không tìm thấy dòng này.", 404);
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Thiếu lựa chọn.", 400);

  const { data: line, error } = await ctx.db.from("study_log").select("id, family_id").eq("id", id.data).maybeSingle();
  if (error) return jsonError("Không đọc được.", 500);
  if (!line) return jsonError("Không tìm thấy dòng này.", 404);
  const { error: insertError } = await ctx.db
    .from("study_log_reviews")
    .insert({ family_id: line.family_id, log_id: line.id, decision: parsed.data.decision });
  if (insertError) {
    console.error("study_log.review failed", insertError.message);
    return jsonError("Không lưu được.", 500);
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Buttons** — `app/parent/study-log/review-buttons.tsx`

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "@/lib/api-client";

/** "Xác nhận" / "Không đúng" for a study-log line that waits for a parent (H2c). */
export function ReviewButtons({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (decision: "confirmed" | "rejected") => {
    setBusy(true);
    setError(null);
    const err = await sendJson("POST", `/api/admin/study-log/${id}/review`, { decision });
    setBusy(false);
    if (err) setError(err);
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={`Xác nhận: ${label}`} className="grid grid-cols-[2fr_1fr] gap-2">
        <button type="button" disabled={busy} onClick={() => void send("confirmed")} className="min-h-11 rounded-xl bg-accent font-bold text-white disabled:opacity-60">
          Xác nhận
        </button>
        <button type="button" disabled={busy} onClick={() => void send("rejected")} className="min-h-11 rounded-xl border border-ink/30 bg-white font-bold disabled:opacity-60">
          Không đúng
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Page** — `app/parent/study-log/page.tsx`

```tsx
import Link from "next/link";
import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { parseDay, studyLogDay, toEntry, toReview, type DbLine, type DbReview } from "@/lib/parent/studyLog";
import { addDays, localDate } from "@/lib/time";
import { dayMonth } from "@/lib/today/view";
import { ParentHeader } from "../parent-header";
import { ReviewButtons } from "./review-buttons";

export const dynamic = "force-dynamic";

const TONE = { ok: "bg-accent/10 text-accent", wait: "bg-amber-100 text-amber-900", no: "bg-red-50 text-red-800" } as const;

/**
 * "Nhật ký học" (H2c): what each child studied on a day, how long, and who vouches for it.
 * Parent's own session (RLS: this family only). Rendered on the server.
 */
export default async function StudyLogPage({ searchParams }: { searchParams: Promise<{ ngay?: string }> }) {
  const { db } = await requireParentPage();
  const children = await loadChildren(db);
  const today = localDate(new Date());
  const date = parseDay((await searchParams).ngay, today);
  const { data: lines } = await db
    .from("study_log")
    .select("id, child_id, source, report_key, work_ref, title, subject, active_minutes, result, passed, provenance, local_date, occurred_at")
    .eq("local_date", date)
    .order("occurred_at");
  const ids = (lines ?? []).map((l) => l.id as string);
  const { data: reviews } = ids.length > 0 ? await db.from("study_log_reviews").select("log_id, decision, created_at").in("log_id", ids) : { data: [] };
  const days = studyLogDay(children, ((lines ?? []) as DbLine[]).map(toEntry), ((reviews ?? []) as DbReview[]).map(toReview), date);
  const title = date === today ? "Hôm nay" : date === addDays(today, -1) ? "Hôm qua" : dayMonth(date);

  return (
    <>
      <ParentHeader title="Nhật ký học" current="/parent/study-log" />
      <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-6">
        <nav aria-label="Chọn ngày" className="flex items-center justify-between gap-2">
          <Link href={`/parent/study-log?ngay=${addDays(date, -1)}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 font-bold">
            ‹ Ngày trước
          </Link>
          <span className="font-extrabold">{title}</span>
          {date < today ? (
            <Link href={`/parent/study-log?ngay=${addDays(date, 1)}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 font-bold">
              Ngày sau ›
            </Link>
          ) : (
            <span className="w-24" aria-hidden />
          )}
        </nav>
        <p className="text-sm text-ink/70">
          Mỗi dòng ghi rõ ai xác nhận. <b>App ghi</b>: máy chủ của app tự ghi. <b>Có kiểm tra</b>: con đạt bài kiểm tra nhanh. <b>Bố mẹ xác nhận</b>: bố mẹ đã xem.{" "}
          <b>Tự khai</b>: con tự ghi hoặc tự bấm giờ, chờ bố mẹ xem.
        </p>
        {days.map((d) => (
          <section key={d.childId} aria-labelledby={`sl-${d.childId}`} className="flex flex-col gap-3 rounded-2xl bg-white p-4" style={{ borderTop: `5px solid ${d.color ?? "#2B5D4F"}` }}>
            <h2 id={`sl-${d.childId}`} className="text-lg font-extrabold">
              {d.name}
            </h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">App ghi hoặc có kiểm tra</dt>
                <dd className="text-xl font-extrabold">{d.summary.appMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Bố mẹ xác nhận</dt>
                <dd className="text-xl font-extrabold">{d.summary.parentMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Tự khai</dt>
                <dd className="text-xl font-extrabold">{d.summary.selfMinutes}′</dd>
              </div>
              <div className="rounded-xl bg-bg p-2">
                <dt className="text-ink/70">Chờ bố mẹ xem</dt>
                <dd className="text-xl font-extrabold">{d.summary.pending}</dd>
              </div>
            </dl>
            {d.rows.length === 0 ? (
              <p className="text-sm text-ink/70">Chưa có hoạt động nào trong ngày này.</p>
            ) : (
              <ul className="flex flex-col">
                {d.rows.map((r) => (
                  <li key={r.id} id={`dong-${r.id}`} className="flex flex-col gap-2 border-t border-ink/10 py-3 first:border-t-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex flex-col">
                        <span className="font-bold">
                          <span className="text-ink/70 tabular-nums">{r.time}</span> · {r.title}
                        </span>
                        <span className="text-sm text-ink/70">
                          {r.source}
                          {r.minutes > 0 ? ` · ${r.minutes}′` : ""}
                          {r.result ? ` · ${r.result}` : ""}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${TONE[r.tone]}`}>{r.label}</span>
                    </div>
                    {r.pending && <ReviewButtons id={r.id} label={r.title} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </>
  );
}
```

- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test` → green. Commit `feat(parent): Nhật ký học page and review route`.

---

### Task 3: "Con nhờ bố mẹ" block

**Files:** Modify `app/parent/requests/page.tsx`.

- [ ] **Step 1:** Imports and data (top of `RequestsPage`, after `children`):

```tsx
import Link from "next/link";
import { pendingOwnNotes, toEntry, toReview, type DbLine, type DbReview } from "@/lib/parent/studyLog";
import { addDays } from "@/lib/time";
// ...
  const notesSince = addDays(localDate(new Date()), -14);
  const { data: noteLines } = await db
    .from("study_log")
    .select("id, child_id, source, report_key, work_ref, title, subject, active_minutes, result, passed, provenance, local_date, occurred_at")
    .eq("source", "self")
    .gte("local_date", notesSince);
  const noteIds = (noteLines ?? []).map((l) => l.id as string);
  const { data: noteReviews } = noteIds.length > 0 ? await db.from("study_log_reviews").select("log_id, decision, created_at").in("log_id", noteIds) : { data: [] };
  const ownNotes = pendingOwnNotes(((noteLines ?? []) as DbLine[]).map(toEntry), ((noteReviews ?? []) as DbReview[]).map(toReview));
```

- [ ] **Step 2:** First child of `<main>`:

```tsx
        {ownNotes.length > 0 && (
          <section aria-labelledby="own-notes-h" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <h2 id="own-notes-h" className="font-extrabold">Con tự ghi, chờ bố mẹ xác nhận</h2>
            <ul className="flex flex-col">
              {ownNotes.map((n) => (
                <li key={n.id} className="border-t border-ink/10 first:border-t-0">
                  <Link href={`/parent/study-log?ngay=${n.localDate}#dong-${n.id}`} className="flex min-h-11 items-center justify-between gap-2 py-2">
                    <span>
                      <b>{children.find((c) => c.id === n.childId)?.display_name ?? "Con"}</b>: {n.title}
                      {n.activeMinutes > 0 ? ` · ${n.activeMinutes}′` : ""}
                    </span>
                    <span aria-hidden className="text-ink/50">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
```

- [ ] **Step 3:** typecheck, lint, test → green. Commit `feat(parent): own notes waiting on Con nhờ bố mẹ`.

---

### Task 4: e2e — `e2e/h2c.spec.ts`

```ts
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { e2eEnv } from "./env";
import { localDate } from "../lib/time";

/** H2c — Nhật ký học: the parent sees labelled lines and confirms the child's own note. */
const env = e2eEnv();
const admin = () => createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false } });

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("H2c Nhật ký học: summary and labels per child; Xác nhận turns Tự khai into Bố mẹ xác nhận; Con nhờ lists the own note until then", async ({ page }) => {
  const db = admin();
  const { data: kid } = await db.from("profiles").select("id, family_id, display_name").eq("role", "child").single();
  const childId = kid?.id as string;
  const today = localDate(new Date());
  const keys = [`h2c-app-${randomUUID()}`, `self:${randomUUID()}`];
  const now = new Date().toISOString();
  const { error } = await db.from("study_log").insert([
    { family_id: kid?.family_id, child_id: childId, source: "english", report_key: keys[0], title: "H2c Unit 5 · Reading", active_minutes: 45, result: "Đã nộp", provenance: "app", local_date: today, occurred_at: now },
    { family_id: kid?.family_id, child_id: childId, source: "self", report_key: keys[1], title: "H2c Học thêm ở trung tâm: Toán", active_minutes: 90, result: "Con tự ghi", provenance: "self", local_date: today, occurred_at: now },
  ]);
  expect(error).toBeNull();
  try {
    await login(page, env.parentEmail, env.parentPassword);

    await page.goto("/parent/requests");
    const notes = page.getByRole("region", { name: "Con tự ghi, chờ bố mẹ xác nhận" });
    await expect(notes).toContainText("H2c Học thêm ở trung tâm: Toán · 90′");

    await page.goto("/parent/more");
    await page.getByRole("link", { name: /Nhật ký học/ }).click();
    await expect(page).toHaveURL(/\/parent\/study-log$/);
    const section = page.getByRole("region", { name: kid?.display_name as string });
    await expect(section).toContainText("H2c Unit 5 · Reading");
    await expect(section.getByRole("listitem").filter({ hasText: "H2c Unit 5 · Reading" })).toContainText("App ghi");
    const note = section.getByRole("listitem").filter({ hasText: "H2c Học thêm ở trung tâm: Toán" });
    await expect(note).toContainText("Chờ bố mẹ xem");
    await note.getByRole("button", { name: "Xác nhận" }).click();
    await expect(note).toContainText("Bố mẹ xác nhận");
    await expect(note.getByRole("button", { name: "Xác nhận" })).toHaveCount(0);

    await page.goto("/parent/requests");
    await expect(page.getByRole("region", { name: "Con tự ghi, chờ bố mẹ xác nhận" })).toHaveCount(0);

    expect((await page.request.post(`/api/admin/study-log/${randomUUID()}/review`, { data: { decision: "confirmed" } })).status()).toBe(404);
    expect((await page.request.post(`/api/admin/study-log/x/review`, { data: { decision: "confirmed" } })).status()).toBe(404);
  } finally {
    await db.from("study_log").delete().eq("child_id", childId).in("report_key", keys);
  }
});
```

Typecheck + lint; it runs in CI. Commit `test(e2e): H2c Nhật ký học`.

### Task 5: Docs and PR

PROGRESS row; `npm run typecheck && npm run lint && npm test`; push; PR (Vietnamese; **Không đụng database**).

## Self-review

- Spec §5 "Nhật ký học cho bố mẹ: mỗi dòng có nhãn nguồn; tổng app ghi / bố mẹ xác nhận / tự khai" → Tasks 1–2. "Cần bố mẹ" for own notes → Task 3 (other waiting items stay where parents already act: evening review, Con nhờ).
- Names consistent: `SOURCE_NAME`, `DbLine`, `DbReview`, `toEntry`, `toReview`, `StudyRow`, `ChildStudyDay`, `studyLogDay`, `pendingOwnNotes`, `parseDay`, `ReviewButtons`.
