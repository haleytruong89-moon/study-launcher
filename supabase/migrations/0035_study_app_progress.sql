-- 0035_study_app_progress.sql — Đồng bộ tiến độ ôn tập (H6a, parent decision 06/12/2026, letter of
-- Xưởng ôn tập 06/12). A review app at /on-tap/<slug> keeps its progress as an append-only chain of
-- events ({id, ts, ...}); two devices merge by the union on id. The Launcher keeps a copy so a child
-- who studies on the iPad in the afternoon and on the laptop at night sees the same progress.
--
-- study_app_progress: one row per event, per person (a child, or a parent trying an app) and app.
--   Written only by the server (service_role, /api/on-tap/tien-do/<slug>) after it has checked the
--   session and that the person may open the app (same rule as study_apps). Everyone reads own rows;
--   parents read the family. Append-only: an UPDATE raises; no delete grant; rows go only with their
--   family/profile (cascade). Sending the same event again is a no-op (primary key).
--
-- ADDITIVE and idempotent: one new table, its trigger, grants and policies. Nothing is dropped and no
-- existing row is changed. Lock/unlock, free time and the study log (study_log) are untouched.

create table if not exists public.study_app_progress (
  family_id   uuid not null references public.families (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade, -- a child, or a parent trying the app
  slug        text not null,
  event_id    text not null,
  ts          bigint not null,
  ev          jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (profile_id, slug, event_id),
  constraint study_app_progress_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  constraint study_app_progress_event_id_format check (event_id ~ '^[a-z0-9]{1,40}$'),
  constraint study_app_progress_ev_object check (jsonb_typeof(ev) = 'object'),
  constraint study_app_progress_ev_size check (pg_column_size(ev) <= 2048)
);

-- Integrity: the profile belongs to the SAME family as the row (same pattern as 0029 / 0032).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_app_progress_profile_family_fk' and conrelid = 'public.study_app_progress'::regclass) then
    alter table public.study_app_progress add constraint study_app_progress_profile_family_fk
      foreign key (profile_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
end $$;

-- Append-only: an event is never changed, not even by the server.
create or replace function public.study_app_progress_no_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'study_app_progress is append-only' using errcode = 'insufficient_privilege';
end $$;

drop trigger if exists study_app_progress_no_update on public.study_app_progress;
create trigger study_app_progress_no_update before update on public.study_app_progress
  for each row execute function public.study_app_progress_no_update();

alter table public.study_app_progress enable row level security;

revoke all on public.study_app_progress from public, anon, authenticated;
grant select on public.study_app_progress to authenticated;
grant all on public.study_app_progress to service_role;

drop policy if exists own_select on public.study_app_progress;
create policy own_select on public.study_app_progress for select to authenticated
  using (profile_id = auth.uid());

drop policy if exists parent_select_family on public.study_app_progress;
create policy parent_select_family on public.study_app_progress for select to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id());
