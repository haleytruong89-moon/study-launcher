-- RLS smoke test for DESIGN section 11. Run after 0001_init.sql (applied twice to prove idempotency).
-- Raises an exception on the first violated expectation; prints "RLS OK" at the end.
-- Run with:  psql -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql

\set ON_ERROR_STOP on

-- Fixtures (as superuser, bypassing RLS) -------------------------------------
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'),  -- parent A
  ('00000000-0000-0000-0000-0000000000c1'),  -- child 1 (family A)
  ('00000000-0000-0000-0000-0000000000c2'),  -- child 2 (family A)
  ('00000000-0000-0000-0000-0000000000b1'),  -- parent B
  ('00000000-0000-0000-0000-0000000000d1')   -- child of family B
on conflict do nothing;

insert into public.families (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Family A')
on conflict do nothing;

-- v1 allows only one family: a second one must be rejected ...
do $$
begin
  begin
    insert into public.families (id, name) values ('10000000-0000-0000-0000-00000000000b', 'Family B');
    raise exception 'FAIL: second family accepted';
  exception when unique_violation then raise notice 'ok: only one family allowed';
  end;
end $$;

-- ... but the cross-family tests below need two, so lift the singleton rule for this throwaway DB only.
drop index public.families_singleton_idx;
insert into public.families (id, name) values ('10000000-0000-0000-0000-00000000000b', 'Family B')
on conflict do nothing;

insert into public.profiles (id, family_id, role, display_name, pin_hash) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'parent', 'Parent A', 'secret-a'),
  ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', 'child',  'Child 1',  'secret-c1'),
  ('00000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000a', 'child',  'Child 2',  'secret-c2'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'parent', 'Parent B', 'secret-b'),
  ('00000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-00000000000b', 'child',  'Child B',  'secret-d')
on conflict do nothing;

select public.seed_family_defaults('10000000-0000-0000-0000-00000000000a', 'launcher.example.com');
select public.seed_family_defaults('10000000-0000-0000-0000-00000000000a', 'launcher.example.com'); -- twice: idempotent
select public.seed_family_defaults('10000000-0000-0000-0000-00000000000b', 'launcher.example.com');

insert into public.homework_items (id, family_id, child_id, subject, due_date) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Toán', current_date),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'Văn',  current_date),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'Anh',  current_date)
on conflict do nothing;

insert into public.day_sessions (child_id, local_date, family_id) values
  ('00000000-0000-0000-0000-0000000000c1', current_date, '10000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000c2', current_date, '10000000-0000-0000-0000-00000000000a')
on conflict do nothing;

insert into public.app_slots (family_id, child_id, subject, kind, label) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Toán', 'external', 'slot of child 1'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'Văn',  'external', 'slot of child 2');

insert into public.extension_devices (family_id, child_id, token_hash) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hash-1');

insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000000c1', 'https://push.example/1', 'k', 'a')
on conflict do nothing;

