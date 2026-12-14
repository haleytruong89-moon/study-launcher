-- Test for 0038 (lịch "Hôm nay của cả nhà"). Runs after rls_test.sql and reuses its families and
-- profiles: family a = parent a1, children c1 + c2; family b = parent b1, child d1.
-- Browsers only read: parents the family, a child only own items, never the plan files.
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

reset role;
insert into public.family_plan_files (id, family_id, tu_ngay, den_ngay, child_keys) values
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', '2026-12-14', '2026-12-24',
   '{"k1":"00000000-0000-0000-0000-0000000000c1","k2":"00000000-0000-0000-0000-0000000000c2"}'),
  ('40000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-00000000000b', '2026-12-14', '2026-12-24', '{}');
insert into public.family_plan_items (family_id, item_id, child_id, file_id, ngay, bat_dau, ket_thuc, loai, phu_trach) values
  ('10000000-0000-0000-0000-00000000000a', 'd1-k1-ca1', '00000000-0000-0000-0000-0000000000c1', '40000000-0000-0000-0000-0000000000f1', '2026-12-14', '19:30', '20:10', 'me', 'me'),
  ('10000000-0000-0000-0000-00000000000a', 'd1-k1-ca2', '00000000-0000-0000-0000-0000000000c1', '40000000-0000-0000-0000-0000000000f1', '2026-12-14', '20:10', '20:50', 'xuong', 'con'),
  ('10000000-0000-0000-0000-00000000000a', 'd1-k2-ca1', '00000000-0000-0000-0000-0000000000c2', '40000000-0000-0000-0000-0000000000f1', '2026-12-14', '19:30', '20:10', 'xuong', 'con'),
  ('10000000-0000-0000-0000-00000000000b', 'd1-x-ca1', '00000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000f2', '2026-12-14', '19:30', '20:10', 'me', 'me');

do $$
begin
  insert into public.family_plan_items (family_id, item_id, child_id, ngay, bat_dau, ket_thuc, loai)
  values ('10000000-0000-0000-0000-00000000000a', 'x-other', '00000000-0000-0000-0000-0000000000d1', '2026-12-14', '19:30', '20:10', 'me');
  raise exception 'FAIL: an item for a child of another family was accepted';
exception when foreign_key_violation then raise notice 'ok: plan item child belongs to the row''s family';
end $$;
do $$
begin
  insert into public.family_plan_items (family_id, item_id, child_id, ngay, bat_dau, ket_thuc, loai)
  values ('10000000-0000-0000-0000-00000000000a', 'x-time', '00000000-0000-0000-0000-0000000000c1', '2026-12-14', '25:00', '20:10', 'me');
  raise exception 'FAIL: a bad time was accepted';
exception when check_violation then raise notice 'ok: times are HH:MM';
end $$;
do $$
begin
  insert into public.family_plan_items (family_id, item_id, child_id, ngay, bat_dau, ket_thuc, loai)
  values ('10000000-0000-0000-0000-00000000000a', 'x-loai', '00000000-0000-0000-0000-0000000000c1', '2026-12-14', '19:30', '20:10', 'app_toan');
  raise exception 'FAIL: an unknown kind was accepted';
exception when check_violation then raise notice 'ok: loai is one of the known kinds';
end $$;
do $$
begin
  insert into public.family_plan_items (family_id, item_id, child_id, ngay, bat_dau, ket_thuc, loai, trang_thai)
  values ('10000000-0000-0000-0000-00000000000a', 'x-st', '00000000-0000-0000-0000-0000000000c1', '2026-12-14', '19:30', '20:10', 'me', 'done');
  raise exception 'FAIL: an unknown status was accepted';
exception when check_violation then raise notice 'ok: trang_thai is one of the known states';
end $$;
do $$
begin
  insert into public.family_plan_files (family_id, tu_ngay, den_ngay) values ('10000000-0000-0000-0000-00000000000a', '2026-12-24', '2026-12-14');
  raise exception 'FAIL: a reversed file range was accepted';
exception when check_violation then raise notice 'ok: plan file range is not reversed';
end $$;

select test_helpers.expect_count('plan tables have RLS on',
  (select count(*) from pg_class where oid in ('public.family_plan_files'::regclass, 'public.family_plan_items'::regclass) and relrowsecurity), 2);
select test_helpers.expect_count('anon cannot read plan items', (select case when has_table_privilege('anon', 'public.family_plan_items', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot insert/update/delete plan items',
  (select count(*) from unnest(array['INSERT','UPDATE','DELETE']) p where has_table_privilege('authenticated', 'public.family_plan_items', p)), 0);
select test_helpers.expect_count('authenticated cannot write plan files',
  (select count(*) from unnest(array['INSERT','UPDATE','DELETE']) p where has_table_privilege('authenticated', 'public.family_plan_files', p)), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child 1 sees only own plan items (2)', (select count(*) from public.family_plan_items), 2);
select test_helpers.expect_count('child 1 cannot read plan files', (select count(*) from public.family_plan_files), 0);
do $$
begin
  update public.family_plan_items set trang_thai = 'xong' where item_id = 'd1-k1-ca1';
  raise exception 'FAIL: a child changed a status directly';
exception when insufficient_privilege then raise notice 'ok: a child cannot change a status directly';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child 2 does not see child 1 items (1)', (select count(*) from public.family_plan_items), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA reads the family items (3)', (select count(*) from public.family_plan_items), 3);
select test_helpers.expect_count('parentA reads the family plan file (1)', (select count(*) from public.family_plan_files), 1);
do $$
begin
  update public.family_plan_items set trang_thai = 'xong' where item_id = 'd1-k1-ca1';
  raise exception 'FAIL: a parent changed a status directly';
exception when insufficient_privilege then raise notice 'ok: status changes go through the server only';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B items (1)', (select count(*) from public.family_plan_items), 1);
select test_helpers.expect_count('parentB sees only family B files (1)', (select count(*) from public.family_plan_files), 1);

reset role;
delete from public.family_plan_items where family_id in ('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b');
delete from public.family_plan_files where family_id in ('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b');
drop schema test_helpers cascade;
\echo PLAN RLS OK
