# H2b Bàn làm việc trên Góc học tập — kế hoạch đã làm

**Goal:** A "Bàn làm việc" band on top of Góc học tập (name kept, decision 3A) behind the family switch (0034, decision 2B): trays by source with open work only (bài trên lớp, việc hôm nay, app ôn tập của Xưởng — decision B5), the Xưởng apps to open, "Tự ghi việc ngoài app", and "Hôm nay con đã làm" with labels.

**Why now (parent 05/12/2026):** the children need the Xưởng review apps during the HK1 exams (14–24/12); B8 ("child screens after the exams") was lifted by the parent. To keep exam week safe the band is **added above** the existing list and work panel, which are unchanged, and it is **display only** (no lock/unlock, done or free-time rule changes). Switch off = Góc học tập exactly as before.

**Spec:** `docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md` §2, §4.4, §7 (H2b).

| Task | Files | Test |
|---|---|---|
| Trays (pure) | `lib/desk/deskView.ts` | `tests/deskView.test.ts` (3) |
| Child read route `GET /api/desk` (switch, apps by RLS, today's lines + labels) | `app/api/desk/route.ts` | e2e |
| Band + self-report form | `app/today/desk-band.tsx`, `app/today/today-screen.tsx` | e2e `h2b.spec.ts` |
| Parent switch in Luật trong nhà | `lib/admin/schemas.ts`, `app/parent/settings/page.tsx`, `settings-form.tsx` | e2e `h2b.spec.ts` |

No SQL (the column came with 0034). English and Gia sư trays come with H4/H5 when their views carry assignments.