insert into storage.buckets (id, name, public) values ('homework', 'homework', false), ('proofs', 'proofs', false)
on conflict do nothing;
insert into storage.objects (bucket_id, name) values
  ('homework', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/2026-10-14/a.jpg'),
  ('homework', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c2/2026-10-14/b.jpg'),
  ('proofs',   '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/2026-10-14/p.jpg'),
  ('homework', '10000000-0000-0000-0000-00000000000b/00000000-0000-0000-0000-0000000000d1/2026-10-14/c.jpg');

-- 0003 fixtures: plans + weekly reviews for child 1, child 2 and family B
insert into public.day_plans (child_id, family_id, local_date, item_keys) values
  ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', '2026-10-17', '{homework:a}'),
  ('00000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000a', '2026-10-17', '{homework:b}'),
  ('00000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-00000000000b', '2026-10-17', '{homework:c}');
insert into public.weekly_reviews (child_id, family_id, week_start, went_well) values
  ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', '2026-10-12', 'làm sớm'),
  ('00000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000a', '2026-10-12', 'đọc sách'),
  ('00000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-00000000000b', '2026-10-12', 'x');

-- Test helpers ---------------------------------------------------------------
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

-- Child 1 --------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);

select test_helpers.expect_count('child1 sees only own homework',        (select count(*) from public.homework_items), 1);
select test_helpers.expect_count('child1 cannot see sibling day_session', (select count(*) from public.day_sessions where child_id = '00000000-0000-0000-0000-0000000000c2'), 0);
select test_helpers.expect_count('child1 sees only own profile',          (select count(*) from public.profiles), 1);
select test_helpers.expect_count('child1 sees only own app slot',         (select count(*) from public.app_slots), 1);
select test_helpers.expect_count('child1 sees family allowlist (18: 0016 + spotify.com from 0031)', (select count(*) from public.allowlist_entries), 18);
select test_helpers.expect_count('child1 sees family_settings',           (select count(*) from public.family_settings), 1);
select test_helpers.expect_count('child1 sees no extension devices',      (select count(*) from public.extension_devices), 0);
select test_helpers.expect_count('child1 sees no audit log',              (select count(*) from public.audit_log), 0);
select test_helpers.expect_count('child1 sees own storage only (2 objs: homework + proofs)', (select count(*) from storage.objects), 2);

do $$
begin
  begin
    insert into public.day_sessions (child_id, local_date, family_id)
    values ('00000000-0000-0000-0000-0000000000c1', current_date + 1, '10000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: child inserted into day_sessions';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert day_sessions';
  end;

  update public.homework_items set done_at = now();
  if found then raise exception 'FAIL: child updated homework_items'; end if;
  raise notice 'ok: child cannot update homework_items (0 rows)';

  update public.family_settings set homework_min_upcoming = 0;
  if found then raise exception 'FAIL: child updated family_settings'; end if;
  raise notice 'ok: child cannot update family_settings (0 rows)';

  delete from public.allowlist_entries;
  if found then raise exception 'FAIL: child deleted allowlist_entries'; end if;
  raise notice 'ok: child cannot delete allowlist_entries (0 rows)';

  begin
    perform pin_hash from public.profiles;
    raise exception 'FAIL: child read pin_hash';
  exception when insufficient_privilege then raise notice 'ok: child cannot read pin_hash';
  end;

  begin
    perform 1 from public.push_subscriptions;
    raise exception 'FAIL: child read push_subscriptions';
  exception when insufficient_privilege then raise notice 'ok: child cannot read push_subscriptions';
  end;

  begin
    update public.profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-0000000000c1';
    if found then raise exception 'FAIL: child updated own profile'; end if;
    raise notice 'ok: child cannot update own profile (0 rows)';
  end;
end $$;

-- Child 1 must not be able to write another child's proof folder
do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('proofs', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c2/2026-10-14/x.jpg');
    raise exception 'FAIL: child wrote into sibling proof folder';
  exception when insufficient_privilege or check_violation then raise notice 'ok: child cannot write sibling proof folder';
  end;
  insert into storage.objects (bucket_id, name)
  values ('proofs', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/2026-10-14/mine.jpg');
  raise notice 'ok: child can write own proof folder';
  begin
    insert into storage.objects (bucket_id, name)
    values ('homework', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/2026-10-14/z.jpg');
    raise exception 'FAIL: child wrote into homework bucket';
  exception when insufficient_privilege or check_violation then raise notice 'ok: child cannot write homework bucket';
  end;
end $$;

-- Anonymous ------------------------------------------------------------------
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.families;
    raise exception 'FAIL: anon read families';
  exception when insufficient_privilege then raise notice 'ok: anon cannot read families';
  end;
  perform public.ping();
  raise notice 'ok: anon can call ping()';
end $$;

-- Parent A -------------------------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);

select test_helpers.expect_count('parentA sees family A profiles (3)',   (select count(*) from public.profiles), 3);
select test_helpers.expect_count('parentA sees family A homework (2)',   (select count(*) from public.homework_items), 2);
select test_helpers.expect_count('parentA sees family A devices (1)',    (select count(*) from public.extension_devices), 1);
select test_helpers.expect_count('parentA sees no family B homework',    (select count(*) from public.homework_items where family_id = '10000000-0000-0000-0000-00000000000b'), 0);
select test_helpers.expect_count('parentA sees family A storage (4 incl. new proof of child 1)', (select count(*) from storage.objects), 4);

do $$
begin
  update public.homework_items set note = 'edited by parent' where family_id = '10000000-0000-0000-0000-00000000000a';
  if not found then raise exception 'FAIL: parent could not update own family homework'; end if;
  raise notice 'ok: parent can update own family homework';

  update public.homework_items set note = 'cross-family' where family_id = '10000000-0000-0000-0000-00000000000b';
  if found then raise exception 'FAIL: parent updated other family'; end if;
  raise notice 'ok: parent cannot update other family homework';

  begin
    insert into public.homework_items (family_id, child_id, subject, due_date)
    values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'x', current_date);
    raise exception 'FAIL: parent inserted into other family';
  exception when insufficient_privilege then raise notice 'ok: parent cannot insert into other family';
  end;

  begin
    perform pin_hash from public.profiles;
    raise exception 'FAIL: parent read pin_hash';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read pin_hash';
  end;

  begin
    perform token_hash from public.extension_devices;
    raise exception 'FAIL: parent read token_hash';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read token_hash';
  end;

  begin
    perform public.seed_family_defaults('10000000-0000-0000-0000-00000000000a', 'x.example.com');
    raise exception 'FAIL: parent called seed_family_defaults';
  exception when insufficient_privilege then raise notice 'ok: parent cannot call seed_family_defaults';
  end;
end $$;

-- Cross-family integrity: parent A must not be able to write rows for a child of family B
do $$
begin
  begin
    insert into public.overrides (family_id, child_id, local_date, kind, until)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', current_date, 'open_until', now() + interval '5 hours');
    raise exception 'FAIL: row for another family child accepted';
  exception when foreign_key_violation then raise notice 'ok: parent cannot write overrides for another family child';
  end;
  begin
    insert into public.trust_state (child_id, family_id, mode)
    values ('00000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-00000000000a', 'trust');
    raise exception 'FAIL: trust_state for another family child accepted';
  exception when foreign_key_violation then raise notice 'ok: parent cannot write trust_state for another family child';
  end;
end $$;

-- 0004 (S4b): pairing codes are server-only ------------------------------------------
reset role;
insert into public.device_pair_codes (family_id, child_id, code_hash, expires_at)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'h', now() + interval '10 minutes');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
do $$
begin
  begin
    perform 1 from public.device_pair_codes;
    raise exception 'FAIL: parent read device_pair_codes';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read device_pair_codes';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  begin
    insert into public.device_pair_codes (family_id, child_id, code_hash, expires_at)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'x', now());
    raise exception 'FAIL: child wrote device_pair_codes';
  exception when insufficient_privilege then raise notice 'ok: child cannot write device_pair_codes';
  end;
  begin
    perform token_hash from public.extension_devices;
    raise exception 'FAIL: child read token_hash';
  exception when insufficient_privilege then raise notice 'ok: child cannot read device token hashes';
  end;
end $$;
reset role;
set role service_role;
select test_helpers.expect_count('service_role sees pairing codes', (select count(*) from public.device_pair_codes), 1);
select test_helpers.expect_count('pair_code_try counts 1..5 then refuses',
  (select count(*) from generate_series(1, 7) g where public.pair_code_try((select id from public.device_pair_codes limit 1)) is not null), 5);
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  begin
    perform public.pair_code_try(gen_random_uuid());
    raise exception 'FAIL: child called pair_code_try';
  exception when insufficient_privilege then raise notice 'ok: child cannot call pair_code_try';
  end;
end $$;
reset role;

-- 0003 (S2e): plans, weekly reviews, icon ------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees only own day plan',      (select count(*) from public.day_plans), 1);
select test_helpers.expect_count('child1 sees only own weekly review', (select count(*) from public.weekly_reviews), 1);
do $$
begin
  begin
    insert into public.day_plans (child_id, family_id, local_date) values ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', '2026-10-18');
    raise exception 'FAIL: child inserted a day plan';
  exception when insufficient_privilege then raise notice 'ok: child cannot write day_plans';
  end;
  begin
    update public.weekly_reviews set went_well = 'x';
    raise exception 'FAIL: child updated weekly_reviews';
  exception when insufficient_privilege then raise notice 'ok: child cannot write weekly_reviews';
  end;
  begin
    update public.profiles set icon = 'x' where id = auth.uid();
    raise exception 'FAIL: child updated own icon directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot write profiles.icon';
  end;
end $$;
select test_helpers.expect_count('child1 can read own icon column', (select count(*) from public.profiles where icon is null), 1);
-- 0011 (R3a): the character is read like the icon; never written by a browser.
do $$
begin
  begin
    update public.profiles set avatar = '{"hair":"den"}'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: child updated own avatar directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot write profiles.avatar';
  end;
end $$;
select test_helpers.expect_count('child1 can read own avatar column', (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1' and avatar is null), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
do $$
begin
  begin
    update public.profiles set avatar = '{"hair":"den"}'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: parent updated a child avatar directly';
  exception when insufficient_privilege then raise notice 'ok: parent cannot write profiles.avatar (the child makes it)';
  end;
end $$;
select test_helpers.expect_count('parentA can read the child avatar column', (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1' and avatar is null), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB cannot read a family A avatar', (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees family day plans (2)',      (select count(*) from public.day_plans), 2);
select test_helpers.expect_count('parentA sees family weekly reviews (2)', (select count(*) from public.weekly_reviews), 2);
do $$
begin
  begin
    delete from public.weekly_reviews;
    raise exception 'FAIL: parent deleted weekly_reviews';
  exception when insufficient_privilege then raise notice 'ok: parent cannot delete weekly_reviews (read only)';
  end;
end $$;
reset role;
do $$
begin
  begin
    insert into public.weekly_reviews (child_id, family_id, week_start) values ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', '2026-10-14');
    raise exception 'FAIL: week_start on a Wednesday accepted';
  exception when check_violation then raise notice 'ok: week_start must be a Monday';
  end;
  begin
    insert into public.day_plans (child_id, family_id, local_date) values ('00000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-00000000000a', '2026-10-19');
    raise exception 'FAIL: plan for another family child accepted';
  exception when foreign_key_violation then raise notice 'ok: plan child must be in the same family';
  end;
end $$;

-- 0002 (S2c): new setting + homework bucket file types --------------------------
reset role;
select test_helpers.expect_count('homework_min_upcoming defaults to 1',
  (select homework_min_upcoming from public.family_settings where family_id = '10000000-0000-0000-0000-00000000000a'), 1);
do $$
begin
  begin
    update public.family_settings set homework_min_upcoming = 9;
    raise exception 'FAIL: homework_min_upcoming = 9 accepted';
  exception when check_violation then raise notice 'ok: homework_min_upcoming limited to 0..5';
  end;
end $$;
select test_helpers.expect_count('homework bucket accepts PDF/Word/Excel',
  (select count(*) from storage.buckets
   where id = 'homework'
     and 'application/pdf' = any(allowed_mime_types)
     and 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' = any(allowed_mime_types)
     and 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' = any(allowed_mime_types)
     and file_size_limit = 5242880), 1);
select test_helpers.expect_count('proofs bucket stays photos only',
  (select count(*) from storage.buckets where id = 'proofs' and 'application/pdf' = any(allowed_mime_types)), 0);

-- 0005: PIN login (server-only table + atomic tries) -----------------------------
reset role;
insert into public.pin_devices (family_id, child_id, token_hash)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hash-c1');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  begin
    perform 1 from public.pin_devices;
    raise exception 'FAIL: child read pin_devices';
  exception when insufficient_privilege then raise notice 'ok: child cannot read pin_devices';
  end;
  begin
    perform public.child_pin_try('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: child called child_pin_try';
  exception when insufficient_privilege then raise notice 'ok: child cannot call child_pin_try';
  end;
end $$;
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.pin_devices;
    raise exception 'FAIL: anon read pin_devices';
  exception when insufficient_privilege then raise notice 'ok: anon cannot read pin_devices';
  end;
end $$;
reset role;
update public.profiles set pin_hash = 'scrypt$x$y', pin_failed_count = 0, pin_locked_until = null
 where id = '00000000-0000-0000-0000-0000000000c1';
set role service_role;
select test_helpers.expect_count('PIN try 1', (select public.child_pin_try('00000000-0000-0000-0000-0000000000c1')), 1);
select public.child_pin_try('00000000-0000-0000-0000-0000000000c1');
select public.child_pin_try('00000000-0000-0000-0000-0000000000c1');
select public.child_pin_try('00000000-0000-0000-0000-0000000000c1');
select test_helpers.expect_count('PIN try 5 still allowed', (select public.child_pin_try('00000000-0000-0000-0000-0000000000c1')), 5);
select test_helpers.expect_count('PIN locked after 5 tries', (select count(*) from public.child_pin_try('00000000-0000-0000-0000-0000000000c1') t where t is not null), 0);
select test_helpers.expect_count('PIN lock lasts ~15 minutes',
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1' and pin_locked_until > now() + interval '14 minutes'), 1);
select test_helpers.expect_count('a parent profile never gets PIN tries', (select count(*) from public.child_pin_try('00000000-0000-0000-0000-0000000000a1') t where t is not null), 0);
reset role;
update public.profiles set pin_locked_until = now() - interval '1 second' where id = '00000000-0000-0000-0000-0000000000c1';
set role service_role;
select test_helpers.expect_count('lock over: count starts again', (select public.child_pin_try('00000000-0000-0000-0000-0000000000c1')), 1);

-- 0006: parent confirmation columns: the child can read but never set them ----------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child can read confirm columns', (select count(*) from (select confirm_requested_at, confirmed_by, confirmed_at from public.task_runs limit 1) t) * 0 + 1, 1);
do $$
begin
  update public.task_runs set confirmed_at = now(), done_at = now();
  if found then raise exception 'FAIL: child confirmed own run'; end if;
  raise notice 'ok: child cannot confirm own run (0 rows)';
end $$;
reset role;

-- 0007: saved-files setting (on by default since 0016); the child can read but not change it
reset role;
select test_helpers.expect_count('allow_local_files on by default (0016)',
  (select count(*) from public.family_settings where allow_local_files = true and family_id = '10000000-0000-0000-0000-00000000000a'), 1);
select test_helpers.expect_count('0016 seed opens Meet, NotebookLM, Docs and Zalo family-wide',
  (select count(*) from public.allowlist_entries where family_id = '10000000-0000-0000-0000-00000000000a' and child_id is null
     and domain in ('meet.google.com', 'notebooklm.google.com', 'docs.google.com', 'zalo.me')), 4);
select test_helpers.expect_count('0016 never opens Google Search or YouTube',
  (select count(*) from public.allowlist_entries where domain in ('google.com', 'www.google.com', 'youtube.com', 'www.youtube.com')), 0);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  update public.family_settings set allow_local_files = false;
  if found then raise exception 'FAIL: child changed allow_local_files'; end if;
  raise notice 'ok: child cannot change saved files (0 rows)';
end $$;
reset role;

-- 0008: Góc bình yên base (S-BY0) ------------------------------------------------
reset role;
-- A second parent in family A (the child may send a signal to ONE parent only).
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a2') on conflict do nothing;
insert into public.profiles (id, family_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'parent', 'Parent A2')
on conflict do nothing;
update public.profiles set by_pin_hash = 'scrypt$by$c1', by_pin_reset_at = now() where id = '00000000-0000-0000-0000-0000000000c1';
insert into public.by_sessions (family_id, child_id, token_hash) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'by-hash-c1');
insert into public.by_signals (id, family_id, child_id, kind, to_parent_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'want_talk', null),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'want_talk', '00000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'want_talk', null),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'want_talk', null);

select test_helpers.expect_count('by_enabled defaults to off',
  (select count(*) from public.family_settings where by_enabled = false and by_study_minutes = 10 and by_idle_lock_minutes = 5 and by_daily_rewards = 1), 2);
do $$
begin
  begin
    update public.family_settings set by_idle_lock_minutes = 1;
    raise exception 'FAIL: by_idle_lock_minutes = 1 accepted';
  exception when check_violation then raise notice 'ok: by_idle_lock_minutes limited to 2..15';
  end;
  begin
    update public.family_settings set by_study_minutes = 4;
    raise exception 'FAIL: by_study_minutes = 4 accepted';
  exception when check_violation then raise notice 'ok: by_study_minutes >= 5';
  end;
  begin
    insert into public.by_signals (family_id, child_id, kind) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Con buồn lắm');
    raise exception 'FAIL: free text accepted as a signal kind';
  exception when check_violation then raise notice 'ok: signal kind is a short key, never free text';
  end;
  begin
    insert into public.by_signals (family_id, child_id, kind, to_parent_id) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'want_talk', '00000000-0000-0000-0000-0000000000b1');
    raise exception 'FAIL: signal addressed to another family parent accepted';
  exception when foreign_key_violation then raise notice 'ok: a signal goes only to a parent of the same family';
  end;
end $$;

-- Child 1: own signals only, no sessions, no PIN columns, no writes.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees only own signals (2)', (select count(*) from public.by_signals), 2);
select test_helpers.expect_count('child1 cannot see sibling signals', (select count(*) from public.by_signals where child_id = '00000000-0000-0000-0000-0000000000c2'), 0);
do $$
begin
  begin
    perform 1 from public.by_sessions;
    raise exception 'FAIL: child read by_sessions';
  exception when insufficient_privilege then raise notice 'ok: child cannot read by_sessions';
  end;
  begin
    insert into public.by_signals (family_id, child_id, kind) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'want_talk');
    raise exception 'FAIL: child inserted a signal directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert signals directly';
  end;
  update public.by_signals set seen_at = now(), seen_by = '00000000-0000-0000-0000-0000000000c1';
  if found then raise exception 'FAIL: child marked a signal as seen'; end if;
  raise notice 'ok: child cannot mark signals seen (0 rows)';
  begin
    delete from public.by_signals;
    raise exception 'FAIL: child deleted signals';
  exception when insufficient_privilege then raise notice 'ok: child cannot delete signals';
  end;
  begin
    perform by_pin_hash from public.profiles;
    raise exception 'FAIL: child read by_pin_hash';
  exception when insufficient_privilege then raise notice 'ok: child cannot read by_pin_hash';
  end;
  begin
    perform by_pin_reset_at from public.profiles;
    raise exception 'FAIL: child read by_pin_reset_at';
  exception when insufficient_privilege then raise notice 'ok: child cannot read by_pin_reset_at';
  end;
  begin
    update public.profiles set by_pin_hash = null where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: child wrote by_pin_hash';
  exception when insufficient_privilege then raise notice 'ok: child cannot write by_pin_hash';
  end;
  update public.family_settings set by_enabled = true;
  if found then raise exception 'FAIL: child turned on Góc bình yên'; end if;
  raise notice 'ok: child cannot turn on Góc bình yên (0 rows)';
  begin
    perform public.by_pin_try('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: child called by_pin_try';
  exception when insufficient_privilege then raise notice 'ok: child cannot call by_pin_try';
  end;
  begin
    perform public.by_signal_create('00000000-0000-0000-0000-0000000000c1', 'want_talk', null, 0);
    raise exception 'FAIL: child called by_signal_create';
  exception when insufficient_privilege then raise notice 'ok: child cannot call by_signal_create';
  end;
end $$;
select test_helpers.expect_count('child1 still reads by_enabled', (select count(*) from public.family_settings where by_enabled = false), 1);

-- Parent A1: family signals (not the one sent only to A2); may set ONLY seen_at / seen_by = self.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA1 sees family signals for both parents (2)', (select count(*) from public.by_signals), 2);
select test_helpers.expect_count('parentA1 does not see the signal sent only to A2', (select count(*) from public.by_signals where to_parent_id = '00000000-0000-0000-0000-0000000000a2'), 0);
do $$
begin
  begin
    perform 1 from public.by_sessions;
    raise exception 'FAIL: parent read by_sessions';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read by_sessions';
  end;
  begin
    perform by_pin_hash from public.profiles;
    raise exception 'FAIL: parent read by_pin_hash';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read by_pin_hash';
  end;
  begin
    perform by_pin_failed_count from public.profiles;
    raise exception 'FAIL: parent read by_pin_failed_count';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read by_pin_failed_count';
  end;
  begin
    update public.profiles set by_pin_hash = null where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: parent wrote by_pin_hash';
  exception when insufficient_privilege then raise notice 'ok: parent cannot write by_pin_hash';
  end;
  begin
    insert into public.by_signals (family_id, child_id, kind) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'want_talk');
    raise exception 'FAIL: parent inserted a signal';
  exception when insufficient_privilege then raise notice 'ok: parent cannot insert signals';
  end;
  begin
    delete from public.by_signals;
    raise exception 'FAIL: parent deleted signals';
  exception when insufficient_privilege then raise notice 'ok: parent cannot delete signals';
  end;
  begin
    update public.by_signals set kind = 'x';
    raise exception 'FAIL: parent changed a signal kind';
  exception when insufficient_privilege then raise notice 'ok: parent can only set seen_at / seen_by';
  end;
  begin
    update public.by_signals set escalated_at = now();
    raise exception 'FAIL: parent changed escalated_at';
  exception when insufficient_privilege then raise notice 'ok: parent cannot change escalated_at';
  end;
  begin
    update public.by_signals set seen_at = now(), seen_by = '00000000-0000-0000-0000-0000000000a2' where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: parent marked seen in the other parent''s name';
  exception when insufficient_privilege then raise notice 'ok: seen_by must be the parent themself';
  end;
  update public.by_signals set seen_at = now(), seen_by = '00000000-0000-0000-0000-0000000000a1' where id = '30000000-0000-0000-0000-000000000002';
  if found then raise exception 'FAIL: parent marked a signal sent only to the other parent'; end if;
  raise notice 'ok: parent cannot touch a signal sent only to the other parent';
  update public.by_signals set seen_at = now(), seen_by = '00000000-0000-0000-0000-0000000000a1' where id = '30000000-0000-0000-0000-000000000001';
  if not found then raise exception 'FAIL: parent could not mark a signal seen'; end if;
  raise notice 'ok: parent marks a signal seen in their own name';
  update public.by_signals set seen_at = now(), seen_by = '00000000-0000-0000-0000-0000000000a1' where id = '30000000-0000-0000-0000-000000000004';
  if found then raise exception 'FAIL: parent marked another family signal'; end if;
  raise notice 'ok: parent cannot mark another family signal';
end $$;

-- Parent A2 sees the one addressed to them too; parent B sees only family B.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select test_helpers.expect_count('parentA2 sees both-parent + own signals (3)', (select count(*) from public.by_signals), 3);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B signals (1)', (select count(*) from public.by_signals), 1);
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.by_signals;
    raise exception 'FAIL: anon read by_signals';
  exception when insufficient_privilege then raise notice 'ok: anon cannot read by_signals';
  end;
end $$;

-- service_role: atomic PIN tries and the rate-limited signal insert.
reset role;
set role service_role;
select test_helpers.expect_count('BY PIN try 1', (select public.by_pin_try('00000000-0000-0000-0000-0000000000c1')), 1);
select public.by_pin_try('00000000-0000-0000-0000-0000000000c1');
select public.by_pin_try('00000000-0000-0000-0000-0000000000c1');
select public.by_pin_try('00000000-0000-0000-0000-0000000000c1');
select test_helpers.expect_count('BY PIN try 5 still allowed', (select public.by_pin_try('00000000-0000-0000-0000-0000000000c1')), 5);
select test_helpers.expect_count('BY PIN locked after 5 tries', (select count(*) from public.by_pin_try('00000000-0000-0000-0000-0000000000c1') t where t is not null), 0);
select test_helpers.expect_count('BY PIN lock lasts ~15 minutes',
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c1' and by_pin_locked_until > now() + interval '14 minutes'), 1);
select test_helpers.expect_count('no BY PIN set = no tries', (select count(*) from public.by_pin_try('00000000-0000-0000-0000-0000000000c2') t where t is not null), 0);
select test_helpers.expect_count('BY PIN tries leave the login PIN alone',
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000c2' and pin_locked_until is null and by_pin_failed_count = 0), 1);
select test_helpers.expect_count('rate limit: child2 sent want_talk less than 2 minutes ago', (select count(*) from public.by_signal_create('00000000-0000-0000-0000-0000000000c2', 'want_talk', '00000000-0000-0000-0000-0000000000a2', 120)), 0);
select test_helpers.expect_count('first signal of another kind passes', (select count(*) from public.by_signal_create('00000000-0000-0000-0000-0000000000c2', 'needs_care', null, 120)), 1);
select test_helpers.expect_count('second one within the gap is refused', (select count(*) from public.by_signal_create('00000000-0000-0000-0000-0000000000c2', 'needs_care', null, 120)), 0);
select test_helpers.expect_count('no gap = allowed again', (select count(*) from public.by_signal_create('00000000-0000-0000-0000-0000000000c2', 'needs_care', '00000000-0000-0000-0000-0000000000a1', 0)), 1);
do $$
begin
  begin
    perform public.by_signal_create('00000000-0000-0000-0000-0000000000c2', 'want_talk', '00000000-0000-0000-0000-0000000000b1', 0);
    raise exception 'FAIL: by_signal_create sent to another family parent';
  exception when invalid_parameter_value then raise notice 'ok: by_signal_create refuses a parent of another family';
  end;
  begin
    perform public.by_signal_create('00000000-0000-0000-0000-0000000000a1', 'want_talk', null, 0);
    raise exception 'FAIL: by_signal_create for a parent';
  exception when invalid_parameter_value then raise notice 'ok: by_signal_create only for a child';
  end;
end $$;

-- 0009: Góc bình yên check-ins (S-BY1) — server only (BINH_YEN.md §3) -------------
reset role;
insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, intensity, activity_key, client_run_id) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'lo_lang', 5, 'breath', '40000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', current_date, 'yellow', 'vui', null, null, '40000000-0000-0000-0000-000000000002');

-- The required tests of §3: no policy at all (so none mentions parent), no browser grant.
select test_helpers.expect_count('by_checkins has no policy at all',
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'by_checkins'), 0);
select test_helpers.expect_count('no by_checkins policy mentions parent',
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'by_checkins'
     and (coalesce(qual, '') ilike '%parent%' or coalesce(with_check, '') ilike '%parent%')), 0);
select test_helpers.expect_count('by_checkins has RLS on',
  (select count(*) from pg_class where oid = 'public.by_checkins'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('authenticated has no privilege on by_checkins / by_sessions',
  (select count(*) from (values ('public.by_checkins'), ('public.by_sessions')) t(tbl), (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv)
    where has_table_privilege('authenticated', t.tbl, p.priv)), 0);
select test_helpers.expect_count('anon has no privilege on by_checkins',
  (select count(*) from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv) where has_table_privilege('anon', 'public.by_checkins', p.priv)), 0);
select test_helpers.expect_count('authenticated has no column privilege on by_checkins',
  (select count(*) from information_schema.column_privileges where table_schema = 'public' and table_name = 'by_checkins' and grantee in ('authenticated', 'anon', 'PUBLIC')), 0);
-- D1: only fixed-key columns exist (no column for anything the child types).
select test_helpers.expect_count('by_checkins columns are exactly the fixed-key ones',
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'by_checkins'
     and column_name not in ('id', 'family_id', 'child_id', 'local_date', 'quad', 'word_key', 'intensity', 'activity_key', 'cause_key', 'understood_at', 'client_run_id', 'created_at')), 0);

do $$
begin
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'Con buồn lắm vì bạn', gen_random_uuid());
    raise exception 'FAIL: free text accepted as a word key';
  exception when check_violation then raise notice 'ok: word_key is a short key, never free text';
  end;
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, activity_key, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'lo_lang', 'Viết rồi buông: hôm nay', gen_random_uuid());
    raise exception 'FAIL: free text accepted as an activity key';
  exception when check_violation then raise notice 'ok: activity_key is a short key, never free text';
  end;
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, intensity, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'lo_lang', 6, gen_random_uuid());
    raise exception 'FAIL: intensity 6 accepted';
  exception when check_violation then raise notice 'ok: intensity is 1..5';
  end;
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'lo_lang', '40000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: the same client_run_id stored twice';
  exception when unique_violation then raise notice 'ok: one row per client_run_id (double tap on Xong)';
  end;
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', current_date, 'red', 'lo_lang', gen_random_uuid());
    raise exception 'FAIL: check-in of another family child accepted';
  exception when foreign_key_violation then raise notice 'ok: a check-in belongs to a child of the same family';
  end;
