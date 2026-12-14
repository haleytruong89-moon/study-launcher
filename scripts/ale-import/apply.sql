-- ALE catalog importer, step 2 of 2: apply a plan made by ale_import.py in ONE transaction (ALE-DEV-04).
--
--   psql "$DB_URL" -X -v ON_ERROR_STOP=1 -v family=<uuid> -v batch_key=<from plan.json> \
--        -v lock_sha=<from plan.json> -f scripts/ale-import/apply.sql < /private/ale-plan/plan.jsonl
--
-- Rules (handover docs/02 step 3, docs/06): advisory lock per family; a row whose key already exists
-- with the SAME content is a no-op; the same key with DIFFERENT content stops everything (rollback);
-- new rows are inserted as Review. Nothing else is touched: no users, enrollments, grades, publishing.
-- Any error rolls the whole batch back. Run first on a throwaway database, then preview, and on
-- production only with the parent's approval.

\set ON_ERROR_STOP on
begin;
set local lock_timeout = '15s';
select set_config('ale.family', :'family', true), set_config('ale.batch_key', :'batch_key', true),
       set_config('ale.lock_sha', :'lock_sha', true);
select pg_advisory_xact_lock(hashtextextended('ale-import:' || current_setting('ale.family'), 0));

create temp table ale_raw (line text) on commit drop;
-- The plan arrives on psql's standard input (see usage): one JSON object per line.
\copy ale_raw (line) from pstdin with (format csv, quote e'\x01', delimiter e'\x02')
create temp table ale_plan on commit drop as
  select (line::jsonb) ->> 't' as t, (line::jsonb) -> 'r' as r from ale_raw;

do $$
declare
  fam uuid := current_setting('ale.family')::uuid;
  bkey text := current_setting('ale.batch_key');
  existed boolean;
  bid uuid;
  tbl text;
  pk text[];
  cols text[];
  join_cond text;
  ex text := '{created_at,import_batch_id,catalog_status,reviewed_by,reviewed_at,published_at,retired_at}';
  n_plan bigint;
  n_conflict bigint;
  n_new bigint;
  total_new bigint := 0;
  counts jsonb := '{}';
  example text;
begin
  if not exists (select 1 from public.families where id = fam) then
    raise exception 'ALE IMPORT: family % does not exist in this database', fam;
  end if;
  if exists (select 1 from ale_plan where (r ->> 'family_id')::uuid is distinct from fam) then
    raise exception 'ALE IMPORT: the plan was made for another family';
  end if;
  if (select count(*) from ale_plan) = 0 then
    raise exception 'ALE IMPORT: empty plan';
  end if;

  select exists (select 1 from ale.import_batches where family_id = fam and batch_key = bkey) into existed;
  select jsonb_object_agg(t, n) into counts from (select t, count(*) n from ale_plan group by t) x;
  insert into ale.import_batches (family_id, batch_key, package_name, source_lock_sha256, counts)
    values (fam, bkey, 'ALE_Unified_Master_Developer_Handover_v0.2', current_setting('ale.lock_sha'), counts)
    on conflict (family_id, batch_key) do nothing;
  select id into bid from ale.import_batches where family_id = fam and batch_key = bkey;

  foreach tbl in array array['subject_packs', 'programs', 'skills', 'skill_prerequisites', 'question_versions',
                             'question_private', 'question_skills', 'rubric_criteria', 'assessment_forms',
                             'form_items', 'catalog_objects'] loop
    select count(*) into n_plan from ale_plan where t = tbl;
    continue when n_plan = 0;

    select array_agg(a.attname order by k.ord) into pk
      from pg_index i
      cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
     where i.indrelid = format('ale.%I', tbl)::regclass and i.indisprimary;
    select string_agg(format('t.%1$I = s.%1$I', c), ' and ') into join_cond from unnest(pk) c;

    -- Columns the plan carries for this table (+ the batch where the table has one).
    select array_agg(a.attname order by a.attnum) into cols
      from pg_attribute a
     where a.attrelid = format('ale.%I', tbl)::regclass and a.attnum > 0 and not a.attisdropped
       and (a.attname in (select jsonb_object_keys(r) from ale_plan where t = tbl limit 200)
            or a.attname = 'import_batch_id');

    execute format(
      'create temp table ale_stage on commit drop as
         select s.* from ale_plan p,
           lateral jsonb_populate_record(null::ale.%1$I, p.r || jsonb_build_object(''import_batch_id'', %2$L::uuid)) s
         where p.t = %3$L', tbl, bid, tbl);

    -- Same key, different content -> stop.
    execute format(
      'select count(*), min(%4$s) from ale_stage s join ale.%1$I t on %2$s
        where (to_jsonb(t) - %3$L::text[]) is distinct from (to_jsonb(s) - %3$L::text[])',
      tbl, join_cond, ex, format('s.%I::text', pk[array_length(pk, 1)])) into n_conflict, example;
    if n_conflict > 0 then
      raise exception 'ALE IMPORT CONFLICT: % row(s) of ale.% already exist with different content (first key %). Nothing was imported.',
        n_conflict, tbl, example;
    end if;

    execute format(
      'insert into ale.%1$I (%2$s) select %2$s from ale_stage s where not exists (select 1 from ale.%1$I t where %3$s)',
      tbl, (select string_agg(format('%I', c), ', ') from unnest(cols) c), join_cond);
    get diagnostics n_new = row_count;
    drop table ale_stage;

    raise notice 'ale.%: % in plan, % inserted, % already identical (no-op)', tbl, n_plan, n_new, n_plan - n_new;
    total_new := total_new + n_new;
  end loop;

  if existed and total_new > 0 then
    raise exception 'ALE IMPORT: batch % was already applied but % new rows appeared; stopping', bkey, total_new;
  end if;
  raise notice 'ALE IMPORT OK: batch % (%), % new rows', bkey, case when existed then 'replay, no-op' else 'new' end, total_new;
end $$;

commit;
