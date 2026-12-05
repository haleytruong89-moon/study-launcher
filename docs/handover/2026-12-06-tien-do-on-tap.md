# Đồng bộ tiến độ ôn tập (H6a) — trả lời Xưởng ôn tập

Trả lời thư của Xưởng ngày 06/12/2026 (qua bố mẹ). Launcher giữ một bản sao tiến độ của mỗi app ôn,
theo từng người (con, hoặc bố mẹ khi thử app), để con học trên iPad buổi chiều và trên máy tính buổi tối
mà vẫn thấy cùng một tiến độ.

## 1. Đường gọi

Chỉ dùng được **từ trang app** ở `https://<Launcher>/on-tap/<slug>` (cùng địa chỉ, cookie phiên Launcher).
CSP của trang: `connect-src https://<Launcher>/api/on-tap/tien-do/` — mọi API khác của Launcher bị chặn.

| Gọi | Gửi | Nhận |
|---|---|---|
| `GET /api/on-tap/tien-do/<slug>` | — | `200 {"slug":"hk1-toan-9","events":[{...}]}` — sự kiện **của chính người đang đăng nhập**, đúng như app đã gửi, sắp theo `ts` rồi `id`. Chưa có gì: `events: []` |
| `POST /api/on-tap/tien-do/<slug>` | `Content-Type: application/json`, `{"events":[...]}` | `200 {"nhan": 3, "moi": 1, "bo": 0}`: số sự kiện hợp lệ đã nhận, số mới lưu, số bị bỏ vì sai |

Ví dụ phản hồi GET:

```json
{"slug":"hk1-toan-9","events":[{"id":"a1","ts":1765000000000,"kind":"answer","q":"c3","ok":true},{"id":"b2","ts":1765000004000,"kind":"answer","q":"c4","ok":false}]}
```

## 2. Luật

- Sự kiện hợp lệ: object, `id` khớp `^[a-z0-9]{1,40}$`, `ts` là số nguyên ms từ **01/01/2025** tới **giờ máy chủ + 24 giờ**, JSON của sự kiện ≤ **2 KB** (UTF-8). Sai thì bỏ riêng sự kiện đó (đếm vào `bo`).
- Mỗi lần gửi: ≤ **500** sự kiện và ≤ **256 KB**; quá thì `413`, chia nhỏ rồi gửi lại.
- Gửi lại cùng `id` không sao (không ghi đè, không đếm vào `moi`). Cùng `id` hai lần trong một lô: giữ cái đầu.
- Trần an toàn: **5.000** sự kiện mỗi người mỗi app; vượt thì `429`.
- Lỗi: `401` chưa đăng nhập · `404` slug không mở được (đã tắt, không giao cho con, không có) · `403` gửi từ trang khác · `415` không phải JSON · `400` thân không có mảng `events` · `500` máy chủ lỗi (gửi lại sau).
- Mọi phản hồi: `Cache-Control: private, no-store`.

## 3. Không thuộc lát này

- Không có `passed`, không ghi vào Sổ học tập, không cộng Ví/giờ tự do, không đổi luật khóa/mở.
- Phiếu kết quả và nhiệm vụ (`?nhiem_vu=`, H6) theo lộ trình cũ (HK2).
- Trên **link preview** của PR, app không đồng bộ được (CSP chỉ mở địa chỉ chính thức). Thử trên production.
