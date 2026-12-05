# Study Launcher

Web app (PWA) + browser extension giúp 2 con (Nguyên lớp 9, An lớp 6) hình thành thói quen học: mở máy là thấy **việc hôm nay**; laptop **chỉ mở trang học** cho đến khi xong bài tập + kỹ năng; xong thì có **45 phút giờ tự do**, hết giờ khóa lại. Kiểm soát giảm dần qua **chế độ Tin tưởng**.

Người dùng: 2 con (laptop Windows + iPhone/iPad), phụ huynh (iPhone). Chủ dự án là phụ huynh, **không phải dev** — giải thích bằng tiếng Việt đơn giản, mỗi PR phải có hướng dẫn thử trên preview.

## Đọc trước khi làm bất cứ việc gì

1. `docs/SPEC.md` — đặc biệt §2.5 User stories, §2.6 **Tiêu chí nghiệm thu** (định nghĩa "xong").
2. `docs/DESIGN.md` — kiến trúc, schema, máy trạng thái (§5), API (§6), extension (§7), **lát build (§13)**.
3. `docs/PROGRESS.md` — lát nào đã xong, đang dở gì (tạo file này ở lát S0 nếu chưa có).

## Tech stack

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS — deploy Vercel
- Supabase **project riêng** (Postgres + Auth + Storage), RLS bật mọi bảng và bucket
- PWA: `public/manifest.webmanifest` + `public/sw.js` (Web Push qua `web-push` + VAPID)
- Extension Manifest V3 trong `extension/`, chạy Chrome + Edge
- Test: Vitest (bắt buộc cho `lib/dayState.ts`)
- Múi giờ nghiệp vụ: `Asia/Ho_Chi_Minh`; tuần bắt đầu thứ Hai

## Conventions

- Code, comment, tên file, commit message: **tiếng Anh**. Chữ hiển thị trên giao diện: **tiếng Việt**.
- camelCase cho biến/hàm TS; snake_case cho cột DB.
- Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
- Mỗi lát = 1 nhánh `feature/sN-<ten-ngan>` = 1 PR nhỏ. Không gộp nhiều lát vào 1 PR.
- Mô tả PR (tiếng Việt) gồm: làm gì · cách thử trên link preview (từng bước bấm) · **Có đụng database không** (nếu có: liệt kê file SQL sẽ tự chạy khi merge, nói rõ nó thêm/sửa gì) · tiêu chí nghiệm thu nào đã đạt.
- Giao diện bám mockup: https://claude.ai/artifact/LmjBU4kbFczUKae43NvFNT (5 màn). Màu: nền `#F4F5F0`, chữ `#1C1F1D`, nhấn `#2B5D4F`; Nguyên `#2F5D9E`, An `#B85A1C`; font Be Vietnam Pro. Nút cao ≥ 44px.

## Key decisions (đã chốt — xem SPEC §18 log)

