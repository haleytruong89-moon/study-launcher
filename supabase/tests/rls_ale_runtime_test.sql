-- Test for 0038 (ALE runtime). Runs after rls_ale_test.sql (reuses its synthetic catalog for family a:
-- Q1-v01 published in M9-HK1-2026 with criterion R1 max 100) and test_helpers. Prints "ALE RUNTIME OK".

\set ON_ERROR_STOP on
reset role;
set role service_role;

-- Explicit grants by the parent (the server does this after the parent's action).
insert into ale.memberships (family_id, user_id, role, granted_by) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner',    '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'reviewer', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'student',  '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'student',  '00000000-0000-0000-0000-0000000000a1')
on conflict do nothing;
insert into ale.enrollments (family_id, student_id, program_id, approved_by) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'M9-HK1-2026', '00000000-0000-0000-0000-0000000000a1')
on conflict do nothing;

select test_helpers.expect_error('ale rt: a child of another family cannot get a grant here',
  $s$insert into ale.memberships (family_id, user_id, role, granted_by) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', 'student', '00000000-0000-0000-0000-0000000000a1')$s$, '23');
select test_helpers.expect_error('ale rt: no enrollment without a student grant',
  $s$insert into ale.enrollments (family_id, student_id, program_id, approved_by) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'M9-HK1-2026', '00000000-0000-0000-0000-0000000000a1')$s$, '23');

insert into ale.attempts (id, family_id, student_id, program_id, version_id, normalized_sha256, client_key, response) values
  ('a2000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1',
   'M9-HK1-2026', 'Q1-v01', repeat('9', 64), 'key-00000001', '{"text":"x = 12"}')
on conflict do nothing;

select test_helpers.expect_error('ale rt: the same submit twice is stored once',
  $s$insert into ale.attempts (family_id, student_id, program_id, version_id, normalized_sha256, client_key, response) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'M9-HK1-2026', 'Q1-v01', repeat('9', 64), 'key-00000001', '{"text":"again"}')$s$, '23505');
select test_helpers.expect_error('ale rt: no attempt in a program the child is not enrolled in',
  $s$insert into ale.attempts (family_id, student_id, program_id, version_id, normalized_sha256, client_key, response) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'M9-HK1-2026', 'Q1-v01', repeat('9', 64), 'key-00000002', '{"text":"x"}')$s$, '23');
select test_helpers.expect_error('ale rt: a submitted answer cannot change',
  $s$update ale.attempts set response = '{"text":"changed"}' where id = 'a2000000-0000-0000-0000-000000000001'$s$, '23');

insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'self', 1,
   '00000000-0000-0000-0000-0000000000c1', '{"R1": 80}', 80);
select test_helpers.expect_error('ale rt: score above the criterion max refused',
  $s$insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'parent', 1, '00000000-0000-0000-0000-0000000000a1', '{"R1": 101}', 101)$s$, '23');
select test_helpers.expect_error('ale rt: unknown criterion refused',
  $s$insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'parent', 1, '00000000-0000-0000-0000-0000000000a1', '{"R9": 1}', 1)$s$, '23');
select test_helpers.expect_error('ale rt: total must be the sum',
  $s$insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'parent', 1, '00000000-0000-0000-0000-0000000000a1', '{"R1": 50}', 60)$s$, '23');
select test_helpers.expect_error('ale rt: review of another child''s attempt refused (scope)',
  $s$insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'a2000000-0000-0000-0000-000000000001', 'parent', 1, '00000000-0000-0000-0000-0000000000a1', '{"R1": 50}', 50)$s$, '23');
insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'parent', 1,
   '00000000-0000-0000-0000-0000000000a1', '{"R1": 70}', 70);
insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'auto', 1, null, '{"R1": 100}', 100);
select test_helpers.expect_error('ale rt: a self or parent check needs a reviewer',
  $s$insert into ale.attempt_reviews (family_id, student_id, attempt_id, kind, revision, reviewer_id, scores, total) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'a2000000-0000-0000-0000-000000000001', 'parent', 2, null, '{"R1": 50}', 50)$s$, '23');
select test_helpers.expect_error('ale rt: a check cannot be edited (new revision instead)',
  $s$update ale.attempt_reviews set total = 0 where kind = 'parent'$s$, '23');

update ale.enrollments set ended_at = now() where student_id = '00000000-0000-0000-0000-0000000000c1';
select test_helpers.expect_error('ale rt: an ended enrollment cannot be reopened silently',
  $s$update ale.enrollments set approved_by = '00000000-0000-0000-0000-0000000000c1' where student_id = '00000000-0000-0000-0000-0000000000c1'$s$, '23');

-- Browsers: read own (child) / family (parent), never write -------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('ale rt: child1 sees own attempt', (select count(*) from ale.attempts), 1);
select test_helpers.expect_count('ale rt: child1 sees own checks', (select count(*) from ale.attempt_reviews), 3);
select test_helpers.expect_count('ale rt: child1 sees own grant only', (select count(*) from ale.memberships), 1);
select test_helpers.expect_count('ale rt: child1 sees no review decisions', (select count(*) from ale.review_decisions), 0);
select test_helpers.expect_error('ale rt: child cannot write an attempt',
  $s$insert into ale.attempts (family_id, student_id, program_id, version_id, normalized_sha256, client_key, response) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'M9-HK1-2026', 'Q1-v01', repeat('9', 64), 'key-00000009', '{}')$s$, '42501');
select test_helpers.expect_error('ale rt: child still cannot read answer keys', $s$select count(*) from ale.question_private$s$, '42501');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('ale rt: child2 sees no sibling attempt', (select count(*) from ale.attempts), 0);
select test_helpers.expect_count('ale rt: child2 sees no sibling checks', (select count(*) from ale.attempt_reviews), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('ale rt: parent sees family attempts', (select count(*) from ale.attempts), 1);
select test_helpers.expect_count('ale rt: parent sees family grants', (select count(*) from ale.memberships), 4);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('ale rt: other family sees nothing', (select count(*) from ale.attempts) + (select count(*) from ale.memberships), 0);
set role anon;
select test_helpers.expect_error('ale rt: anon cannot read', $s$select count(*) from ale.attempts$s$, '42501');

reset role;
do $$ begin raise notice 'ALE RUNTIME OK'; end $$;
