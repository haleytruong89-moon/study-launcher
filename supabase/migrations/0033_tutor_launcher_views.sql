-- 0033 Maths tutor → Launcher "bàn làm việc" (handover docs/handover/2026-12-05-nguon-bai.md §2, §4.B).
-- Parent decision 05/12/2026 (gia-su D39): topic packs are Xưởng HTML apps, assigned by the Launcher
-- (source `xuong`). The tutor only GUIDES: the pack's "Hỏi cô" button opens /gia-su/hoi with the pack, the
-- question and its text; the tutor reports each stretch of work with the cô back to the Launcher.
--
-- ADDITIVE and idempotent: 3 nullable columns on tutor.problems + 2 views. No data changed.
--
-- 1. tutor.problems.pack_slug / pack_title / nhiem_vu: the Xưởng pack a problem was opened from (slug and its
--    title as the pack sent them) and the Launcher's run code (?nhiem_vu=) the pack passed on. item_ref (0017)
--    holds the pack's question id.
-- 2. tutor.launcher_work_items: the tutor gives no work of its own → always empty, kept so every app opens the
--    same two windows (columns and types as the handover §2.1).
-- 3. tutor.launcher_reports: one row per stretch of work with the cô, per session and per pack (questions not
--    from a pack form their own row). A stretch ends after 30 min with no action of the child.
--    active_minutes (handover §3, decision N1, rebuilt from saved actions): each action of the child — a
--    message, a photo, a tick on "Bài của em" — counts until the next one, at most 5 min; plus 1 min for the
--    last one; at most 180. Example: actions at 20:00, 20:02, 20:10, 20:11 → 2 + 5 + 1 + 1 = 9 min.
--    passed: true when the child solved at least one problem of the row by herself/himself; else null
--    (never false: saving a hard problem for the teacher must not cost play time).
--    Only stretches that ended (30 min quiet or session closed), from the last 7 days.
-- Both views: service_role only (the Launcher's server); never anon / authenticated.

alter table tutor.problems add column if not exists pack_slug text;
alter table tutor.problems add column if not exists pack_title text;
alter table tutor.problems add column if not exists nhiem_vu text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'problems_pack_slug_format') then
    alter table tutor.problems add constraint problems_pack_slug_format
      check (pack_slug is null or pack_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'problems_pack_title_len') then
    alter table tutor.problems add constraint problems_pack_title_len
      check (pack_title is null or char_length(pack_title) between 1 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'problems_nhiem_vu_format') then
    alter table tutor.problems add constraint problems_nhiem_vu_format
      check (nhiem_vu is null or nhiem_vu ~ '^[A-Za-z0-9_-]{1,120}$');
  end if;
end $$;

create or replace view tutor.launcher_work_items as
select 'tutor'::text as source, null::text as external_id, null::uuid as child_id, null::text as title,
       null::text as subject, null::date as due_on, null::integer as est_minutes, null::text as open_url,
       null::text as status
where false;

create or replace view tutor.launcher_reports as
with ev as (
  select p.child_id, p.session_id, coalesce(p.pack_slug, '') as grp, p.id as problem_id, m.created_at as at
  from tutor.messages m
  join tutor.problems p on p.id = m.problem_id
  where m.role in ('child', 'system') and m.deleted_at is null and p.deleted_at is null
    and m.created_at > now() - interval '7 days'
), w as (
  select ev.*,
         lag(at)  over (partition by child_id, session_id, grp order by at) as prev_at,
         lead(at) over (partition by child_id, session_id, grp order by at) as next_at
  from ev
), c as (
  select w.*,
         sum(case when prev_at is null or at - prev_at > interval '30 minutes' then 1 else 0 end)
           over (partition by child_id, session_id, grp order by at rows unbounded preceding) as stretch,
         case when next_at is null or next_at - at > interval '30 minutes' then 0
              else least(extract(epoch from next_at - at), 300) end as secs
  from w
), s as (
  select child_id, session_id, grp, stretch, min(at) as first_at, max(at) as last_at, sum(secs) as secs,
         array_agg(distinct problem_id) as problem_ids
  from c
  group by child_id, session_id, grp, stretch
), r as (
  select s.*, ss.status as session_status, ss.subject,
         (select count(*) from tutor.problems p where p.id = any (s.problem_ids)) as n,
         (select count(*) from tutor.problems p where p.id = any (s.problem_ids) and p.status = 'self_solved') as solved,
         (select count(*) from tutor.problems p where p.id = any (s.problem_ids) and p.status = 'saved_for_later') as saved,
         (select max(p.pack_title) from tutor.problems p where p.id = any (s.problem_ids)) as pack_title,
         (select p.nhiem_vu from tutor.problems p where p.id = any (s.problem_ids) and p.nhiem_vu is not null
           order by p.created_at desc limit 1) as nhiem_vu
  from s
  join tutor.study_sessions ss on ss.id = s.session_id
)
select 'tutor'::text as source,
       'buoi:' || r.session_id || ':' || coalesce(nullif(r.grp, ''), 'tu-do') || ':'
         || extract(epoch from date_trunc('second', r.first_at))::bigint as report_key,
       r.child_id,
       null::text as work_ref,
       left(case when r.grp <> '' then 'Hỏi cô – ' || coalesce(r.pack_title, r.grp) else 'Hỏi cô bài Toán' end
            || ' (' || r.n || ' bài)', 160) as title,
       case r.subject when 'toan' then 'Toán' when 'anh' then 'Tiếng Anh' when 'van' then 'Ngữ văn'
                      when 'khtn' then 'KHTN' else r.subject end as subject,
       least(180, floor(r.secs / 60)::integer + 1) as active_minutes,
       left('Tự làm xong ' || r.solved || '/' || r.n || ' bài'
            || case when r.saved > 0 then ' · để dành hỏi thầy ' || r.saved else '' end, 120) as result,
       case when r.solved > 0 then true else null end as passed,
       r.last_at as occurred_at,
       r.nhiem_vu
from r
where r.last_at < now() - interval '30 minutes' or r.session_status <> 'active';

revoke all on tutor.launcher_work_items, tutor.launcher_reports from public, anon, authenticated;
grant select on tutor.launcher_work_items, tutor.launcher_reports to service_role;
