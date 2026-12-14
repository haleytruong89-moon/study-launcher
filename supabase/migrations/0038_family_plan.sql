-- 0038_family_plan.sql — Lịch Hôm nay của cả nhà (parent decision 14/12/2026, letter of Xưởng ôn tập
-- 14/12). Xưởng exports an evening plan as a JSON file (shifts 19:30–22:00, one child with a parent,
-- the other on a review app); the parents upload it, the Launcher shows "what now, until when, and
-- what counts as done" for both children. The Launcher never builds the plan itself.
--
-- DISPLAY ONLY: nothing here changes lock/unlock, free time, breaks or the study log.
--
-- plan_child_keys: the short key a file uses for a child ("nguyen", "an", ...) → the child's
--   profile. Set once by the parents at the first import. Keys live in the DB only (public repo).
-- plan_imports: one row per uploaded file (its date range, counts, and the list of common mistakes
--   Xưởng declares, kept for P2). Never changed after insert.
-- plan_patterns: what a file says repeats — `repeat` rows (an online class every Tuesday) and the
--   `week` template (each weekday's shifts, used when no dated item exists for a day). One set per
--   import; the newest import that has a kind wins, older rows stay as history.
-- plan_items: the dated items. (family_id, item_id) is unique: uploading an edited file updates
--   content, time and goal, and NEVER the status, so a "xong" mark survives a re-upload.
--
-- Writes: parents with their own session (RLS), through public.plan_import() so a file is saved in
-- one transaction. A child only reads own items/patterns; a child marking own item done goes
-- through the server (service_role after the session check), as for the child's own schedule.
--
-- ADDITIVE and idempotent: four new tables, one function, grants and policies. Nothing is dropped
-- and no existing row is changed.

create table if not exists public.plan_child_keys (
  family_id   uuid not null references public.families (id) on delete cascade,
  key         text not null,
  child_id    uuid not null references public.profiles (id) on delete cascade,
  updated_at  timestamptz not null default now(),
  primary key (family_id, key),
  constraint plan_child_keys_key_format check (key ~ '^[a-z0-9][a-z0-9_-]{0,23}$')
);

create table if not exists public.plan_imports (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null references public.families (id) on delete cascade,
  source           text not null default 'xuong',
  file_created_at  timestamptz,
  from_date        date not null,
  to_date          date not null,
  item_count       integer not null default 0,
  pattern_count    integer not null default 0,
  mistakes         jsonb not null default '[]'::jsonb,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint plan_imports_range check (from_date <= to_date),
  constraint plan_imports_source_len check (char_length(source) between 1 and 24),
  constraint plan_imports_mistakes_array check (jsonb_typeof(mistakes) = 'array'),
  constraint plan_imports_mistakes_size check (pg_column_size(mistakes) <= 65536)
);
create index if not exists plan_imports_family_idx on public.plan_imports (family_id, created_at desc);

create table if not exists public.plan_patterns (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  import_id    uuid not null references public.plan_imports (id) on delete cascade,
  child_id     uuid not null references public.profiles (id) on delete cascade,
  pattern      text not null,
  pattern_key  text,                         -- the file's id for a `repeat` row
  weekday      smallint not null,            -- 1 = Monday ... 7 = Sunday
  shift        smallint,
  starts       time not null,
  ends         time not null,
  kind         text not null,
  subject      text,
  content      text not null default '',
  goal         jsonb not null default '{}'::jsonb,
  slug         text,
  owner        text not null default 'con',
  can_yield    boolean not null default false,
  valid_from   date,
  valid_until  date,
  created_at   timestamptz not null default now(),
  constraint plan_patterns_pattern check (pattern in ('repeat', 'week')),
  constraint plan_patterns_weekday check (weekday between 1 and 7),
  constraint plan_patterns_shift check (shift is null or shift between 1 and 12),
  constraint plan_patterns_time check (starts < ends),
  constraint plan_patterns_kind check (kind in ('me', 'xuong', 'de', 'gia_su', 'online', 'thi', 'nghi', 'ale')),
  constraint plan_patterns_owner check (owner in ('me', 'con')),
  constraint plan_patterns_subject_len check (subject is null or char_length(subject) <= 40),
  constraint plan_patterns_content_len check (char_length(content) <= 300),
  constraint plan_patterns_goal_object check (jsonb_typeof(goal) = 'object' and pg_column_size(goal) <= 1024),
  constraint plan_patterns_slug_format check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  constraint plan_patterns_key_len check (pattern_key is null or char_length(pattern_key) between 1 and 80),
  constraint plan_patterns_range check (valid_from is null or valid_until is null or valid_from <= valid_until)
);
create index if not exists plan_patterns_import_idx on public.plan_patterns (import_id);
create index if not exists plan_patterns_child_idx on public.plan_patterns (child_id, pattern);

create table if not exists public.plan_items (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  item_id     text not null,
  child_id    uuid not null references public.profiles (id) on delete cascade,
  import_id   uuid references public.plan_imports (id) on delete set null,
  local_date  date not null,
  shift       smallint,
  starts      time not null,
  ends        time not null,
  kind        text not null,
  subject     text,
  content     text not null default '',
  goal        jsonb not null default '{}'::jsonb,
  slug        text,
  owner       text not null default 'con',
  can_yield   boolean not null default false,
  required    boolean not null default true,
  status      text not null default 'chua',
  status_by   uuid references public.profiles (id) on delete set null,
  status_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint plan_items_family_item_key unique (family_id, item_id),
  constraint plan_items_item_id_len check (char_length(item_id) between 1 and 80),
  constraint plan_items_shift check (shift is null or shift between 1 and 12),
  constraint plan_items_time check (starts < ends),
  constraint plan_items_kind check (kind in ('me', 'xuong', 'de', 'gia_su', 'online', 'thi', 'nghi', 'ale')),
  constraint plan_items_owner check (owner in ('me', 'con')),
  constraint plan_items_status check (status in ('chua', 'dang', 'xong', 'doi')),
  constraint plan_items_subject_len check (subject is null or char_length(subject) <= 40),
  constraint plan_items_content_len check (char_length(content) <= 300),
  constraint plan_items_goal_object check (jsonb_typeof(goal) = 'object' and pg_column_size(goal) <= 1024),
  constraint plan_items_slug_format check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,47}$')
);
create index if not exists plan_items_child_date_idx on public.plan_items (child_id, local_date);
create index if not exists plan_items_family_date_idx on public.plan_items (family_id, local_date);