- **Server quyết định, client chỉ hiển thị.** Mọi thao tác của con đi qua route server; con **không có quyền ghi** bảng nghiệp vụ (RLS chỉ cho select).
- **Một hàm `computeDayState(input, now)`** là nguồn sự thật cho cả Launcher và extension.
- **Giờ server** cho mọi thời lượng; không tin đồng hồ máy con.
- **Fail-closed**: không chắc trạng thái → khóa (chỉ allowlist). Extension đếm lần hỏi thất bại, không dựa vào đồng hồ máy.
- Mọi khoảng mở (nghỉ, giờ tự do, override) **dừng ở 00:00**. Phần không có việc = đã xong. Override **mới nhất** thắng.
- Bài trên lớp: **không có thời gian tối thiểu**, bắt buộc ảnh bằng chứng **hoặc bố mẹ xác nhận trực tiếp** (con xin, bố mẹ bấm; 19/10/2026). Bài bổ sung + kỹ năng: **tối thiểu 20 phút**.
- Bài bổ sung **bắt buộc** (thuộc Phần 1). Kỹ năng v1 = **danh sách cố định theo thứ trong tuần**.
- *(R1, 07/11/2026)* Bài tập (Phần 1) và kỹ năng (Phần 2) **làm song song**; giờ tự do khi xong **cả hai**. Chi tiết + ví dụ: `docs/MAN_CHINH_MOI.md` §1.
- *(R8b, 09/11/2026)* **Ngân hàng giờ nghỉ** (thay "nghỉ 10' khi xong một phần"): tập trung liên tục 45'→10' · 90'→30' · 120'→45' · 180'→60' (dữ liệu `break_tiers`); chỉ tính lượt đã Xong/nộp, mỗi lượt ≤ 180' (`break_run_cap_minutes`). Nghỉ dùng cả ngân hàng, ≥ 5', tối đa 6 lần/ngày (`break_max_per_day`); phút chưa dùng cộng vào giờ tự do; "Học tiếp" sớm / bố mẹ khóa giữa giờ nghỉ → phần còn lại cất lại. Chi tiết: DESIGN §5, `docs/superpowers/specs/2026-11-09-r8-design.md`.
- *(R8a, 09/11/2026)* **Làm thêm**: bài bổ sung / kỹ năng đã xong bắt đầu lại được (lượt mới, không tối thiểu, không bắt buộc, không đổi xong/khóa/giờ tự do).
- Giờ tự do **45'** (1 lần/ngày) · thẻ miễn 1/tuần.
- Khi khóa: chỉ allowlist (app học + từ điển/dịch). **Không** Google Search, **không** YouTube. Luôn chặn `*.translate.goog`.
- *(V1, 27/11/2026)* **Luôn chặn** (`always_block_entries`, SQL 0031; mặc định Character.ai, JanitorAI, Grok, AO3): extension ≥ 0.4 chặn **cả lúc máy mở**; bố mẹ sửa ở Trang học. Spotify mở mặc định. Hướng mới: **Ví giờ chơi** thay giờ tự do 45′ sau thi HK1 (`docs/superpowers/specs/2026-11-27-vi-gio-choi-design.md`, lát V2–V5 chưa làm).
- *(12/11/2026)* Mặc định mở thêm: Google Meet, NotebookLM, Google Docs/Drive/Forms, Zalo (`zalo.me`) và file .html/.pdf trên máy (SQL 0016; bố mẹ vẫn gỡ được từng dòng).
- Chế độ Tin tưởng: hệ thống **chỉ gợi ý**, phụ huynh xác nhận mới chuyển.
- Mọi luật gia đình là dữ liệu trong `family_settings` / allowlist / mẫu việc — **không hard-code**.
- *(D20, 14/11/2026)* **Gia sư AI Toán chạy dưới địa chỉ Launcher:** `next.config.ts` rewrite `/gia-su` + `/gia-su/:path*` → `TUTOR_APP_ORIGIN` (`lib/tutor/entry.ts`); chung cookie phiên Supabase nên con không đăng nhập lại; `proxy.ts` bỏ qua `/gia-su` (app gia sư tự làm mới phiên). Không có biến → không rewrite, không cửa vào. Hai cửa vào trong **Góc học tập**: thẻ "Cô gia sư Toán" (luôn hiện, con lớp 6/9) và nút "Em kẹt bài này? Hỏi cô" trong Khung làm bài khi môn là Toán. Link sang gia sư là `<a>` thường (zone khác), không `next/link`.
- *(21/11/2026)* **Lịch học con tự quản:** con tự sửa thời khóa biểu / học thêm / môn qua `/api/schedule/*` (máy chủ ghi bằng service_role sau khi kiểm phiên; RLS con vẫn chỉ SELECT), mỗi lần sửa ghi `audit_log` kèm `before`; bố mẹ khôi phục ở `/parent/timetable`. Học thêm chỉ hiển thị, không đổi khóa/mở. Lát 2: bài trên app cô giao (học thêm có `app_slot_id`) lên đầu thứ tự khi con chưa tự xếp (`lib/schedule/classPrep.ts`); "Chuẩn bị cho ngày mai" con tích qua `/api/prep` (bảng `prep_checks`, SQL 0026) — đều chỉ hiển thị. Lát 3: thẻ "Chiều nay" ở Hôm nay (`lib/schedule/afternoon.ts`), chỉ hiển thị.
- *(22/11/2026)* **Thế giới của An:** cây **Học tập** mọc khi xong **bài trên lớp** (hoặc suất "làm trước"); **bài bổ sung** tính vào cây **Kỹ năng** cùng kỹ năng (`lib/world/areas.ts`). Chỉ là luật mọc cây: khóa/mở, nghỉ, giờ tự do vẫn theo Phần 1/Phần 2. Xong mỗi việc hiện thẻ hạt giống / cây vừa mọc ngay ở Góc học tập.
- *(23/11/2026)* **Khóa đêm** (cả nhà, `family_settings.night_lock_from/to`, mặc định 00:00–07:00, SQL 0028): trong giờ này không gì mở được máy (giờ tự do, nghỉ, thẻ miễn, Tin tưởng, ngày ốm) → LOCK_NIGHT, trang học vẫn mở; bố mẹ "Mở máy" vẫn thắng (`lib/dayState/night.ts`, DESIGN §5).
- *(05/12/2026)* **Bàn làm việc:** Launcher gom bài từ các app (English OS, gia sư, Xưởng, bài trên lớp) theo quy ước nguồn bài; mọi lần học ghi vào **Sổ học tập** `study_log` (chỉ thêm, nhãn nguồn app/quiz/parent/self, phút đang làm, chống trùng theo `report_key`). Chỉ dòng app/quiz vào Ví. Spec: `docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md`.
- *(H6a, 06/12/2026)* **Đồng bộ tiến độ ôn tập:** app ôn ở `/on-tap/<slug>` chỉ được gọi **một đường** `<NEXT_PUBLIC_APP_URL>/api/on-tap/tien-do/` (CSP `connect-src`, đặt ở cả route lẫn `next.config.ts` từ cùng biến, `lib/studyApps.ts`); bảng `study_app_progress` (SQL 0035) là chuỗi sự kiện chỉ thêm, máy chủ ghi bằng service_role sau khi kiểm phiên + app mở được. Chỉ là bản sao tiến độ: không đổi khóa/mở, không vào Sổ học tập/Ví.
- *(D21, 14/11/2026)* SQL schema `tutor` của gia sư nằm **trong repo này** (`0017_tutor_schema.sql` trở đi), theo đúng luật migration bên dưới.

