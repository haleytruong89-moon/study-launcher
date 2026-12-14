-- 0038 Lịch "Hôm nay của cả nhà" (P1, bố mẹ chọn 14/12/2026: khối trong màn có sẵn, không màn riêng).
-- A plan file (JSON exported by Xưởng, uploaded by a parent) becomes dated items per child; the
-- parent's home and the child's Hôm nay show them beside the tutor sessions and homework that the
-- Launcher already has. DISPLAY ONLY: nothing here changes lock / unlock, breaks or free time.
-- Additive and idempotent. Browsers only SELECT (parent: family, child: own rows); every write goes
-- through a server route with service_role after its own checks (same pattern as 0025 / 0035).

create table if not exists public.family_plan_files (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families (id) on delete cascade,
  uploaded_by   uuid references public.profiles (id) on delete set null,
  tu_ngay       date not null,
  den_ngay      date not null,
  tao_luc       timestamptz,
  -- {"<key in the file>": "<child profile id>"}: chosen by the parent at upload, reused next time.
  child_keys    jsonb not null default '{}'::jsonb,
  -- lap_lai / mau_tuan / loi of the file, child keys already resolved to profile ids.
  recurring     jsonb not null default '[]'::jsonb,
  week_template jsonb not null default '[]'::jsonb,
  errors        jsonb not null default '[]'::jsonb,
  item_count    integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint family_plan_files_range check (den_ngay >= tu_ngay),
  constraint family_plan_files_keys_obj check (jsonb_typeof(child_keys) = 'object'),
  constraint family_plan_files_arrays check (
    jsonb_typeof(recurring) = 'array' and jsonb_typeof(week_template) = 'array' and jsonb_typeof(errors) = 'array'),
  constraint family_plan_files_size check (pg_column_size(recurring) + pg_column_size(week_template) + pg_column_size(errors) <= 262144)
);
create index if not exists family_plan_files_family_idx on public.family_plan_files (family_id, created_at desc);

create table if not exists public.family_plan_items (
  family_id      uuid not null references public.families (id) on delete cascade,
  item_id        text not null,
  child_id       uuid not null references public.profiles (id) on delete cascade,
  file_id        uuid references public.family_plan_files (id) on delete set null,
  ngay           date not null,
  bat_dau        text not null,
  ket_thuc       text not null,
  ca             smallint,
  loai           text not null,
  mon            text,
  noi_dung       text not null default '',
  dich           jsonb not null default '{}'::jsonb,
  slug           text,
  phu_trach      text not null default 'con',
  bat_buoc       boolean not null default true,
  co_the_nhuong  boolean not null default false,
  -- chua = chưa làm, dang = đang làm, xong, doi = dời sang hôm sau (a copy is made), bo = bỏ.
  trang_thai     text not null default 'chua',
  status_by      uuid references public.profiles (id) on delete set null,
  status_at      timestamptz,
  -- Set on the copy that a "dời" creates: the item it came from (shown as "từ hôm qua").
  carried_from   text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (family_id, item_id),
  constraint family_plan_items_id check (item_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:~>-]{0,119}$'),
  constraint family_plan_items_time check (bat_dau ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ket_thuc ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  constraint family_plan_items_loai check (loai in ('me', 'xuong', 'de', 'gia_su', 'online', 'thi', 'nghi', 'ale')),
  constraint family_plan_items_phu_trach check (phu_trach in ('me', 'con')),
  constraint family_plan_items_status check (trang_thai in ('chua', 'dang', 'xong', 'doi', 'bo')),
  constraint family_plan_items_text check (char_length(noi_dung) <= 300 and (mon is null or char_length(mon) <= 30)),
  constraint family_plan_items_dich check (jsonb_typeof(dich) = 'object' and pg_column_size(dich) <= 2048),
  constraint family_plan_items_slug check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,47}$')
);
create index if not exists family_plan_items_day_idx on public.family_plan_items (family_id, ngay);
create index if not exists family_plan_items_child_day_idx on public.family_plan_items (child_id, ngay);

-- The child belongs to the SAME family as the row (same pattern as 0025).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'family_plan_items_child_family_fk' and conrelid = 'public.family_plan_items'::regclass) then
    alter table public.family_plan_items add constraint family_plan_items_child_family_fk
      foreign key (child_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
end $$;

alter table public.family_plan_files enable row level security;
alter table public.family_plan_items enable row level security;

revoke all on public.family_plan_files from public, anon, authenticated;
revoke all on public.family_plan_items from public, anon, authenticated;
grant select on public.family_plan_files to authenticated;
grant select on public.family_plan_items to authenticated;
grant all on public.family_plan_files to service_role;
grant all on public.family_plan_items to service_role;

-- Files hold both children's template rows: parents only (the child's screen is built by the server).
drop policy if exists parent_select on public.family_plan_files;
create policy parent_select on public.family_plan_files for select to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id());

drop policy if exists parent_select on public.family_plan_items;
create policy parent_select on public.family_plan_items for select to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id());
drop policy if exists child_select_own on public.family_plan_items;
create policy child_select_own on public.family_plan_items for select to authenticated
  using (public.auth_role() = 'child' and child_id = auth.uid());
