# Bàn làm việc của con — Launcher gom bài từ các app (design)

Ngày: 05/12/2026 · Bố mẹ duyệt hướng: 03–05/12/2026 · Bản bấm thử: https://claude.ai/artifact/5ARVWFLnGZAhuwShpWgK1Q

Tài liệu này nối tiếp `2026-11-27-vi-gio-choi-design.md` (Ví giờ chơi). Những gì không nói lại ở đây thì giữ như tài liệu Ví.

## 1. Vì sao làm

Bố mẹ muốn Launcher là **bàn làm việc duy nhất** của con cho học, nghỉ, chơi, ôn tập, ôn thi:

1. Con thấy ngay **app nào đang có bài giao, bao nhiêu bài, hạn khi nào**, bấm là vào làm. Môn nào không có bài thì không hiện ô.
2. Con **kiếm giờ chơi tương ứng với giờ học thật**: có lao động thì có nghỉ ngơi.
3. Bố mẹ theo dõi **học, cảm xúc, khi nào cần hỗ trợ** ở một chỗ.
4. **Số liệu về hoạt động của con phải đúng**, và bố mẹ biết dòng nào chắc chắn, dòng nào con tự khai.

Audit 03/12 cho thấy Launcher chưa làm được 1 và 4: việc hôm nay là 4 mẫu việc bố mẹ tạo tay theo thứ; Launcher không biết gì về English OS (23 bài cô giao đang có); tài khoản English của con khác tài khoản Launcher; giờ học chỉ đo khi con bấm Bắt đầu/Xong ở Launcher.

## 2. Kiến trúc: ba tầng

| Tầng | Là gì | Ai giữ |
|---|---|---|
| **Nguồn bài** | Mỗi app giao bài và tự chấm: English OS (bài cô giao), Gia sư AI Toán (gói bố mẹ giao), Xưởng ôn tập (đợt ôn), Bài trên lớp (ảnh vở), con tự ghi (việc ngoài app) | Mỗi Project giữ app của mình |
| **Hộp bài + Sổ học tập** (Launcher) | Hộp bài: bài đang chờ của từng con, hạn, link vào. Sổ học tập: mọi lần học/làm xong, số phút **đang làm**, kết quả, **nhãn nguồn** | Project C (repo này) |
| **Màn hình** | Bàn làm việc của con (ô theo nguồn, Ví, Nghỉ, Góc bình yên) · Màn bố mẹ (Cần bố mẹ, Nhật ký học) · Tiêu giờ chơi (laptop tự mở, iPad/Boox bố mẹ duyệt 1 chạm) | Project C |

Luồng: app giao bài → Hộp bài → con bấm **Vào làm** (mang theo mã phiên) → làm trong app → app báo về **phút đang làm + kết quả** → Sổ học tập → Ví, Nhật ký, Cần bố mẹ.

Khóa/mở máy, extension, khóa đêm, Luôn chặn, ngân hàng giờ nghỉ, Góc bình yên, Thế giới của An, Truyện của Nguyên **giữ nguyên**.

## 3. Quyết định đã chốt

| Mã | Quyết định | Ngày |
|---|---|---|
| B1 | Một **quy ước nguồn bài** chung (§4). Mỗi app tự giữ "cửa sổ dữ liệu" trong schema của mình cho Launcher đọc (như `tutor.daily_summary` hiện nay); Xưởng (file tĩnh) đi qua bảng của Launcher | 03/12 |
| B2 | **Một con một tài khoản**: gộp tài khoản English của con vào tài khoản Launcher, chuyển bài cũ và lịch sử theo (việc của Project English OS, có sao lưu trước) | 03/12 |
| B3 | **Phút giờ chơi lấy từ kết quả của chính app** khi app tự chấm; bài kiểm tra 5 câu của Launcher chỉ dùng cho nguồn không tự chấm (tự học thêm). Đổi so với Ví V3 | 03/12 |
| B4 | Bài Toán được giao: **bố mẹ giao gói chủ đề trong gia sư AI** (Project gia sư làm màn giao gói) | 05/12 |
| B5 | Hai khu: **"Phải làm hôm nay"** chỉ hiện ô có bài giao; **"Tự học thêm"** luôn có, con chọn môn | 05/12 |
| B6 | Đổi phút **theo bậc như Ví**: ≥20′ +8′, ≥45′ +15′; trần kiếm 60′/ngày, ví 120′; xong việc phải làm +20′ một lần | 05/12 |
| B7 | Bài không tự chấm (bài trên lớp, việc bố mẹ giao tay) **không cộng phút riêng**, chỉ góp vào "xong việc phải làm" | 05/12 |
| B8 | **Bản bấm thử trước**, code giao diện của con **sau thi HK1** | 05/12 |
| N1 | Phút học = **thời gian đang làm**: app báo mỗi phút; quá 5′ không có thao tác thì phút đó không tính | 05/12 |
| N2 | Điểm thi, học thêm ở trung tâm: **con ghi, bố mẹ bấm xác nhận** | 05/12 |
| N3 | Phút **tự khai không cộng vào Ví**, kể cả khi bố mẹ đã xác nhận; chỉ để theo dõi | 05/12 |