## Warnings — KHÔNG được làm

- Không dùng `service_role` ở client hoặc extension. Extension chỉ cầm token thiết bị.
- **SQL tự chạy lên production khi phụ huynh merge PR vào `main`** (Supabase GitHub integration, chỉ bật "Deploy to production"; quyết định 13/10/2026). Vì vậy: Claude **không** tự chạy SQL lên Supabase thật và **không** merge; phụ huynh bấm merge = duyệt SQL.
  - Viết `supabase/migrations/NNNN_*.sql` idempotent (`if not exists`, `create or replace`, `drop policy if exists`), chỉ **thêm** (additive). **Không sửa** migration đã merge; tạo file mới.
  - Mỗi file chạy trong 1 transaction: không dùng `create index concurrently` hay câu lệnh không chạy được trong transaction.
  - Không `drop`/`truncate`/`delete` dữ liệu thật trong migration. Muốn xóa cột/bảng → dừng lại, ghi vào PR, hỏi phụ huynh.
  - Project tắt "Automatically expose new tables": mọi bảng mới phải `grant` rõ ràng và bật RLS + policy trong cùng file.
  - Mô tả PR phải nói rõ PR có đụng database hay không. Không sửa tay trong SQL Editor (làm lệch với repo).
- Không chạy `supabase db reset --linked`. Không xóa dữ liệu thật.
- *(Đợt 4, 12/11/2026)* Khi phụ huynh đã cấu hình `docs/SETUP.md` mục H, link preview dùng **project Supabase riêng, dữ liệu giả**; `preview-db.yml` tự áp SQL của PR lên đó. Claude chỉ được **gợi ý** phụ huynh chạy `preview-db-reset.yml`, không tự chạy, và không bao giờ nhắm vào project thật.
- Không đổi hành vi khóa/mở, thứ tự ưu tiên trạng thái (DESIGN §5), allowlist mặc định, hay quyền ghi của con. Thấy spec thiếu hoặc mâu thuẫn → **dừng lại, ghi vào PR / PROGRESS.md, hỏi phụ huynh** (DESIGN §15).
- Không thêm streak, bảng xếp hạng, điểm đổi giờ chơi (SPEC §15).
- Không thêm dịch vụ trả phí hoặc dịch vụ bên thứ ba nhận dữ liệu của con. *Ngoại lệ đã duyệt — T1 (14/11/2026):* Gia sư AI Toán (repo `gia-su-ai-math`, chạy ở `/gia-su`) gửi đề/bài làm/câu trả lời của con sang Anthropic API; **không** gửi họ tên, trường (chỉ mã HS-9A, HS-6A). Repo Launcher không gọi Anthropic.
- Không commit secret (`.env*` trừ `.env.example`).