end $$;

-- Child 1, the sibling and a parent, straight through the browser API: nothing at all.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  begin
    perform 1 from public.by_checkins;
    raise exception 'FAIL: child read by_checkins directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot read by_checkins directly (only via /api/by)';
  end;
  begin
    insert into public.by_checkins (family_id, child_id, local_date, quad, word_key, client_run_id)
      values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, 'red', 'lo_lang', gen_random_uuid());
    raise exception 'FAIL: child inserted into by_checkins directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot write by_checkins directly';
  end;
  begin
    delete from public.by_checkins;
    raise exception 'FAIL: child deleted by_checkins directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot delete by_checkins directly';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
do $$
begin
  perform 1 from public.by_checkins;
  raise exception 'FAIL: sibling read by_checkins';
exception when insufficient_privilege then raise notice 'ok: sibling cannot read by_checkins';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
do $$
begin
  begin
    perform 1 from public.by_checkins;
    raise exception 'FAIL: parent read by_checkins';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read by_checkins';
  end;
  begin
    update public.by_checkins set intensity = 1;
    raise exception 'FAIL: parent updated by_checkins';
  exception when insufficient_privilege then raise notice 'ok: parent cannot change by_checkins';
  end;
  begin
    delete from public.by_checkins;
    raise exception 'FAIL: parent deleted by_checkins';
  exception when insufficient_privilege then raise notice 'ok: parent cannot delete by_checkins (only the child can, via the corner)';
  end;
