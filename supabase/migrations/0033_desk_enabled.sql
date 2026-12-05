-- 0033_desk_enabled.sql — H2a: the family switch for Bàn làm việc (parent decision 05/12/2026:
-- the whole family at once). ADDITIVE and idempotent: one column, off by default. Nothing reads
-- it until H2b; the start page stays as it is. Parents change it with their existing
-- family_settings update rights (RLS unchanged).
alter table public.family_settings
  add column if not exists desk_enabled boolean not null default false;