-- Integrity: the child belongs to the SAME family as the row (same pattern as 0025 / 0029 / 0035).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plan_child_keys_child_family_fk' and conrelid = 'public.plan_child_keys'::regclass) then
    alter table public.plan_child_keys add constraint plan_child_keys_child_family_fk
      foreign key (child_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'plan_patterns_child_family_fk' and conrelid = 'public.plan_patterns'::regclass) then
    alter table public.plan_patterns add constraint plan_patterns_child_family_fk
      foreign key (child_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'plan_items_child_family_fk' and conrelid = 'public.plan_items'::regclass) then
    alter table public.plan_items add constraint plan_items_child_family_fk
      foreign key (child_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
end $$;

alter table public.plan_child_keys enable row level security;
alter table public.plan_imports enable row level security;
alter table public.plan_patterns enable row level security;
alter table public.plan_items enable row level security;

revoke all on public.plan_child_keys from public, anon, authenticated;
revoke all on public.plan_imports from public, anon, authenticated;
revoke all on public.plan_patterns from public, anon, authenticated;
revoke all on public.plan_items from public, anon, authenticated;
-- No delete grant: a plan row goes only with its family/child (cascade).
grant select, insert, update on public.plan_child_keys to authenticated;
grant select, insert on public.plan_imports to authenticated;
grant select, insert on public.plan_patterns to authenticated;
grant select, insert, update on public.plan_items to authenticated;
grant all on public.plan_child_keys to service_role;
grant all on public.plan_imports to service_role;
grant all on public.plan_patterns to service_role;
grant all on public.plan_items to service_role;

drop policy if exists parent_all on public.plan_child_keys;
create policy parent_all on public.plan_child_keys for all to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id())
  with check (public.auth_role() = 'parent' and family_id = public.auth_family_id());

drop policy if exists parent_all on public.plan_imports;
create policy parent_all on public.plan_imports for all to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id())
  with check (public.auth_role() = 'parent' and family_id = public.auth_family_id());

drop policy if exists parent_all on public.plan_patterns;
create policy parent_all on public.plan_patterns for all to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id())
  with check (public.auth_role() = 'parent' and family_id = public.auth_family_id());
drop policy if exists child_select_own on public.plan_patterns;
create policy child_select_own on public.plan_patterns for select to authenticated
  using (public.auth_role() = 'child' and child_id = auth.uid());

