# ALE catalog importer (ALE-DEV-04)

Nạp **kho nội dung** của gói ALE (1.693 câu, 252 kỹ năng…) vào schema `ale` (SQL 0036). Repo này **công khai**: gói, kế hoạch nạp và mọi nội dung chỉ nằm ở thư mục riêng tư ngoài repo.

1. Lập kế hoạch (không kết nối database; kiểm 2.170 tệp theo `MANIFEST.sha256`):
   ```bash
   python3 -I scripts/ale-import/ale_import.py --pack /private/ALE_Unified_Master_Developer_Handover_v0.2 \
     --family <families.id> --out /private/ale-plan
   ```
   Ra `plan.jsonl` (dữ liệu) và `plan.json` (batch_key, số dòng). Script từ chối ghi vào trong repo.
2. Nạp trong **một transaction** (khóa theo gia đình; trùng hệt = bỏ qua; cùng khóa khác nội dung = dừng, không giữ gì):
   ```bash
   psql "$DB_URL" -X -v ON_ERROR_STOP=1 -v family=<uuid> -v batch_key=<plan.json> -v lock_sha=<plan.json> \
     -f scripts/ale-import/apply.sql < /private/ale-plan/plan.jsonl
   ```
3. Thứ tự: Postgres tạm → Supabase preview → production **chỉ khi bố mẹ duyệt**. Mọi câu vào ở trạng thái `review`; không tạo người dùng, ghi danh, điểm, không publish.

Hoàn tác trước khi có dữ liệu học: không xóa được từng dòng (append-only). Cần làm lại thì một migration mới bỏ schema `ale` (bố mẹ duyệt) rồi chạy lại 0036 + nạp lại.

Test: `scripts/ale-import/test-import.sh` (gói giả, chạy trong `scripts/test-db.sh`).