end $$;
reset role;
set role anon;
do $$
begin
  perform 1 from public.by_checkins;
  raise exception 'FAIL: anon read by_checkins';
exception when insufficient_privilege then raise notice 'ok: anon cannot read by_checkins';
end $$;
reset role;
set role service_role;
select test_helpers.expect_count('service_role (server routes) reads the check-ins', (select count(*) from public.by_checkins), 2);
reset role;

-- 0010: app_feedback ("Góp ý", 07/11/2026) — inserts only via the server route -------
reset role;
insert into public.app_feedback (id, family_id, child_id, kind, body) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'like', 'Con thích nút mới'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'idea', 'Thêm màu tối'),
  ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'dislike', 'Chậm quá');
select test_helpers.expect_count('app_feedback has RLS on',
  (select count(*) from pg_class where oid = 'public.app_feedback'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('browsers have no insert / delete on app_feedback',
  (select count(*) from (values ('authenticated'), ('anon')) r(role), (values ('INSERT'), ('DELETE'), ('TRUNCATE')) p(priv)
    where has_table_privilege(r.role, 'public.app_feedback', p.priv)), 0);
select test_helpers.expect_count('anon has no privilege on app_feedback',
  (select count(*) from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv) where has_table_privilege('anon', 'public.app_feedback', p.priv)), 0);
select test_helpers.expect_count('the only column browsers may update is seen_at',
  (select count(*) from information_schema.column_privileges where table_schema = 'public' and table_name = 'app_feedback'
     and grantee = 'authenticated' and privilege_type = 'UPDATE' and column_name <> 'seen_at'), 0);
do $$
begin
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'angry', 'x');
    raise exception 'FAIL: unknown feedback kind accepted';
  exception when check_violation then raise notice 'ok: feedback kind is like / dislike / idea';
  end;
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'idea', '');
    raise exception 'FAIL: empty feedback accepted';
  exception when check_violation then raise notice 'ok: feedback text is not empty';
  end;
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'idea', repeat('x', 501));
    raise exception 'FAIL: 501-character feedback accepted';
  exception when check_violation then raise notice 'ok: feedback text is at most 500 characters';
  end;
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', 'idea', 'x');
    raise exception 'FAIL: feedback of another family child accepted';
  exception when foreign_key_violation then raise notice 'ok: feedback belongs to a child of the same family';
  end;
end $$;

-- Child 1: reads only their own; cannot insert, update or delete directly.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees only own feedback (1)', (select count(*) from public.app_feedback), 1);
select test_helpers.expect_count('child1 cannot see the sibling feedback', (select count(*) from public.app_feedback where child_id = '00000000-0000-0000-0000-0000000000c2'), 0);
do $$
begin
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'like', 'x');
    raise exception 'FAIL: child inserted feedback directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert feedback directly (only via /api/feedback)';
  end;
  begin
    update public.app_feedback set body = 'changed';
    raise exception 'FAIL: child changed feedback text';
  exception when insufficient_privilege then raise notice 'ok: child cannot change feedback text';
  end;
  update public.app_feedback set seen_at = now();
  if found then raise exception 'FAIL: child marked feedback as read'; end if;
  raise notice 'ok: child cannot mark feedback as read (0 rows)';
  begin
    delete from public.app_feedback;
    raise exception 'FAIL: child deleted feedback';
  exception when insufficient_privilege then raise notice 'ok: child cannot delete feedback';
  end;
end $$;

-- Parent A1: reads the family's feedback (both children), marks read, changes nothing else.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA1 reads the family feedback (2)', (select count(*) from public.app_feedback), 2);
select test_helpers.expect_count('parentA1 does not read another family feedback', (select count(*) from public.app_feedback where family_id = '10000000-0000-0000-0000-00000000000b'), 0);
do $$
begin
  update public.app_feedback set seen_at = now() where id = '50000000-0000-0000-0000-000000000001';
  if not found then raise exception 'FAIL: parent could not mark feedback as read'; end if;
  raise notice 'ok: parent marks feedback as read';
  update public.app_feedback set seen_at = now() where id = '50000000-0000-0000-0000-000000000003';
  if found then raise exception 'FAIL: parent marked another family feedback'; end if;
  raise notice 'ok: parent cannot touch another family feedback (0 rows)';
  begin
    update public.app_feedback set body = 'changed' where id = '50000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: parent changed feedback text';
  exception when insufficient_privilege then raise notice 'ok: parent cannot change feedback text';
  end;
  begin
    delete from public.app_feedback;
    raise exception 'FAIL: parent deleted feedback';
  exception when insufficient_privilege then raise notice 'ok: parent cannot delete feedback';
  end;
  begin
    insert into public.app_feedback (family_id, child_id, kind, body) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'like', 'x');
    raise exception 'FAIL: parent inserted feedback';
  exception when insufficient_privilege then raise notice 'ok: parent cannot insert feedback';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB reads only family B feedback (1)', (select count(*) from public.app_feedback), 1);
reset role;
set role anon;
do $$
begin
  perform 1 from public.app_feedback;
  raise exception 'FAIL: anon read app_feedback';
exception when insufficient_privilege then raise notice 'ok: anon cannot read app_feedback';
end $$;
reset role;

-- 0011 (R3a): only a small JSON object fits in profiles.avatar.
reset role;
do $$
begin
  begin
    update public.profiles set avatar = '"x"'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: a non-object avatar was stored';
  exception when check_violation then raise notice 'ok: avatar must be a JSON object';
  end;
  begin
    update public.profiles set avatar = jsonb_build_object('name', repeat('x', 2000)) where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: an oversized avatar was stored';
  exception when check_violation then raise notice 'ok: avatar is size-limited';
  end;
end $$;

-- 0012 (R3b): Picrew pictures. The whole family looks; no browser writes; other families see nothing.
reset role;
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', false) on conflict do nothing;
insert into storage.objects (bucket_id, name) values
  ('avatars', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/11111111-1111-4111-8111-111111111111.png');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees own avatar picture', (select count(*) from storage.objects where bucket_id = 'avatars'), 1);
select test_helpers.expect_count('child1 can read avatar_pics column', (select count(*) from public.profiles where avatar_pics is null), 1);
do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('avatars', '10000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000c1/22222222-2222-4222-8222-222222222222.png');
    raise exception 'FAIL: child wrote an avatar picture directly';
  exception when insufficient_privilege or check_violation then raise notice 'ok: child cannot upload avatar pictures directly';
  end;
  delete from storage.objects where bucket_id = 'avatars';
  if found then raise exception 'FAIL: child deleted an avatar picture directly'; end if;
  raise notice 'ok: child cannot delete avatar pictures directly';
  begin
    update public.profiles set avatar_pics = '{}'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: child updated avatar_pics directly';
  exception when insufficient_privilege then raise notice 'ok: child cannot write profiles.avatar_pics';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('sibling sees the family avatar picture', (select count(*) from storage.objects where bucket_id = 'avatars'), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family avatar picture', (select count(*) from storage.objects where bucket_id = 'avatars'), 1);
do $$
begin
  begin
    update public.profiles set avatar_pics = '{}'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: parent updated avatar_pics directly';
  exception when insufficient_privilege then raise notice 'ok: parent cannot write profiles.avatar_pics (server removes)';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees no family A avatar picture', (select count(*) from storage.objects where bucket_id = 'avatars'), 0);
reset role;
do $$
begin
  begin
    update public.profiles set avatar_pics = '"x"'::jsonb where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: a non-object avatar_pics was stored';
  exception when check_violation then raise notice 'ok: avatar_pics must be a JSON object';
  end;
end $$;
delete from storage.objects where bucket_id = 'avatars';

-- 0013 (R4a): world of the month — server only, like by_checkins. No feeling column.
reset role;
select test_helpers.expect_count('world tables have RLS on and no policy',
  (select count(*) from pg_class c where c.oid in ('public.world_items'::regclass, 'public.world_months'::regclass) and c.relrowsecurity
     and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)), 2);
select test_helpers.expect_count('browsers have no privilege on world tables',
  (select count(*) from (values ('public.world_items'), ('public.world_months')) t(tbl), (values ('authenticated'), ('anon')) r(rl), (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv)
    where has_table_privilege(r.rl, t.tbl, p.priv)), 0);
select test_helpers.expect_count('world_items has no feeling column',
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'world_items'
     and column_name not in ('id', 'family_id', 'child_id', 'local_date', 'pillar', 'world_key', 'item_key', 'variant', 'created_at')), 0);
insert into public.world_items (family_id, child_id, local_date, pillar, world_key, item_key) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-05', 'study', 'rung', 'cho_ngan_nam');
do $$
begin
  begin
    insert into public.world_items (family_id, child_id, local_date, pillar, world_key, item_key) values
      ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-05', 'study', 'rung', 'cay_da');
    raise exception 'FAIL: two plants for one area on one day';
  exception when unique_violation then raise notice 'ok: one plant per area per day';
  end;
  begin
    insert into public.world_items (family_id, child_id, local_date, pillar, world_key, item_key) values
      ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', '2026-11-05', 'feel', 'rung', 'lan_hai');
    raise exception 'FAIL: world row with a child of another family';
  exception when foreign_key_violation then raise notice 'ok: world row must match the child family';
  end;
  begin
    insert into public.world_items (family_id, child_id, local_date, pillar, world_key, item_key) values
      ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-06', 'feel', 'rung', 'Con buồn');
    raise exception 'FAIL: free text accepted as item_key';
  exception when check_violation then raise notice 'ok: item_key is a short key, never free text';
  end;
  begin
    insert into public.world_months (family_id, child_id, month, world_key) values
      ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-05', 'rung');
    raise exception 'FAIL: world_months month not the 1st';
  exception when check_violation then raise notice 'ok: world_months.month is the first of a month';
  end;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
do $$
begin
  begin
    perform 1 from public.world_items;
    raise exception 'FAIL: parent read world_items';
  exception when insufficient_privilege then raise notice 'ok: parent cannot read world_items';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$
begin
  begin
    perform 1 from public.world_items;
    raise exception 'FAIL: child read world_items directly';
  exception when insufficient_privilege then raise notice 'ok: child reads the world only through the server';
  end;
end $$;
reset role;
delete from public.world_items;