## Quy trình mỗi lát

1. Đọc SPEC §2.6 + DESIGN §13 cho lát đó → viết kế hoạch ngắn vào đầu PR.
2. Code → `npm run typecheck && npm run lint && npm test` phải xanh. Có SQL mới → thử bằng `bash scripts/test-db.sh` (Postgres tạm; CI cũng chạy) và thêm test RLS vào `supabase/tests/`.
3. Tự kiểm theo tiêu chí nghiệm thu của lát; ghi cái nào đạt / chưa.
4. Mở PR (preview Vercel tự tạo) → cập nhật `docs/PROGRESS.md` (ngày, lát, trạng thái, việc còn mở, SQL sẽ tự chạy khi merge).
5. Không merge — phụ huynh thử preview, rồi merge (SQL tự chạy lúc merge).

## Lệnh thường dùng

```bash
npm run dev            # chạy local
npm run typecheck      # tsc --noEmit
npm run lint
npm test               # vitest
npm run e2e            # Playwright; cần Supabase local (CI tự dựng, xem .github/workflows/ci.yml)
npx supabase migration new <name>
npx supabase db push --dry-run   # phụ huynh chạy, không phải Claude
```

## Biến môi trường (`.env.example`)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, `NEXT_PUBLIC_EXTENSION_ID_CHROME`, `NEXT_PUBLIC_EXTENSION_ID_EDGE`, `NEXT_PUBLIC_APP_URL`, `CHILD_EMAIL_DOMAIN` (tùy chọn, mặc định `study-launcher.local`), `TUTOR_APP_ORIGIN` (tùy chọn: địa chỉ production của app gia sư, vd `https://gia-su-ai-math.vercel.app`; để trống = tắt gia sư)

## Current status