drop policy if exists parent_all on public.plan_items;
create policy parent_all on public.plan_items for all to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id())
  with check (public.auth_role() = 'parent' and family_id = public.auth_family_id());
drop policy if exists child_select_own on public.plan_items;
create policy child_select_own on public.plan_items for select to authenticated
  using (public.auth_role() = 'child' and child_id = auth.uid());

-- Saves one checked file in ONE transaction. SECURITY INVOKER: it runs as the calling parent, so the
-- policies above still decide (a child or another family gets an RLS error). The server has already
-- validated the file (lib/plan/file.ts) and mapped child keys to profile ids.
--   p_meta:     {source, file_created_at, from_date, to_date, mistakes[]}
--   p_patterns: [{child_id, pattern, pattern_key, weekday, shift, starts, ends, kind, subject, content,
--                 goal, slug, owner, can_yield, valid_from, valid_until}]
--   p_items:    [{item_id, child_id, local_date, shift, starts, ends, kind, subject, content, goal, slug,
--                 owner, can_yield, required}]
-- Returns {import_id, inserted, updated}. An existing item keeps its status (and who set it).
create or replace function public.plan_import(p_meta jsonb, p_patterns jsonb, p_items jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_family uuid := public.auth_family_id();
  v_import uuid;
  v_inserted integer := 0;
  v_total integer := 0;
begin
  if public.auth_role() is distinct from 'parent' then
    raise exception 'only a parent can import a plan' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_patterns) <> 'array' or jsonb_typeof(p_items) <> 'array' then
    raise exception 'patterns and items must be arrays' using errcode = 'invalid_parameter_value';
  end if;

  insert into public.plan_imports (family_id, source, file_created_at, from_date, to_date, item_count, pattern_count, mistakes, created_by)
  values (
    v_family,
    coalesce(p_meta->>'source', 'xuong'),
    (p_meta->>'file_created_at')::timestamptz,
    (p_meta->>'from_date')::date,
    (p_meta->>'to_date')::date,
    jsonb_array_length(p_items),
    jsonb_array_length(p_patterns),
    coalesce(p_meta->'mistakes', '[]'::jsonb),
    auth.uid()
  )
  returning id into v_import;

  insert into public.plan_patterns (family_id, import_id, child_id, pattern, pattern_key, weekday, shift, starts, ends,
                                    kind, subject, content, goal, slug, owner, can_yield, valid_from, valid_until)
  select v_family, v_import, (p->>'child_id')::uuid, p->>'pattern', p->>'pattern_key', (p->>'weekday')::smallint,
         (p->>'shift')::smallint, (p->>'starts')::time, (p->>'ends')::time, p->>'kind', p->>'subject',
         coalesce(p->>'content', ''), coalesce(p->'goal', '{}'::jsonb), p->>'slug', coalesce(p->>'owner', 'con'),
         coalesce((p->>'can_yield')::boolean, false), (p->>'valid_from')::date, (p->>'valid_until')::date
  from jsonb_array_elements(p_patterns) as p;

  with up as (
    insert into public.plan_items as t (family_id, item_id, child_id, import_id, local_date, shift, starts, ends, kind,
                                        subject, content, goal, slug, owner, can_yield, required)
    select v_family, i->>'item_id', (i->>'child_id')::uuid, v_import, (i->>'local_date')::date, (i->>'shift')::smallint,
           (i->>'starts')::time, (i->>'ends')::time, i->>'kind', i->>'subject', coalesce(i->>'content', ''),
           coalesce(i->'goal', '{}'::jsonb), i->>'slug', coalesce(i->>'owner', 'con'),
           coalesce((i->>'can_yield')::boolean, false), coalesce((i->>'required')::boolean, true)
    from jsonb_array_elements(p_items) as i
    on conflict (family_id, item_id) do update set
      child_id = excluded.child_id, import_id = excluded.import_id, local_date = excluded.local_date,
      shift = excluded.shift, starts = excluded.starts, ends = excluded.ends, kind = excluded.kind,
      subject = excluded.subject, content = excluded.content, goal = excluded.goal, slug = excluded.slug,
      owner = excluded.owner, can_yield = excluded.can_yield, required = excluded.required, updated_at = now()
    returning (xmax = 0) as is_new
  )
  select count(*) filter (where is_new), count(*) into v_inserted, v_total from up;

  return jsonb_build_object('import_id', v_import, 'inserted', v_inserted, 'updated', v_total - v_inserted);
end $$;

revoke all on function public.plan_import(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.plan_import(jsonb, jsonb, jsonb) to authenticated, service_role;