-- 0014 (R8b): day_breaks — browsers read only (child own rows, parent own family); server writes.
reset role;
insert into public.day_breaks (family_id, child_id, local_date, started_at, planned_minutes) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, now(), 10),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', current_date, now(), 30),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', current_date, now(), 45);
select test_helpers.expect_count('family_settings break defaults (tiers + 6 per day + 180'' per run)',
  (select count(*) from public.family_settings
     where break_tiers = '[[45,10],[90,30],[120,45],[180,60]]'::jsonb and break_max_per_day = 6 and break_run_cap_minutes = 180), 2);
do $$
begin
  begin
    insert into public.day_breaks (family_id, child_id, local_date, started_at, planned_minutes)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, now(), 0);
    raise exception 'FAIL: a break of 0 minutes was stored';
  exception when check_violation then raise notice 'ok: day_breaks.planned_minutes > 0';
  end;
  begin
    insert into public.day_breaks (family_id, child_id, local_date, started_at, planned_minutes)
    values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', current_date, now(), 10);
    raise exception 'FAIL: day_breaks row with a child of another family';
  exception when foreign_key_violation then raise notice 'ok: day_breaks row must match the child family';
  end;
  begin
    update public.family_settings set break_tiers = '{"a": 1}'::jsonb where family_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: non-array break_tiers stored';
  exception when check_violation then raise notice 'ok: break_tiers must be a JSON array';
  end;
  begin
    update public.family_settings set break_max_per_day = 13 where family_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: break_max_per_day 13 stored';
  exception when check_violation then raise notice 'ok: break_max_per_day between 0 and 12';
  end;
  begin
    update public.family_settings set break_run_cap_minutes = 29 where family_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: break_run_cap_minutes 29 stored';
  exception when check_violation then raise notice 'ok: break_run_cap_minutes between 30 and 600';
  end;