## 4. Quy ước nguồn bài (hợp đồng giữa các app)

### 4.1 Bài đang chờ (`WorkItem`)

Mỗi nguồn cho Launcher đọc, theo **id tài khoản Launcher của con**:

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `source` | `english` · `tutor` · `xuong` · `school` | |
| `external_id` | text ≤ 120 | Id của bài trong app nguồn, không đổi |
| `child_id` | uuid | Tài khoản Launcher của con (B2) |
| `title`, `subject` | text | Không chứa tên thật, trường của con |
| `due_on` | date hoặc null | Ngày theo giờ VN |
| `est_minutes` | int hoặc null | Ước tính, dùng làm trần phút (§4.3) |
| `open_url` | đường dẫn | Mở đúng bài; Launcher thêm `?nhiem_vu=<mã phiên>` |
| `status` | `assigned` · `in_progress` · `submitted` · `graded` · `cancelled` | "Xong" do **app** quyết, không do nút con bấm |

### 4.2 Báo cáo học (`report`) → Sổ học tập

| Trường | Ghi chú |
|---|---|
| `source`, `report_key` | `report_key` duy nhất trong nguồn. **Gửi lại cùng khóa thì Launcher bỏ qua** (không cộng hai lần) |
| `work_ref` | `external_id` của bài, hoặc null (tự học) |
| `title`, `subject` | |
| `active_minutes` | 0–180, tính theo §4.3 |
| `result`, `passed` | Chữ ngắn ("Chấm 7/10", "Đã nộp") và đạt/không/không chấm (null) |
| `occurred_at` | Giờ máy chủ của app lúc xong. Báo trễ được nhận trong **48 giờ**; giờ ở tương lai bị từ chối |

### 4.3 Phút đang làm

App gửi một **nhịp** mỗi phút khi trang bài đang mở: `{at, last_input_at}`. Launcher đếm **số phút khác nhau** có nhịp mà `at − last_input_at ≤ 5′`. Trần: `min(180, 2 × est_minutes)` nếu có ước tính, không thì 180. Giờ máy chủ, không tin đồng hồ máy con.

### 4.4 Nhãn nguồn (provenance)

| Nhãn | Khi nào | Vào Ví? |
|---|---|---|
| `app` — App ghi | Máy chủ app nguồn báo | Có, nếu `passed` không phải false |
| `quiz` — Có kiểm tra | Tự học + đạt bài kiểm tra 5 câu | Có |
| `parent` — Bố mẹ xác nhận | Ảnh bài trên lớp, việc bố mẹ giao tay; chờ bố mẹ bấm | Không (B7), góp vào "xong việc phải làm" |
| `self` — Tự khai | Con tự ghi việc ngoài app | Không (N3) |

Sổ học tập **chỉ thêm, không sửa**. Bố mẹ xác nhận/từ chối = thêm một dòng duyệt; dòng duyệt mới nhất thắng.

## 5. Giữ số liệu đúng

| Cơ chế | Ở đâu |
|---|---|
| Giờ máy chủ, phút đang làm (§4.3) | Mỗi app + Launcher |
| Mã phiên `nhiem_vu` khi bấm Vào làm; vào app thẳng vẫn báo theo tài khoản | App + Launcher |
| Khóa chống trùng `(child_id, source, report_key)` | Bảng Sổ học tập |
| Báo trễ ≤ 48 giờ | Launcher khi nhận |
| Sổ chỉ thêm, duyệt là dòng mới | Bảng Sổ học tập |
| **Đối chiếu 21:00**: tổng phút/số bài từng nguồn so với Sổ; lệch → "Cần bố mẹ" | Launcher (cron) |
| **Nguồn im lặng**: bài đã nộp mà 24 giờ không có báo cáo → báo bố mẹ | Launcher |
| **Nhật ký học** cho bố mẹ: mỗi dòng có nhãn nguồn; tổng "app ghi / bố mẹ xác nhận / tự khai" | Màn bố mẹ |

Giới hạn: việc ngoài các app đã nối chỉ có nhãn `parent` hoặc `self`.

