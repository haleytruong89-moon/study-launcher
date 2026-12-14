-- 0037_template_date_range.sql — Đợt 3 (parent decision 13/12/2026): a task template can be
-- limited to a date range, e.g. "Ôn thi" with a Xưởng review app from one date to another; after
-- the end date it is no longer scheduled (turns itself off). ADDITIVE and idempotent: two nullable
-- columns (null = no limit, as every existing row) and one check. Inclusive local dates
-- (Asia/Ho_Chi_Minh). Parents write them with their existing task_templates rights (RLS and
-- grants unchanged); children still only SELECT.
alter table public.task_templates
  add column if not exists active_from date,
  add column if not exists active_until date;

alter table public.task_templates drop constraint if exists task_templates_date_range_check;
alter table public.task_templates
  add constraint task_templates_date_range_check
  check (active_from is null or active_until is null or active_from <= active_until);
