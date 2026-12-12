-- Test for schema `ale` (0036_ale_catalog.sql). Runs after rls_test.sql in the same throwaway
-- database (reuses its families and profiles). Synthetic catalog rows only. Prints "ALE OK" at the end.

\set ON_ERROR_STOP on
reset role;

create schema if not exists test_helpers;
grant usage on schema test_helpers to public;
create or replace function test_helpers.expect_count(label text, actual bigint, expected bigint) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;
grant execute on function test_helpers.expect_count(text, bigint, bigint) to public;

-- Runs a statement that MUST fail with the given SQLSTATE class prefix (e.g. '42501', '23').
create or replace function test_helpers.expect_error(label text, stmt text, state_prefix text) returns void
language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if left(sqlstate, length(state_prefix)) = state_prefix then
      raise notice 'ok: %', label;
      return;
    end if;
    raise exception 'FAIL: % (expected SQLSTATE %*, got %: %)', label, state_prefix, sqlstate, sqlerrm;
  end;
  raise exception 'FAIL: % (statement succeeded)', label;
end $$;
grant execute on function test_helpers.expect_error(text, text, text) to public;

-- Fixtures as service_role (the importer's role) ---------------------------------------------------
set role service_role;

insert into ale.import_batches (id, family_id, batch_key, package_name, source_lock_sha256, counts) values
  ('a1e00000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', repeat('a', 64), 'TEST', repeat('b', 64), '{}'),
  ('a1e00000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000b', repeat('a', 64), 'TEST', repeat('b', 64), '{}')
on conflict do nothing;

insert into ale.subject_packs (family_id, subject_pack, grade, title, sha256, payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'MATH-G09', 9, 'Toán 9', repeat('1', 64), '{}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'LIT-G09', 9, 'Văn 9', repeat('2', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.programs (family_id, program_id, subject_pack, status, sha256, payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'M9-HK1-2026', 'MATH-G09', 'Review', repeat('3', 64), '{}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'V9-TS10-2027', 'LIT-G09', 'Review', repeat('4', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.skills (family_id, skill_id, subject_pack, name, sha256, payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'ALG-ID', 'MATH-G09', 'Hằng đẳng thức', repeat('5', 64), '{}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'ALG-SIM', 'MATH-G09', 'Thu gọn', repeat('6', 64), '{}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'V9-READ-01', 'LIT-G09', 'Đọc hiểu', repeat('7', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.skill_prerequisites (family_id, subject_pack, skill_id, prerequisite_id, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'MATH-G09', 'ALG-SIM', 'ALG-ID', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.question_versions (family_id, version_id, question_id, subject_pack, program_id, package, mode, max_score,
  rubric_snapshot_id, source_hash_profile, source_sha256, normalized_sha256, source_gate, hold_refs, student_payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'Q1-v01', 'Q1', 'MATH-G09', 'M9-HK1-2026', 'T', 'independent', 100, 'Q1-v01::rubric',
   'sorted-utf8-compact-v1', repeat('8', 64), repeat('9', 64), 'REVIEW_REQUIRED', '{}', '{"prompt":"x"}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'Q2-v01', 'Q2', 'MATH-G09', 'M9-HK1-2026', 'T', 'independent', 100, 'Q2-v01::rubric',
   'sorted-utf8-compact-v1', repeat('8', 64), repeat('9', 64), 'SOURCE_REVIEW_REQUIRED', '{D4-B9}', '{"prompt":"y"}', 'a1e00000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', 'L1-v01', 'L1', 'LIT-G09', 'V9-TS10-2027', 'T', 'independent', 100, 'L1-v01::rubric',
   'sorted-utf8-compact-v1', repeat('8', 64), repeat('9', 64), 'REVIEW_REQUIRED', '{}', '{"prompt":"z"}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.question_private (family_id, version_id, envelope) values
  ('10000000-0000-0000-0000-00000000000a', 'Q1-v01', '{"record":{"private":{"answer":"SECRET"}}}')
on conflict do nothing;
insert into ale.question_skills (family_id, version_id, skill_id, subject_pack) values
  ('10000000-0000-0000-0000-00000000000a', 'Q1-v01', 'ALG-ID', 'MATH-G09')
on conflict do nothing;
insert into ale.rubric_criteria (family_id, version_id, criterion_id, rubric_snapshot_id, label, max_score, sha256, payload) values
  ('10000000-0000-0000-0000-00000000000a', 'Q1-v01', 'R1', 'Q1-v01::rubric', 'Đúng', 100, repeat('c', 64), '{}')
on conflict do nothing;
insert into ale.assessment_forms (family_id, form_version_id, form_id, program_id, item_count, payload_sha256, payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'F1::v0.1', 'F1', 'M9-HK1-2026', 1, repeat('d', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into ale.form_items (family_id, form_version_id, ordinal, version_id, program_id) values
  ('10000000-0000-0000-0000-00000000000a', 'F1::v0.1', 1, 'Q1-v01', 'M9-HK1-2026')
on conflict do nothing;
insert into ale.catalog_objects (family_id, kind, object_id, sha256, payload, import_batch_id) values
  ('10000000-0000-0000-0000-00000000000a', 'passage', 'P1', repeat('e', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')
on conflict do nothing;

select test_helpers.expect_count('ale: service_role reads the catalog', (select count(*) from ale.question_versions), 3);

-- Scope: composite keys keep links inside one subject / program / family --------------------------
select test_helpers.expect_error('ale: question skill from another subject rejected',
  $s$insert into ale.question_skills values ('10000000-0000-0000-0000-00000000000a', 'L1-v01', 'ALG-ID', 'LIT-G09')$s$, '23');
select test_helpers.expect_error('ale: form item from another program rejected',
  $s$insert into ale.form_items values ('10000000-0000-0000-0000-00000000000a', 'F1::v0.1', 2, 'L1-v01', 'V9-TS10-2027')$s$, '23');
select test_helpers.expect_error('ale: prerequisite across subjects rejected',
  $s$insert into ale.skill_prerequisites values ('10000000-0000-0000-0000-00000000000a', 'LIT-G09', 'V9-READ-01', 'ALG-ID', 'a1e00000-0000-0000-0000-000000000001')$s$, '23');
select test_helpers.expect_error('ale: question of another family''s program rejected',
  $s$insert into ale.question_versions (family_id, version_id, question_id, subject_pack, program_id, package, mode, max_score,
     rubric_snapshot_id, source_hash_profile, source_sha256, normalized_sha256, source_gate, student_payload, import_batch_id)
     values ('10000000-0000-0000-0000-00000000000b', 'Q1-v01', 'Q1', 'MATH-G09', 'M9-HK1-2026', 'T', 'independent', 100, 'r',
     'p', repeat('8', 64), repeat('9', 64), 'REVIEW_REQUIRED', '{}', 'a1e00000-0000-0000-0000-000000000002')$s$, '23');
select test_helpers.expect_error('ale: batch of another family rejected',
  $s$insert into ale.catalog_objects values ('10000000-0000-0000-0000-00000000000a', 'passage', 'P2', repeat('e', 64), '{}', 'a1e00000-0000-0000-0000-000000000002')$s$, '23');
select test_helpers.expect_error('ale: same id imported twice rejected (no silent overwrite)',
  $s$insert into ale.catalog_objects values ('10000000-0000-0000-0000-00000000000a', 'passage', 'P1', repeat('f', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')$s$, '23');

-- Append-only ----------------------------------------------------------------------------------------
select test_helpers.expect_error('ale: question content cannot change',
  $s$update ale.question_versions set normalized_sha256 = repeat('0', 64) where version_id = 'Q1-v01'$s$, '23');
select test_helpers.expect_error('ale: answer key envelope cannot change',
  $s$update ale.question_private set envelope = '{}' where version_id = 'Q1-v01'$s$, '23');
select test_helpers.expect_error('ale: question cannot be deleted',
  $s$delete from ale.question_versions where version_id = 'Q1-v01'$s$, '42501');
select test_helpers.expect_error('ale: service_role has no truncate either',
  $s$truncate ale.catalog_objects$s$, '42501');
reset role;
select test_helpers.expect_error('ale: even the database owner cannot delete catalog rows (trigger)',
  $s$delete from ale.catalog_objects$s$, '23');
select test_helpers.expect_error('ale: even the database owner cannot truncate (trigger)',
  $s$truncate ale.question_skills$s$, '23');
set role service_role;

-- Lifecycle --------------------------------------------------------------------------------------------
select test_helpers.expect_error('ale: review -> published skipped approval',
  $s$update ale.question_versions set catalog_status = 'published' where version_id = 'Q1-v01'$s$, '23');
select test_helpers.expect_error('ale: approval needs a reviewer',
  $s$update ale.question_versions set catalog_status = 'approved' where version_id = 'Q1-v01'$s$, '23');
update ale.question_versions set catalog_status = 'approved', reviewed_by = '00000000-0000-0000-0000-0000000000a1' where version_id = 'Q1-v01';
update ale.question_versions set catalog_status = 'published' where version_id = 'Q1-v01';
select test_helpers.expect_count('ale: approved then published, with stamps',
  (select count(*) from ale.question_versions where version_id = 'Q1-v01' and catalog_status = 'published'
     and reviewed_at is not null and published_at is not null), 1);
select test_helpers.expect_error('ale: published cannot go back to review',
  $s$update ale.question_versions set catalog_status = 'review' where version_id = 'Q1-v01'$s$, '23');
update ale.question_versions set catalog_status = 'approved', reviewed_by = '00000000-0000-0000-0000-0000000000a1' where version_id = 'Q2-v01';
select test_helpers.expect_error('ale: question with an open source hold cannot be published',
  $s$update ale.question_versions set catalog_status = 'published' where version_id = 'Q2-v01'$s$, '23');
update ale.question_versions set catalog_status = 'retired' where version_id = 'Q2-v01';
select test_helpers.expect_count('ale: retired keeps the row', (select count(*) from ale.question_versions where version_id = 'Q2-v01' and retired_at is not null), 1);

-- Browsers see nothing ----------------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_error('ale: child cannot read questions', $s$select count(*) from ale.question_versions$s$, '42501');
select test_helpers.expect_error('ale: child cannot read answer keys', $s$select count(*) from ale.question_private$s$, '42501');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_error('ale: parent browser cannot read the catalog', $s$select count(*) from ale.skills$s$, '42501');
select test_helpers.expect_error('ale: parent browser cannot write the catalog',
  $s$insert into ale.catalog_objects values ('10000000-0000-0000-0000-00000000000a', 'passage', 'P9', repeat('e', 64), '{}', 'a1e00000-0000-0000-0000-000000000001')$s$, '42501');
set role anon;
select test_helpers.expect_error('ale: anon cannot read', $s$select count(*) from ale.programs$s$, '42501');

reset role;
select test_helpers.expect_count('ale: every ale table has RLS on',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'ale' and c.relkind = 'r' and not c.relrowsecurity), 0);
select test_helpers.expect_count('ale: no grant to browser roles on the catalog',
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'ale' and grantee in ('anon', 'authenticated', 'PUBLIC')
      and table_name in ('import_batches', 'subject_packs', 'programs', 'skills', 'skill_prerequisites', 'question_versions',
                         'question_private', 'question_skills', 'rubric_criteria', 'assessment_forms', 'form_items', 'catalog_objects')), 0);

do $$ begin raise notice 'ALE OK'; end $$;