## 6. Thay đổi so với tài liệu Ví (27/11)

- V3: bài kiểm tra 5 câu chỉ còn cho **Tự học thêm** (B3). Phiên từ app tự chấm dùng `passed` của app.
- V4 "cửa vào + 2/3 cửa": thay bằng **ô theo nguồn** của Hộp bài (B5). "Xong việc phải làm" = hết bài đến hạn hôm nay trong các ô + bài trên lớp đến hạn.
- V2 lõi ví: phút kiếm đọc từ **Sổ học tập** (dòng `app`/`quiz` đủ điều kiện), không đọc thẳng `task_runs`.
- Giữ nguyên: bậc thưởng, trần, nền +20′, tiêu laptop/iPad/Boox, giờ dừng chơi 23:00, Luôn chặn.

## 7. Lộ trình (mỗi lát 1 PR thẳng vào `main`)

| Lát | Nội dung | Ai | Phụ thuộc | Khi | Vì sao ở vị trí này |
|---|---|---|---|---|---|
| **H0** ✅ | Tài liệu này (#116) + bàn giao `docs/handover/2026-12-05-nguon-bai.md` cho Project English OS, gia sư, Xưởng | C | — | 05/12 | Các Project khác cần quy ước để làm song song; gộp tài khoản (B2) là việc dài nhất, phải bắt đầu sớm nhất |
| **P2** | 2 con thử bản bấm thử, sửa theo góp ý | C + con | — | Trong tuần thi | Kiểm hướng với người dùng thật trước khi viết code giao diện (B8) |
| **H1** ✅ (#117) | **Lõi Sổ học tập**: kiểu dữ liệu, chống trùng, phút đang làm, ô theo nguồn, nhãn nguồn (TS thuần) + bảng `study_log` + `study_log_reviews` (SQL 0032) | C | — | Ngay, không đổi giao diện của con | Mọi phần sau (Ví, Nhật ký, đối chiếu, ô English) đều ghi vào Sổ. Hình dạng Sổ khó đổi về sau, nên chốt và test kỹ trước |
| **H2** | Bàn làm việc của con (giao diện mới, bật bằng cài đặt), đọc bài trên lớp + Xưởng; con tự ghi; Nhật ký học + Cần bố mẹ ở màn bố mẹ | C | H1, P2 | Sau thi | Có giá trị ngay với nguồn sẵn có trong Launcher; giao diện sửa theo góp ý P2 |
| **H3** | Lõi Ví (V2) đọc từ Sổ; tự học thêm + kiểm tra 5 câu (V3 rút gọn) | C | H1, H2 | Sau H2 | Ví cần Sổ đã chạy thật vài ngày để tin số phút |
| **H4** | Nguồn English: view `english.launcher_work_items` + báo cáo/nhịp; Launcher đọc, đối chiếu 21:00 | A làm phía English, C làm phía Launcher | B2 (gộp tài khoản) | Ngay khi A xong B2 | Ô English là mong muốn số 1 của bố mẹ, nhưng không làm được trước khi gộp tài khoản |
| **H5** | Gia sư: màn bố mẹ giao gói + view bài đang chờ + báo cáo | B + C | H1 | HK2 | Gia sư hiện chưa có gói nào được giao; cần màn giao gói trước |
| **H6a** | Xưởng: đồng bộ tiến độ app ôn giữa các máy `GET/POST /api/on-tap/tien-do/<slug>` (SQL 0035, `docs/handover/2026-12-06-tien-do-on-tap.md`) | C | — | Trước 11/12 (bố mẹ chọn 06/12) | Kéo lên trước thi HK1 theo thư Xưởng; không có `passed`, không vào Sổ/Ví |
| **H6** | Xưởng: giao đợt ôn + phiếu kết quả `POST /api/on-tap/phieu` (V5) | E + C | H1 | HK2 | Cần app Xưởng xuất ngân hàng câu và phiếu |
| **H7** | Nguồn im lặng + đối chiếu cho mọi nguồn | C | H4–H6 | Sau khi có ≥ 2 nguồn ngoài | Chỉ có ý nghĩa khi đã có nguồn ngoài báo về |

## 8. Còn mở

- Cách gộp tài khoản English (B2) cụ thể: Project English OS đề xuất, bố mẹ duyệt, có sao lưu và diễn tập khôi phục trước.
- "Xong việc phải làm" khi bài English hạn Thứ Sáu nhưng con làm sớm: tính vào ngày làm (đề xuất) — chốt ở H2.
- Bản thử chưa có giao diện iPad riêng; H2 kiểm trên iPad thật.