end $$;
select test_helpers.expect_count('day_breaks has RLS on',
  (select count(*) from pg_class where oid = 'public.day_breaks'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('browsers may only select day_breaks',
  (select count(*) from (values ('authenticated'), ('anon')) r(rl), (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
    where has_table_privilege(r.rl, 'public.day_breaks', p.priv)), 0);
select test_helpers.expect_count('anon cannot select day_breaks', (select case when has_table_privilege('anon', 'public.day_breaks', 'SELECT') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees own day_breaks only', (select count(*) from public.day_breaks), 1);
select test_helpers.expect_count('child1 day_break is its own', (select count(*) from public.day_breaks where child_id = '00000000-0000-0000-0000-0000000000c1'), 1);
do $$
begin
  begin
    insert into public.day_breaks (family_id, child_id, local_date, started_at, planned_minutes)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, now(), 60);
    raise exception 'FAIL: child inserted into day_breaks';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert day_breaks';
  end;
  begin
    update public.day_breaks set planned_minutes = 120;
    raise exception 'FAIL: child updated day_breaks';
  exception when insufficient_privilege then raise notice 'ok: child cannot update day_breaks';
  end;
  begin
    delete from public.day_breaks;
    raise exception 'FAIL: child deleted day_breaks';
  exception when insufficient_privilege then raise notice 'ok: child cannot delete day_breaks';
  end;
  begin
    update public.family_settings set break_max_per_day = 12;
    if found then raise exception 'FAIL: child changed break_max_per_day'; end if;
    raise notice 'ok: child cannot change the break rules';
  exception when insufficient_privilege then raise notice 'ok: child cannot change the break rules';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family day_breaks (2)', (select count(*) from public.day_breaks), 2);
do $$
begin
  begin
    insert into public.day_breaks (family_id, child_id, local_date, started_at, planned_minutes)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, now(), 60);
    raise exception 'FAIL: parent inserted into day_breaks';
  exception when insufficient_privilege then raise notice 'ok: parent cannot insert day_breaks (server only)';
  end;
  begin
    update public.day_breaks set ended_at = now();
    raise exception 'FAIL: parent updated day_breaks';
  exception when insufficient_privilege then raise notice 'ok: parent cannot update day_breaks';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees no family A day_breaks', (select count(*) from public.day_breaks where family_id = '10000000-0000-0000-0000-00000000000a'), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
select test_helpers.expect_count('child of family B sees only its own day_break', (select count(*) from public.day_breaks), 1);
reset role;
delete from public.day_breaks;

-- 0015 (Đợt 3, B1): one UNFINISHED run per child / day / item, from the migration day on.
-- The cutoff in this throwaway DB is today (Asia/Ho_Chi_Minh): there were no duplicates before.
reset role;
select test_helpers.expect_count('task_runs_one_open_idx exists, unique, partial on a date literal',
  (select count(*) from pg_indexes where indexname = 'task_runs_one_open_idx'
     and indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%done_at IS NULL%' and indexdef like '%local_date >= ''____-__-__''::date%'), 1);
insert into public.homework_items (id, family_id, child_id, subject, due_date) values
  ('20000000-0000-0000-0000-000000000015', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Lý', current_date)
on conflict do nothing;
insert into public.task_templates (id, family_id, child_id, part, title, weekdays, min_minutes) values
  ('30000000-0000-0000-0000-000000000015', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'skill', 'B1 skill', '{1,2,3,4,5,6,7}', 20)
on conflict do nothing;
do $$
declare
  fam constant uuid := '10000000-0000-0000-0000-00000000000a';
  c1 constant uuid := '00000000-0000-0000-0000-0000000000c1';
  c2 constant uuid := '00000000-0000-0000-0000-0000000000c2';
  hw1 constant uuid := '20000000-0000-0000-0000-000000000001';
  hw2 constant uuid := '20000000-0000-0000-0000-000000000015';
  tpl constant uuid := '30000000-0000-0000-0000-000000000015';
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  -- Homework: a second open run of the same item, same child, same day is refused.
  insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
  values (fam, c1, today, 'homework', hw1, now());
  begin
    insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
    values (fam, c1, today, 'homework', hw1, now());
    raise exception 'FAIL: two unfinished runs of the same homework';
  exception when unique_violation then raise notice 'ok: second unfinished homework run refused (23505)';
  end;
  -- Template, the same; a finished run next to an open one is fine (R8a "Làm thêm").
  insert into public.task_runs (family_id, child_id, local_date, source, template_id, started_at, done_at)
  values (fam, c1, today, 'template', tpl, now() - interval '30 minutes', now() - interval '5 minutes');
  insert into public.task_runs (family_id, child_id, local_date, source, template_id, started_at)
  values (fam, c1, today, 'template', tpl, now());
  begin
    insert into public.task_runs (family_id, child_id, local_date, source, template_id, started_at)
    values (fam, c1, today, 'template', tpl, now());
    raise exception 'FAIL: two unfinished runs of the same template';
  exception when unique_violation then raise notice 'ok: finished + one unfinished template run allowed; a second unfinished one refused';
  end;
  -- Once the open one is finished, a new open run is allowed again.
  update public.task_runs set done_at = now() where template_id = tpl and done_at is null;
  insert into public.task_runs (family_id, child_id, local_date, source, template_id, started_at)
  values (fam, c1, today, 'template', tpl, now());
  -- Different item, other child, other day: all fine.
  insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
  values (fam, c1, today, 'homework', hw2, now());
  insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
  values (fam, c2, today, 'homework', hw1, now());
  insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
  values (fam, c1, today + 1, 'homework', hw1, now());
  -- Days before the cutoff are not covered (old duplicates stay possible and untouched).
  insert into public.task_runs (family_id, child_id, local_date, source, homework_item_id, started_at)
  values (fam, c1, today - 1, 'homework', hw1, now()), (fam, c1, today - 1, 'homework', hw1, now());
  raise notice 'ok: different items / children / days allowed; days before the cutoff unaffected';
end $$;
select test_helpers.expect_count('0015 fixture runs', (select count(*) from public.task_runs
  where homework_item_id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000015')
     or template_id = '30000000-0000-0000-0000-000000000015'), 9);
delete from public.task_runs
  where homework_item_id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000015')
     or template_id = '30000000-0000-0000-0000-000000000015';
delete from public.task_templates where id = '30000000-0000-0000-0000-000000000015';
delete from public.homework_items where id = '20000000-0000-0000-0000-000000000015';

-- 0020 "Con quên bấm Bắt đầu?": task_run_reports — browsers read only (child own rows, parent own
-- family); the server writes. Times must be ordered; one pending report per child / day / task.
reset role;
insert into public.task_templates (id, family_id, child_id, part, title, weekdays, min_minutes) values
  ('30000000-0000-0000-0000-000000000020', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'skill', 'Report skill', '{1,2,3,4,5,6,7}', 20),
  ('30000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'skill', 'Report skill B', '{1,2,3,4,5,6,7}', 20)
on conflict do nothing;
insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date, '30000000-0000-0000-0000-000000000020', now() - interval '30 minutes', now()),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', current_date, '30000000-0000-0000-0000-000000000021', now() - interval '30 minutes', now());
select test_helpers.expect_count('task_run_reports default status pending',
  (select count(*) from public.task_run_reports where status = 'pending' and decided_at is null and run_id is null), 2);
do $$
declare
  fam constant uuid := '10000000-0000-0000-0000-00000000000a';
  c1 constant uuid := '00000000-0000-0000-0000-0000000000c1';
  tpl constant uuid := '30000000-0000-0000-0000-000000000020';
  r uuid;
begin
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
    values (fam, c1, current_date - 1, tpl, now(), now() - interval '1 minute');
    raise exception 'FAIL: a report ending before it starts was stored';
  exception when check_violation then raise notice 'ok: task_run_reports.ended_at > started_at';
  end;
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at, status)
    values (fam, c1, current_date - 1, tpl, now() - interval '1 minute', now(), 'maybe');
    raise exception 'FAIL: unknown report status stored';
  exception when check_violation then raise notice 'ok: task_run_reports.status in (pending, approved, rejected)';
  end;
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
    values ('10000000-0000-0000-0000-00000000000b', c1, current_date - 1, tpl, now() - interval '1 minute', now());
    raise exception 'FAIL: task_run_reports row with a child of another family';
  exception when foreign_key_violation then raise notice 'ok: task_run_reports row must match the child family';
  end;
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
    values (fam, c1, current_date, tpl, now() - interval '50 minutes', now() - interval '40 minutes');
    raise exception 'FAIL: two pending reports for the same task and day';
  exception when unique_violation then raise notice 'ok: one pending report per child / day / task';
  end;
  -- A decided one next to a pending one is fine; approving links the server-made run.
  insert into public.task_runs (family_id, child_id, local_date, source, template_id, started_at, done_at)
  values (fam, c1, current_date, 'template', tpl, now() - interval '30 minutes', now()) returning id into r;
  update public.task_run_reports set status = 'approved', decided_at = now(), run_id = r where template_id = tpl;
  insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
  values (fam, c1, current_date, tpl, now() - interval '90 minutes', now() - interval '60 minutes');
  -- Deleting the run keeps the report (run_id set null).
  delete from public.task_runs where id = r;
  if (select count(*) from public.task_run_reports where template_id = tpl and status = 'approved' and run_id is null) <> 1 then
    raise exception 'FAIL: run_id not set null when the run is deleted';
  end if;
  raise notice 'ok: decided + pending side by side; run_id on delete set null';
end $$;
select test_helpers.expect_count('task_run_reports has RLS on',
  (select count(*) from pg_class where oid = 'public.task_run_reports'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('browsers may only select task_run_reports',
  (select count(*) from (values ('authenticated'), ('anon')) r(rl), (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
    where has_table_privilege(r.rl, 'public.task_run_reports', p.priv)), 0);
select test_helpers.expect_count('anon cannot select task_run_reports', (select case when has_table_privilege('anon', 'public.task_run_reports', 'SELECT') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees own task_run_reports only (2)', (select count(*) from public.task_run_reports), 2);
do $$
begin
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date + 1, '30000000-0000-0000-0000-000000000020', now() - interval '1 minute', now());
    raise exception 'FAIL: child inserted into task_run_reports';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert task_run_reports';
  end;
  begin
    update public.task_run_reports set status = 'approved';
    raise exception 'FAIL: child updated task_run_reports';
  exception when insufficient_privilege then raise notice 'ok: child cannot approve its own report';
  end;
  begin
    delete from public.task_run_reports;
    raise exception 'FAIL: child deleted task_run_reports';
  exception when insufficient_privilege then raise notice 'ok: child cannot delete task_run_reports';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child2 sees no sibling task_run_reports', (select count(*) from public.task_run_reports), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family task_run_reports (2)', (select count(*) from public.task_run_reports), 2);
do $$
begin
  begin
    update public.task_run_reports set status = 'approved', decided_at = now();
    raise exception 'FAIL: parent updated task_run_reports directly';
  exception when insufficient_privilege then raise notice 'ok: parent decides only through the server';
  end;
  begin
    insert into public.task_run_reports (family_id, child_id, local_date, template_id, started_at, ended_at)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', current_date + 1, '30000000-0000-0000-0000-000000000020', now() - interval '1 minute', now());
    raise exception 'FAIL: parent inserted into task_run_reports';
  exception when insufficient_privilege then raise notice 'ok: parent cannot insert task_run_reports';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees no family A task_run_reports', (select count(*) from public.task_run_reports where family_id = '10000000-0000-0000-0000-00000000000a'), 0);
reset role;
delete from public.task_run_reports;
delete from public.task_templates where id in ('30000000-0000-0000-0000-000000000020', '30000000-0000-0000-0000-000000000021');

-- Service role bypasses RLS ----------------------------------------------------
reset role;
set role service_role;
select test_helpers.expect_count('service_role sees all homework (3)', (select count(*) from public.homework_items), 3);

reset role;
-- 0022 Thời khóa biểu: parents read/write the family's; a child only reads their own.
insert into public.timetables (family_id, child_id, valid_from, label, periods) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-09', '6A6', '[{"day":1,"session":"am","n":1,"subject":"Toán"}]'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', '2026-11-09', '9A13', '[]'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', '2026-11-09', 'B', '[]');
do $$
begin
  begin
    insert into public.timetables (family_id, child_id, valid_from) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-09');
    raise exception 'FAIL: two timetables with the same start';
  exception when unique_violation then raise notice 'ok: one timetable per child and start day';
  end;
  begin
    insert into public.timetables (family_id, child_id, valid_from) values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', '2026-12-01');
    raise exception 'FAIL: timetable for a child of another family';
  exception when foreign_key_violation then raise notice 'ok: timetable child must be in the row family';
  end;
  begin
    insert into public.timetables (family_id, child_id, valid_from, periods) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-12-01', '{}');
    raise exception 'FAIL: periods not an array';
  exception when check_violation then raise notice 'ok: periods must be an array';
  end;
end $$;
select test_helpers.expect_count('timetables has RLS on', (select count(*) from pg_class where oid = 'public.timetables'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon has no timetables access', (select case when has_table_privilege('anon', 'public.timetables', 'SELECT') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees only own timetable', (select count(*) from public.timetables), 1);
do $$
begin
  begin
    update public.timetables set label = 'x';
    if (select count(*) from public.timetables where label = 'x') > 0 then raise exception 'FAIL: child updated a timetable'; end if;
    raise notice 'ok: child update touches nothing';
  exception when insufficient_privilege then raise notice 'ok: child cannot update timetables';
  end;
  begin
    insert into public.timetables (family_id, child_id, valid_from) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2027-01-01');
    raise exception 'FAIL: child inserted a timetable';
  exception when insufficient_privilege then raise notice 'ok: child cannot insert timetables';
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family timetables (2)', (select count(*) from public.timetables), 2);
insert into public.timetables (family_id, child_id, valid_from, label) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2027-02-01', 'mới');
update public.timetables set label = '6A6 mới' where label = 'mới';
select test_helpers.expect_count('parentA added and edited a version', (select count(*) from public.timetables where label = '6A6 mới'), 1);
do $$
begin
  begin
    insert into public.timetables (family_id, child_id, valid_from) values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', '2027-02-01');
    raise exception 'FAIL: parentA wrote into family B';
  exception when insufficient_privilege then raise notice 'ok: parentA cannot write family B timetables';
  end;
end $$;
delete from public.timetables where label = '6A6 mới';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B timetable', (select count(*) from public.timetables), 1);

reset role;
-- 0025 Lịch học con tự quản: parents + the child read; only the server (service_role) writes.
insert into public.extra_classes (family_id, child_id, subject, sessions, place) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Văn', '[{"day":2,"start":"15:30","end":"17:00"}]', 'home'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'Tiếng Anh', '[{"day":4,"start":"20:30","end":"22:30"}]', 'online'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'Toán', '[]', 'center');
insert into public.subject_prefs (family_id, child_id, subject_key, label, color, bring) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'toan', 'Toán', '#3B6FB6', 'Thước, compa');
update public.timetables set updated_by = '00000000-0000-0000-0000-0000000000c1' where child_id = '00000000-0000-0000-0000-0000000000c1';
do $$
begin
  begin
    insert into public.extra_classes (family_id, child_id, subject, place) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Văn', 'moon');
    raise exception 'FAIL: bad place accepted';
  exception when check_violation then raise notice 'ok: place is one of home/center/online';
  end;
  begin
    insert into public.extra_classes (family_id, child_id, subject) values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', 'Văn');
    raise exception 'FAIL: extra class for a child of another family';
  exception when foreign_key_violation then raise notice 'ok: extra class child must be in the row family';
  end;
  begin
    insert into public.extra_classes (family_id, child_id, subject, sessions) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Văn', '{}');
    raise exception 'FAIL: sessions not an array';
  exception when check_violation then raise notice 'ok: sessions must be an array';
  end;
  begin
    insert into public.subject_prefs (family_id, child_id, subject_key, color) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'van', 'red');
    raise exception 'FAIL: bad colour accepted';
  exception when check_violation then raise notice 'ok: colour is #RRGGBB or empty';
  end;
end $$;
select test_helpers.expect_count('extra_classes has RLS on', (select count(*) from pg_class where oid = 'public.extra_classes'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('subject_prefs has RLS on', (select count(*) from pg_class where oid = 'public.subject_prefs'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon has no extra_classes access', (select case when has_table_privilege('anon', 'public.extra_classes', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot insert extra_classes', (select case when has_table_privilege('authenticated', 'public.extra_classes', 'INSERT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot update subject_prefs', (select case when has_table_privilege('authenticated', 'public.subject_prefs', 'UPDATE') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees only own extra classes', (select count(*) from public.extra_classes), 1);
select test_helpers.expect_count('child1 sees own subject prefs', (select count(*) from public.subject_prefs), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child2 sees no subject prefs of child1', (select count(*) from public.subject_prefs), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family extra classes (2)', (select count(*) from public.extra_classes), 2);
select test_helpers.expect_count('parentA sees the family subject prefs (1)', (select count(*) from public.subject_prefs), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B extra classes (1)', (select count(*) from public.extra_classes), 1);
select test_helpers.expect_count('parentB sees no family A subject prefs', (select count(*) from public.subject_prefs), 0);

reset role;
-- 0026 Chuẩn bị cho ngày mai: parents + the child read; only the server (service_role) writes.
insert into public.prep_checks (family_id, child_id, for_date, ticked) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-27', '{books,uniform}'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', '2026-11-27', '{}');
do $$
begin
  begin
    insert into public.prep_checks (family_id, child_id, for_date) values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', '2026-11-28');
    raise exception 'FAIL: prep check for a child of another family';
  exception when foreign_key_violation then raise notice 'ok: prep check child must be in the row family';
  end;
  begin
    insert into public.prep_checks (family_id, child_id, for_date, ticked) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '2026-11-29', (select array_agg(g::text) from generate_series(1, 21) g));
    raise exception 'FAIL: 21 ticks accepted';
  exception when check_violation then raise notice 'ok: at most 20 ticks';
  end;
end $$;
select test_helpers.expect_count('prep_checks has RLS on', (select count(*) from pg_class where oid = 'public.prep_checks'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon has no prep_checks access', (select case when has_table_privilege('anon', 'public.prep_checks', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot insert prep_checks', (select case when has_table_privilege('authenticated', 'public.prep_checks', 'INSERT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot update prep_checks', (select case when has_table_privilege('authenticated', 'public.prep_checks', 'UPDATE') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees own prep check', (select count(*) from public.prep_checks), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child2 sees no prep check of child1', (select count(*) from public.prep_checks), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees the family prep checks (1)', (select count(*) from public.prep_checks), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B prep checks (1)', (select count(*) from public.prep_checks), 1);

reset role;
-- 0028 night lock: defaults 00:00 → 07:00 for every family.
select test_helpers.expect_count('family_settings night lock defaults (00:00 → 07:00)',
  (select count(*) from public.family_settings where night_lock_from = '00:00'::time and night_lock_to = '07:00'::time), 2);

reset role;
-- 0029 study apps (Ôn tập trong Launcher): parents of the family manage; a child reads only the
-- ACTIVE apps meant for them or for the whole family; nobody sees another family's apps or files.
insert into public.study_apps (family_id, child_id, slug, title, file_path, active) values
  ('10000000-0000-0000-0000-00000000000a', null, 'lap-phuong-trinh', 'Lập phương trình', '10000000-0000-0000-0000-00000000000a/lap-phuong-trinh-aaaa.html', true),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'so-nguyen', 'Số nguyên', '10000000-0000-0000-0000-00000000000a/so-nguyen-bbbb.html', true),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'tat-roi', 'Đã tắt', '10000000-0000-0000-0000-00000000000a/tat-roi-cccc.html', false),
  ('10000000-0000-0000-0000-00000000000b', null, 'cua-nha-b', 'Của nhà B', '10000000-0000-0000-0000-00000000000b/cua-nha-b-dddd.html', true);
insert into storage.objects (bucket_id, name) values
  ('study-apps', '10000000-0000-0000-0000-00000000000a/lap-phuong-trinh-aaaa.html'),
  ('study-apps', '10000000-0000-0000-0000-00000000000b/cua-nha-b-dddd.html');
do $$
begin
  begin
    insert into public.study_apps (family_id, child_id, slug, title, file_path) values
      ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1', 'lech-nha', 'x', '10000000-0000-0000-0000-00000000000b/lech-nha-x.html');
    raise exception 'FAIL: study app of family B for a child of family A accepted';
  exception when foreign_key_violation then raise notice 'ok: study app child belongs to the same family';
  end;
  begin
    insert into public.study_apps (family_id, slug, title, file_path) values
      ('10000000-0000-0000-0000-00000000000a', 'lap-phuong-trinh', 'Trùng', '10000000-0000-0000-0000-00000000000a/lap-phuong-trinh-eeee.html');
    raise exception 'FAIL: duplicate study app slug accepted';
  exception when unique_violation then raise notice 'ok: one slug per family';
  end;
  begin
    insert into public.study_apps (family_id, slug, title, file_path) values
      ('10000000-0000-0000-0000-00000000000a', 'Bad Slug', 'x', '10000000-0000-0000-0000-00000000000a/bad.html');
    raise exception 'FAIL: bad study app slug accepted';
  exception when check_violation then raise notice 'ok: study app slug format checked';
  end;
end $$;
select test_helpers.expect_count('study_apps has RLS on', (select count(*) from pg_class where oid = 'public.study_apps'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon has no study_apps access', (select case when has_table_privilege('anon', 'public.study_apps', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('study-apps bucket is private', (select count(*) from storage.buckets where id = 'study-apps' and public = false), 1);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child1 sees family app + own app (2)', (select count(*) from public.study_apps), 2);
select test_helpers.expect_count('child1 reads the family app file (1)', (select count(*) from storage.objects where bucket_id = 'study-apps'), 1);
do $$
begin
  insert into public.study_apps (family_id, slug, title, file_path) values
    ('10000000-0000-0000-0000-00000000000a', 'con-tu-them', 'x', '10000000-0000-0000-0000-00000000000a/con-tu-them-x.html');
  raise exception 'FAIL: child inserted a study app';
exception when insufficient_privilege then raise notice 'ok: child cannot add a study app';
end $$;
update public.study_apps set active = true where slug = 'tat-roi';
do $$
begin
  insert into storage.objects (bucket_id, name) values ('study-apps', '10000000-0000-0000-0000-00000000000a/con-tai-len-x.html');
  raise exception 'FAIL: child uploaded a study app file';
exception when insufficient_privilege then raise notice 'ok: child cannot upload a study app file';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child2 sees only the family app (own one is off) (1)', (select count(*) from public.study_apps), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
select test_helpers.expect_count('child of B sees only family B app (1)', (select count(*) from public.study_apps), 1);
select test_helpers.expect_count('child of B reads no family A file', (select count(*) from storage.objects where bucket_id = 'study-apps' and name like '10000000-0000-0000-0000-00000000000a/%'), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees all family A apps, also off ones (3)', (select count(*) from public.study_apps), 3);
insert into public.study_apps (family_id, slug, title, file_path) values
  ('10000000-0000-0000-0000-00000000000a', 'bo-me-them', 'Bố mẹ thêm', '10000000-0000-0000-0000-00000000000a/bo-me-them-ffff.html');
insert into storage.objects (bucket_id, name) values ('study-apps', '10000000-0000-0000-0000-00000000000a/bo-me-them-ffff.html');
select test_helpers.expect_count('parentA added an app (4)', (select count(*) from public.study_apps), 4);
do $$
begin
  insert into public.study_apps (family_id, slug, title, file_path) values
    ('10000000-0000-0000-0000-00000000000b', 'sang-nha-b', 'x', '10000000-0000-0000-0000-00000000000b/sang-nha-b-x.html');
  raise exception 'FAIL: parentA added an app to family B';
exception when insufficient_privilege then raise notice 'ok: parentA cannot add an app to family B';
end $$;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('study-apps', '10000000-0000-0000-0000-00000000000b/sang-nha-b-x.html');
  raise exception 'FAIL: parentA uploaded into family B folder';
exception when insufficient_privilege then raise notice 'ok: parentA cannot upload into family B folder';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B apps (1)', (select count(*) from public.study_apps), 1);

reset role;
select test_helpers.expect_count('child update of an off app changed nothing', (select count(*) from public.study_apps where slug = 'tat-roi' and active), 0);

reset role;
-- 0031 Luôn chặn: parents of the family read / add / remove; children and other families nothing.
select test_helpers.expect_count('seeded family A has the 6 default always-block rows', (select count(*) from public.always_block_entries where family_id = '10000000-0000-0000-0000-00000000000a'), 6);
delete from public.always_block_entries; -- throwaway test database: start the RLS checks from a known state
insert into public.always_block_entries (family_id, domain) values
  ('10000000-0000-0000-0000-00000000000a', 'grok.com'),
  ('10000000-0000-0000-0000-00000000000b', 'character.ai');
do $$
begin
  insert into public.always_block_entries (family_id, domain) values ('10000000-0000-0000-0000-00000000000a', 'Bad Domain!');
  raise exception 'FAIL: malformed always-block domain accepted';
exception when check_violation then raise notice 'ok: always-block domain must be a normalised host';
end $$;
select test_helpers.expect_count('always_block_entries has RLS on', (select count(*) from pg_class where oid = 'public.always_block_entries'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon has no always_block access', (select case when has_table_privilege('anon', 'public.always_block_entries', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot update always_block', (select case when has_table_privilege('authenticated', 'public.always_block_entries', 'UPDATE') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child sees no always-block rows', (select count(*) from public.always_block_entries), 0);
do $$
begin
  insert into public.always_block_entries (family_id, domain) values ('10000000-0000-0000-0000-00000000000a', 'poki.com');
  raise exception 'FAIL: child added an always-block row';
exception when insufficient_privilege then raise notice 'ok: child cannot add an always-block row';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees family A always-block rows (1)', (select count(*) from public.always_block_entries), 1);
insert into public.always_block_entries (family_id, domain) values ('10000000-0000-0000-0000-00000000000a', 'janitorai.com');
select test_helpers.expect_count('parentA added an always-block row (2)', (select count(*) from public.always_block_entries), 2);
do $$
begin
  insert into public.always_block_entries (family_id, domain) values ('10000000-0000-0000-0000-00000000000b', 'grok.com');
  raise exception 'FAIL: parentA added an always-block row to family B';
exception when insufficient_privilege then raise notice 'ok: parentA cannot add to family B';
end $$;
delete from public.always_block_entries where domain = 'grok.com';
select test_helpers.expect_count('parentA removed grok.com (1 left)', (select count(*) from public.always_block_entries), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB still sees family B row (1)', (select count(*) from public.always_block_entries), 1);

reset role;
select test_helpers.expect_count('parentA delete did not touch family B', (select count(*) from public.always_block_entries where family_id = '10000000-0000-0000-0000-00000000000b'), 1);
select test_helpers.expect_count('ext_version column exists', (select count(*) from information_schema.columns where table_name = 'extension_devices' and column_name = 'ext_version'), 1);

reset role;
-- 0032 Sổ học tập: only the server writes lines; the child reads own, parents read the family and add reviews.
insert into public.study_log (id, family_id, child_id, source, report_key, title, active_minutes, provenance, local_date, occurred_at) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'english', 'en-r1', 'Unit 5 · Reading', 45, 'app', current_date, now()),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'self', 'self-1', 'Học thêm ở trung tâm', 60, 'self', current_date, now()),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'school', 'sch-1', 'Văn', 0, 'parent', current_date, now());
do $$
begin
  insert into public.study_log (family_id, child_id, source, report_key, title, active_minutes, provenance, local_date, occurred_at)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'english', 'en-r1', 'Gửi lại', 45, 'app', current_date, now());
  raise exception 'FAIL: the same report was logged twice';
exception when unique_violation then raise notice 'ok: a report key is logged once';
end $$;
do $$
begin
  update public.study_log set active_minutes = 90 where id = '30000000-0000-0000-0000-000000000001';
  raise exception 'FAIL: a study_log line was changed';
exception when insufficient_privilege then raise notice 'ok: study_log is append-only';
end $$;
do $$
begin
  insert into public.study_log (family_id, child_id, source, report_key, title, active_minutes, provenance, local_date, occurred_at)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', 'english', 'x', 'Sai nhà', 5, 'app', current_date, now());
  raise exception 'FAIL: a line for a child of another family was accepted';
exception when foreign_key_violation then raise notice 'ok: the child belongs to the line''s family';
end $$;
do $$
begin
  insert into public.study_log (family_id, child_id, source, report_key, title, active_minutes, provenance, local_date, occurred_at)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'english', 'big', 'Quá dài', 181, 'app', current_date, now());
  raise exception 'FAIL: 181 active minutes accepted';
exception when check_violation then raise notice 'ok: at most 180 active minutes';
end $$;
select test_helpers.expect_count('study_log has RLS on', (select count(*) from pg_class where oid = 'public.study_log'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('study_log_reviews has RLS on', (select count(*) from pg_class where oid = 'public.study_log_reviews'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon cannot read study_log', (select case when has_table_privilege('anon', 'public.study_log', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot insert study_log', (select case when has_table_privilege('authenticated', 'public.study_log', 'INSERT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot update reviews', (select case when has_table_privilege('authenticated', 'public.study_log_reviews', 'UPDATE') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child 1 sees only own study lines (1)', (select count(*) from public.study_log), 1);
do $$
begin
  insert into public.study_log_reviews (family_id, log_id, decision) values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'confirmed');
  raise exception 'FAIL: a child reviewed a study line';
exception when insufficient_privilege then raise notice 'ok: a child cannot review';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA sees family A study lines (2)', (select count(*) from public.study_log), 2);
insert into public.study_log_reviews (family_id, log_id, decision) values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000002', 'confirmed');
select test_helpers.expect_count('parentA confirmed the self-reported line', (select count(*) from public.study_log_reviews where created_by = '00000000-0000-0000-0000-0000000000a1'), 1);
do $$
begin
  insert into public.study_log_reviews (family_id, log_id, decision) values ('10000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-000000000003', 'rejected');
  raise exception 'FAIL: parentA reviewed a family B line';
exception when insufficient_privilege then raise notice 'ok: parentA cannot review family B';
end $$;
do $$
begin
  insert into public.study_log_reviews (family_id, log_id, decision) values ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000003', 'rejected');
  raise exception 'FAIL: a review was tied to a line of another family';
exception when foreign_key_violation then raise notice 'ok: a review belongs to its line''s family';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child 2 sees the review of own line (1)', (select count(*) from public.study_log_reviews), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child 1 sees no review of another child', (select count(*) from public.study_log_reviews), 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B lines (1)', (select count(*) from public.study_log), 1);
select test_helpers.expect_count('parentB sees no family A review', (select count(*) from public.study_log_reviews), 0);

reset role;
-- 0034 Bàn làm việc switch (H2a): one per family, off by default.
select test_helpers.expect_count('family_settings desk_enabled is off by default',
  (select count(*) from public.family_settings where desk_enabled = false), 2);

reset role;
-- 0035 Đồng bộ tiến độ ôn tập (H6a): only the server writes events; everyone reads own rows,
-- parents read the family; append-only; the same event twice is one row.
insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'e1', 1765000000000, '{"id":"e1","ts":1765000000000,"q":1}'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'e2', 1765000000500, '{"id":"e2","ts":1765000000500,"q":2}'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'hk1-toan-9', 'e1', 1765000000000, '{"id":"e1","ts":1765000000000,"q":1}'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'hk1-toan-9', 'p1', 1765000000000, '{"id":"p1","ts":1765000000000}'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'hk1-toan-9', 'e1', 1765000000000, '{"id":"e1","ts":1765000000000}');
insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'e2', 1765000000500, '{"id":"e2","ts":1765000000500,"q":2}'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'e3', 1765000000900, '{"id":"e3","ts":1765000000900,"q":3}')
on conflict do nothing;
select test_helpers.expect_count('progress: a resent event is one row, the new one is added (3)',
  (select count(*) from public.study_app_progress where profile_id = '00000000-0000-0000-0000-0000000000c1'), 3);
do $$
begin
  update public.study_app_progress set ts = 1 where event_id = 'e1';
  raise exception 'FAIL: a progress event was changed';
exception when insufficient_privilege then raise notice 'ok: study_app_progress is append-only';
end $$;
do $$
begin
  insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', 'hk1-toan-9', 'x1', 1, '{}');
  raise exception 'FAIL: progress of a child of another family was accepted';
exception when foreign_key_violation then raise notice 'ok: the profile belongs to the row''s family';
end $$;
do $$
begin
  insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'Bad-ID', 1, '{}');
  raise exception 'FAIL: a malformed event id was accepted';
exception when check_violation then raise notice 'ok: event id is a-z0-9, at most 40';
end $$;
do $$
begin
  insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'hk1-toan-9', 'big', 1,
          jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 200) i)));
  raise exception 'FAIL: an event over 2 KB was accepted';
exception when check_violation then raise notice 'ok: an event is at most 2 KB';
end $$;
select test_helpers.expect_count('study_app_progress has RLS on', (select count(*) from pg_class where oid = 'public.study_app_progress'::regclass and relrowsecurity), 1);
select test_helpers.expect_count('anon cannot read progress', (select case when has_table_privilege('anon', 'public.study_app_progress', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot insert progress', (select case when has_table_privilege('authenticated', 'public.study_app_progress', 'INSERT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot update progress', (select case when has_table_privilege('authenticated', 'public.study_app_progress', 'UPDATE') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot delete progress', (select case when has_table_privilege('authenticated', 'public.study_app_progress', 'DELETE') then 1 else 0 end), 0);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('child 1 sees only own progress (3)', (select count(*) from public.study_app_progress), 3);
do $$
begin
  insert into public.study_app_progress (family_id, profile_id, slug, event_id, ts, ev)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'hk1-toan-9', 'evil', 1, '{}');
  raise exception 'FAIL: child 1 wrote progress for child 2';
exception when insufficient_privilege then raise notice 'ok: a child cannot write progress directly';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('child 2 sees only own progress, not child 1 (1)', (select count(*) from public.study_app_progress), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select test_helpers.expect_count('parentA reads the family progress (5)', (select count(*) from public.study_app_progress), 5);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('parentB sees only family B progress (1)', (select count(*) from public.study_app_progress), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
select test_helpers.expect_count('child of B sees only own progress (1)', (select count(*) from public.study_app_progress), 1);

-- 0037 Đợt 3: task_templates.active_from / active_until — the parent sets a range, a reversed
-- range is refused, a child still cannot write.
reset role;
insert into public.task_templates (id, family_id, child_id, part, title, weekdays, min_minutes) values
  ('30000000-0000-0000-0000-000000000037', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'extra', 'Ôn thi range', '{1,2,3,4,5,6,7}', 20)
on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
update public.task_templates set active_from = '2026-12-15', active_until = '2026-12-20' where id = '30000000-0000-0000-0000-000000000037';
select test_helpers.expect_count('parentA sets a date range (1)',
  (select count(*) from public.task_templates where id = '30000000-0000-0000-0000-000000000037' and active_from = '2026-12-15' and active_until = '2026-12-20'), 1);
do $$
begin
  update public.task_templates set active_from = '2026-12-21' where id = '30000000-0000-0000-0000-000000000037';
  raise exception 'FAIL: reversed date range accepted';
exception when check_violation then raise notice 'ok: active_from after active_until refused';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
update public.task_templates set active_until = '2027-01-31' where id = '30000000-0000-0000-0000-000000000037';
reset role;
select test_helpers.expect_count('a child cannot change the range (still 20/12)',
  (select count(*) from public.task_templates where id = '30000000-0000-0000-0000-000000000037' and active_until = '2026-12-20'), 1);
delete from public.task_templates where id = '30000000-0000-0000-0000-000000000037';

-- 0038 Lịch Hôm nay của cả nhà: parents import a plan in one call (plan_import), a re-import
-- updates content but keeps the status; a child reads only own items/patterns and cannot write.
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into public.plan_child_keys (family_id, key, child_id) values
  ('10000000-0000-0000-0000-00000000000a', 'con-a', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-00000000000a', 'con-b', '00000000-0000-0000-0000-0000000000c2');
select test_helpers.expect_count('plan: parentA saved 2 child keys', (select count(*) from public.plan_child_keys), 2);
select public.plan_import(
  '{"source":"xuong","from_date":"2026-12-14","to_date":"2026-12-24","mistakes":[{"id":"m1"}]}'::jsonb,
  '[{"child_id":"00000000-0000-0000-0000-0000000000c1","pattern":"repeat","pattern_key":"r1","weekday":2,"starts":"20:30","ends":"22:00","kind":"online","content":"Lớp online"},
    {"child_id":"00000000-0000-0000-0000-0000000000c2","pattern":"week","weekday":1,"shift":1,"starts":"19:30","ends":"20:10","kind":"xuong","content":"Gói gần nhất"}]'::jsonb,
  '[{"item_id":"d1-a-ca1","child_id":"00000000-0000-0000-0000-0000000000c1","local_date":"2026-12-14","shift":1,"starts":"19:30","ends":"20:10","kind":"me","content":"v1","owner":"me"},
    {"item_id":"d1-b-ca1","child_id":"00000000-0000-0000-0000-0000000000c2","local_date":"2026-12-14","shift":1,"starts":"19:30","ends":"20:10","kind":"xuong","content":"v1","slug":"hk1-khtn-6","can_yield":true}]'::jsonb);
select test_helpers.expect_count('plan: 2 items after the first import', (select count(*) from public.plan_items), 2);
update public.plan_items set status = 'xong', status_by = auth.uid(), status_at = now() where item_id = 'd1-a-ca1';
select test_helpers.expect_count('plan: re-import reports 1 new + 1 updated',
  (select count(*) from (select public.plan_import(
    '{"from_date":"2026-12-14","to_date":"2026-12-24"}'::jsonb, '[]'::jsonb,
    '[{"item_id":"d1-a-ca1","child_id":"00000000-0000-0000-0000-0000000000c1","local_date":"2026-12-14","starts":"19:30","ends":"20:15","kind":"me","content":"v2","owner":"me"},
      {"item_id":"d2-a-ca1","child_id":"00000000-0000-0000-0000-0000000000c1","local_date":"2026-12-15","starts":"19:30","ends":"20:10","kind":"de","content":"v1"}]'::jsonb) as r) x
   where (r->>'inserted')::int = 1 and (r->>'updated')::int = 1), 1);
select test_helpers.expect_count('plan: re-import updated content and kept "xong"',
  (select count(*) from public.plan_items where item_id = 'd1-a-ca1' and content = 'v2' and ends = '20:15' and status = 'xong'), 1);
select test_helpers.expect_count('plan: 2 imports kept', (select count(*) from public.plan_imports), 2);
do $$
begin
  perform public.plan_import('{"from_date":"2026-12-14","to_date":"2026-12-24"}'::jsonb, '[]'::jsonb,
    '[{"item_id":"x","child_id":"00000000-0000-0000-0000-0000000000d1","local_date":"2026-12-14","starts":"19:30","ends":"20:10","kind":"me"}]'::jsonb);
  raise exception 'FAIL: a plan item for a child of another family was accepted';
exception when foreign_key_violation then raise notice 'ok: a plan item belongs to a child of the family';
end $$;
do $$
begin
  perform public.plan_import('{"from_date":"2026-12-14","to_date":"2026-12-24"}'::jsonb, '[]'::jsonb,
    '[{"item_id":"y","child_id":"00000000-0000-0000-0000-0000000000c1","local_date":"2026-12-14","starts":"20:10","ends":"19:30","kind":"me"}]'::jsonb);
  raise exception 'FAIL: an item ending before it starts was accepted';
exception when check_violation then raise notice 'ok: a plan item ends after it starts';
end $$;
do $$
begin
  update public.plan_items set status = 'bo' where item_id = 'd2-a-ca1';
  raise exception 'FAIL: an unknown status was accepted';
exception when check_violation then raise notice 'ok: plan status is chua/dang/xong/doi';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select test_helpers.expect_count('plan: child 1 sees only own items (2)', (select count(*) from public.plan_items), 2);
select test_helpers.expect_count('plan: child 1 sees only own patterns (1)', (select count(*) from public.plan_patterns), 1);
select test_helpers.expect_count('plan: a child sees no import row', (select count(*) from public.plan_imports), 0);
select test_helpers.expect_count('plan: a child sees no child keys', (select count(*) from public.plan_child_keys), 0);
update public.plan_items set status = 'xong' where item_id = 'd2-a-ca1';
do $$
begin
  perform public.plan_import('{"from_date":"2026-12-14","to_date":"2026-12-24"}'::jsonb, '[]'::jsonb, '[]'::jsonb);
  raise exception 'FAIL: a child imported a plan';
exception when insufficient_privilege then raise notice 'ok: a child cannot import a plan';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select test_helpers.expect_count('plan: child 2 sees only own item (1)', (select count(*) from public.plan_items), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select test_helpers.expect_count('plan: parentB sees no family A item', (select count(*) from public.plan_items), 0);
select test_helpers.expect_count('plan: parentB sees no family A import', (select count(*) from public.plan_imports), 0);
reset role;
select test_helpers.expect_count('plan: a child could not change a status directly',
  (select count(*) from public.plan_items where item_id = 'd2-a-ca1' and status = 'chua'), 1);
select test_helpers.expect_count('plan tables have RLS on',
  (select count(*) from pg_class where oid in ('public.plan_items'::regclass, 'public.plan_imports'::regclass, 'public.plan_patterns'::regclass, 'public.plan_child_keys'::regclass) and relrowsecurity), 4);
select test_helpers.expect_count('anon cannot read plan items', (select case when has_table_privilege('anon', 'public.plan_items', 'SELECT') then 1 else 0 end), 0);
select test_helpers.expect_count('authenticated cannot delete plan items', (select case when has_table_privilege('authenticated', 'public.plan_items', 'DELETE') then 1 else 0 end), 0);

reset role;
drop schema test_helpers cascade;
\echo RLS OK
