-- 0032_study_log.sql — Sổ học tập (H1, docs/superpowers/specs/2026-12-05-ban-lam-viec-design.md §4–§5).
--
-- Every finished piece of study, with the minutes the child was really working, the result and who
-- vouches for it (provenance: app, quiz, parent, self). Nothing reads it yet: the desk (H2) and the
-- wallet (H3) will. ADDITIVE and idempotent; one transaction.
--   1. study_log: written only by the server (service_role); the child reads own lines, parents read
--      the family. Append-only: an UPDATE raises; rows go only with their family/child (cascade).
--      A source report counts once: unique (child_id, source, report_key).
--   2. study_log_reviews: a parent confirms or rejects a line; the latest review wins (lib/desk/provenance.ts).
--      Parents insert for their own family; no update/delete; children read reviews of their own lines.

-- 1. study_log ---------------------------------------------------------------------------------
create table if not exists public.study_log (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families (id) on delete cascade,
  child_id        uuid not null references public.profiles (id) on delete cascade,
  source          text not null check (source in ('english', 'tutor', 'xuong', 'school', 'self', 'parent')),
  report_key      text not null check (char_length(report_key) between 1 and 120),
  work_ref        text check (work_ref is null or char_length(work_ref) between 1 and 120),
  title           text not null check (char_length(btrim(title)) between 1 and 160),
  subject         text check (subject is null or char_length(subject) between 1 and 40),
  active_minutes  integer not null default 0 check (active_minutes between 0 and 180),
  result          text check (result is null or char_length(result) <= 120),
  passed          boolean,
  provenance      text not null check (provenance in ('app', 'quiz', 'parent', 'self')),
  local_date      date not null,
  occurred_at     timestamptz not null,
  created_at      timestamptz not null default now(),
  constraint study_log_report_once unique (child_id, source, report_key),
  constraint study_log_id_family_key unique (id, family_id)
);
create index if not exists study_log_child_date_idx on public.study_log (child_id, local_date);

-- Integrity: the child belongs to the SAME family as the line (same pattern as 0025 / 0026 / 0029).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_log_child_family_fk' and conrelid = 'public.study_log'::regclass) then
    alter table public.study_log add constraint study_log_child_family_fk
      foreign key (child_id, family_id) references public.profiles (id, family_id) on delete cascade;
  end if;
end $$;

-- Append-only: a line is never changed, not even by the server. A correction is a review (2.).
create or replace function public.study_log_no_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'study_log is append-only' using errcode = 'insufficient_privilege';
end $$;

drop trigger if exists study_log_no_update on public.study_log;
create trigger study_log_no_update before update on public.study_log
  for each row execute function public.study_log_no_update();

alter table public.study_log enable row level security;

revoke all on public.study_log from public, anon, authenticated;
grant select on public.study_log to authenticated;
grant all on public.study_log to service_role;

drop policy if exists parent_select_family on public.study_log;
create policy parent_select_family on public.study_log for select to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id());

drop policy if exists child_select_own on public.study_log;
create policy child_select_own on public.study_log for select to authenticated
  using (public.auth_role() = 'child' and child_id = auth.uid());

-- 2. study_log_reviews -------------------------------------------------------------------------
create table if not exists public.study_log_reviews (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  log_id      uuid not null,
  decision    text not null check (decision in ('confirmed', 'rejected')),
  note        text check (note is null or char_length(note) <= 200),
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists study_log_reviews_log_idx on public.study_log_reviews (log_id);

-- Integrity: a review belongs to the same family as its line.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_log_reviews_log_family_fk' and conrelid = 'public.study_log_reviews'::regclass) then
    alter table public.study_log_reviews add constraint study_log_reviews_log_family_fk
      foreign key (log_id, family_id) references public.study_log (id, family_id) on delete cascade;
  end if;
end $$;

alter table public.study_log_reviews enable row level security;

revoke all on public.study_log_reviews from public, anon, authenticated;
grant select, insert on public.study_log_reviews to authenticated;
grant all on public.study_log_reviews to service_role;

drop policy if exists parent_select_family on public.study_log_reviews;
create policy parent_select_family on public.study_log_reviews for select to authenticated
  using (public.auth_role() = 'parent' and family_id = public.auth_family_id());

drop policy if exists parent_insert_family on public.study_log_reviews;
create policy parent_insert_family on public.study_log_reviews for insert to authenticated
  with check (public.auth_role() = 'parent' and family_id = public.auth_family_id() and created_by = auth.uid());

drop policy if exists child_select_own on public.study_log_reviews;
create policy child_select_own on public.study_log_reviews for select to authenticated
  using (
    public.auth_role() = 'child'
    and exists (select 1 from public.study_log l where l.id = log_id and l.child_id = auth.uid())
  );