- Phase: 3 — Implementation. Last updated: 12/11/2026
- **R8 (09/11) đã merge:** #61 R8a Làm thêm (không SQL) · #62 R8b Ngân hàng giờ nghỉ (SQL 0014: bảng `day_breaks` + 3 cột `family_settings`). **Tiếp theo:** đợt 1–4 theo review hub `deliverables/study-launcher/REVIEW_TOAN_DIEN_2026-11-12.md` (đợt 1 = dọn dẹp: tài liệu, trang lỗi, header bảo mật, CI, cài đặt "lượt tối đa").
- **Màn chính mới (07–08/11) đã merge vào `main`:** R0–R4c (#43–#50; SQL 0011 nhân vật, 0012 ảnh Picrew, 0013 thế giới), R6a (#51), R6b + R6d + R6c + R5 (qua PR tích hợp #56). **Bài học:** PR xếp chồng làm phụ huynh merge nhầm nhánh trung gian → từ R7 mỗi lát là **1 PR thẳng vào `main`**, tài liệu dùng chung (PROGRESS/SPEC/CLAUDE.md) do người điều phối cập nhật một lần.
- **R7 (08/11, sau khi 2 con dùng thật):** #58 R7a bắt đầu nhẹ nhàng + màn tập trung tùy chọn (chỉ phút) · #57 R7b cột "Nhìn lại 7 ngày" ở Góc bình yên · #59 R7c Hồ sơ mật cho Nguyên (40 hồ sơ có nguồn, `docs/binh-yen/HO_SO_MAT.md`; merge = bố mẹ duyệt; 1 hồ sơ tạm giữ). Không SQL. **#57–#59 đã merge.** #60 R7d Sổ tay nhà khoa học cho An (80 trang có nguồn, 9 chủ đề, `docs/binh-yen/SO_TAY_KHOA_HOC.md`; merge = bố mẹ duyệt). Không SQL
- Đã merge: S0 (#1–#3), S2a (#4), S1 (#5), S2b (#6), S4a (#7), S3a (#8), S2c (#9, SQL 0002), S2d (#10), S2e (#11, SQL 0003), S3c-1 (#12), S4b extension (#13, SQL 0004), #14 zip, S3d-1 Trang học + Xin mở (#15), #16, Zalo cả tên miền (#17), **UI phụ huynh mới** (#18–#20), **UI của con** (#21 nộp nhiều ảnh, #22 PIN 6 số – SQL 0005, #23 nhờ bố mẹ xem trực tiếp – SQL 0006), #24 docs, Trang học nhanh + file trên máy (#25, SQL 0007), Next.js 16.4.3 (#26), báo khung bị chặn (#27), vá bảo mật audit 24/10 (#28), extension 0.3.2 fail-closed (#29 → #31), Góc bình yên Phase 1.5 docs (#30), **S5 thông báo đẩy** (#32), spike mã hóa + phát hiện câu nguy hiểm (#33), S3d ngày đặc biệt (#34), S6 báo extension bị gỡ (#35, extension 0.3.3), S3e tự xóa ảnh (#36), S3d Tin tưởng + Nhật ký (#37), **Góc bình yên S-BY0** (#38, SQL 0008), **S-BY1** chọn cảm xúc + lượt ghé + giới hạn giờ học (#39, SQL 0009)
- Đang mở: #40 (chữ Luật trong nhà) và PR A `feature/pr-a-bot-phien` (nối tiếp #40): Góc bình yên **bỏ PIN** (07/11, theo ý 2 con), "Ai thấy gì?" 4 dòng, "Xóa hết" phải gõ XÓA, **Góp ý của con** (SQL 0010), nhắc tối qua **Vercel Cron** (21:00–21:59)
- Góc bình yên (`/binh-yen`, mặc định tắt): S-BY0 + S-BY1 chạy thật; sau PR A **không còn PIN riêng** — tài khoản con là vào được, máy chủ giữ lượt ghé cho giới hạn 10' giờ học. Cột/hàm PIN cũ để nguyên, không dùng (chỉ xóa khi phụ huynh đồng ý). Bố mẹ không có trang xem lượt ghé, chỉ tín hiệu "Con muốn nói chuyện" (không nhắc lại sau 10'). Điểm mở S-BY2: khóa mã hóa chữ không lấy từ PIN được nữa; job tự xóa 12 tháng chưa làm (`docs/BINH_YEN.md` §13)
- Thông báo đẩy chạy thật từ 07/11 (iPhone bố mẹ). Nhắc buổi tối: Vercel Cron (`vercel.json`), route không gửi ngoài 20:00–23:00 VN; GitHub `evening-reminder.yml`/`by-escalate.yml` chỉ chạy tay
- Còn từ trước: Audit 07/11: hub `deliverables/study-launcher/AUDIT_2026-11-07.md`. Còn S6 đăng cửa hàng extension + chính sách. Đề xuất chưa làm: trang chặn tự mở lại khi bố mẹ đồng ý, báo trước 5 phút hết giờ tự do, danh sách "trang mở được" cho con, PIN phụ huynh trên máy con
- Động lực (chốt 17/10): không điểm/streak; ★ sớm chỉ ghi nhận; lập kế hoạch tùy chọn; con chọn biểu tượng, màu do bố mẹ đặt; tổng kết tuần **tối Thứ Sáu** (15/11: con viết 17:00 T6 → hết T7; bố mẹ đọc `/parent/week` + thông báo 20:00 T6, L-5)
- Việc phụ huynh: C1/C2 tài khoản cửa hàng extension trước khi đăng; ghép laptop Nguyên nếu có
- Extension: pairing qua content script + `window.postMessage` (không dùng externally_connectable); địa chỉ máy chủ cố định lúc build từ `NEXT_PUBLIC_APP_URL`; `npm run build` tự build extension (prebuild) ra `public/downloads/study-launcher-extension.zip`
- CI: e2e chạy trên Supabase local; log tải về bị chặn, đọc lỗi qua check-run annotations; GraphQL bị chặn — dùng REST (`gh api`)
