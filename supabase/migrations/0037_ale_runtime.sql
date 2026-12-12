-- 0037 ALE runtime (ALE-DEV-05): who may do what, which child studies which program, content review
-- decisions, the child's submitted answers and their checks. Builds on 0036 (catalog).
--
-- Decisions (parent, 12/12/2026): parent = owner + reviewer, child = student, granted EXPLICITLY in
-- ale.memberships (never inferred from profiles.role); the Launcher pattern for access: browsers may
-- only SELECT their own rows (child) or their family's rows (parent) through RLS; every write goes
-- through a server route with service_role after the route has checked the session and the grants.
-- No answer key, no catalog table is readable by a browser (0036 unchanged).
--
-- Append-only: a submitted answer never changes; a check (self or parent) is a new revision that
-- supersedes the previous one; a grant / enrollment ends by setting ended_at, never by deleting.
-- ADDITIVE and idempotent. Nothing existing is changed.

grant usage on schema ale to authenticated;

-- Helpers for policies (same shape as tutor.is_own_child / tutor.is_family_parent).
create or replace function ale.is_self(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_user = auth.uid()
$$;
create or replace function ale.is_family_parent(p_family uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.auth_role() = 'parent' and p_family = public.auth_family_id()
$$;
revoke all on function ale.is_self(uuid) from public, anon;
revoke all on function ale.is_family_parent(uuid) from public, anon;
grant execute on function ale.is_self(uuid) to authenticated, service_role;
grant execute on function ale.is_family_parent(uuid) to authenticated, service_role;

-- 1. Grants -------------------------------------------------------------------------------------------
create table if not exists ale.memberships (
  family_id  uuid not null,
  user_id    uuid not null,
  role       text not null check (role in ('owner', 'reviewer', 'student')),
  granted_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  ended_at   timestamptz,
  primary key (family_id, user_id, role),
  constraint memberships_user_family_fk foreign key (user_id, family_id) references public.profiles (id, family_id)
);

create table if not exists ale.enrollments (
  family_id   uuid not null,
  student_id  uuid not null,
  program_id  text not null,
  approved_by uuid not null references public.profiles (id),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  primary key (family_id, student_id, program_id),
  constraint enrollments_student_fk foreign key (family_id, student_id, role_student) references ale.memberships (family_id, user_id, role),
  constraint enrollments_program_fk foreign key (family_id, program_id) references ale.programs (family_id, program_id),
  role_student text not null default 'student' check (role_student = 'student')
);

-- 2. Content review decisions (parent approves a skill's questions as a group) --------------------------
create table if not exists ale.review_decisions (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id),
  program_id  text not null,
  skill_id    text,
  decision    text not null check (decision in ('approve_publish', 'retire')),
  version_ids text[] not null check (cardinality(version_ids) between 1 and 500),
  decided_by  uuid not null references public.profiles (id),
  note        text check (note is null or char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  constraint review_decisions_program_fk foreign key (family_id, program_id) references ale.programs (family_id, program_id)
);

-- 3. Attempts: one submitted answer to one exact question version -------------------------------------
create table if not exists ale.attempts (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null,
  student_id        uuid not null,
  program_id        text not null,
  version_id        text not null,
  normalized_sha256 text not null,          -- the exact content the child saw (frozen)
  client_key        text not null,          -- idempotency: the same submit sent twice is stored once
  response          jsonb not null,         -- {"text": "..."} and/or {"option_id": "B"}
  started_at        timestamptz,
  submitted_at      timestamptz not null default now(),
  constraint attempts_client_key unique (family_id, student_id, client_key),
  constraint attempts_scope unique (id, family_id, student_id),
  constraint attempts_client_key_format check (client_key ~ '^[a-z0-9-]{8,64}$'),
  constraint attempts_response_size check (pg_column_size(response) <= 24000),
  constraint attempts_enrollment_fk foreign key (family_id, student_id, program_id) references ale.enrollments (family_id, student_id, program_id),
  constraint attempts_question_fk foreign key (family_id, version_id, program_id) references ale.question_versions (family_id, version_id, program_id)
);
create index if not exists attempts_student_idx on ale.attempts (family_id, student_id, submitted_at desc);
create index if not exists attempts_version_idx on ale.attempts (family_id, version_id);

-- 4. Checks of an attempt, per criterion: 'auto' (the server marks a choice item against the key),
--    'self' (the child compares with the solution), 'parent' (the parent confirms) ----------------------
create table if not exists ale.attempt_reviews (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null,
  student_id  uuid not null,
  attempt_id  uuid not null,
  kind        text not null check (kind in ('auto', 'self', 'parent')),
  revision    integer not null check (revision >= 1),
  reviewer_id uuid references public.profiles (id),  -- null only for 'auto' (server-marked choice item)
  scores      jsonb not null,               -- {"R1": 20, "R2": null, ...}; null = not observed
  total       numeric not null check (total >= 0),
  note        text check (note is null or char_length(note) <= 1000),
  created_at  timestamptz not null default now(),
  constraint attempt_reviews_revision unique (attempt_id, kind, revision),
  constraint attempt_reviews_reviewer check ((kind = 'auto') = (reviewer_id is null)),
  constraint attempt_reviews_attempt_fk foreign key (attempt_id, family_id, student_id) references ale.attempts (id, family_id, student_id)
);
create index if not exists attempt_reviews_attempt_idx on ale.attempt_reviews (attempt_id, kind, revision desc);

-- Scores must match the frozen rubric of the question: known criteria only, 0..max, total = sum.
create or replace function ale.check_review_scores()
returns trigger language plpgsql set search_path = pg_catalog, ale as $$
declare
  v_version text;
  k text;
  val jsonb;
  mx numeric;
  sum_scores numeric := 0;
begin
  select version_id into v_version from ale.attempts where id = new.attempt_id;
  if jsonb_typeof(new.scores) <> 'object' or new.scores = '{}'::jsonb then
    raise exception 'ale.attempt_reviews: scores must be a non-empty object' using errcode = 'check_violation';
  end if;
  for k, val in select * from jsonb_each(new.scores) loop
    select max_score into mx from ale.rubric_criteria
     where family_id = new.family_id and version_id = v_version and criterion_id = k;
    if mx is null then
      raise exception 'ale.attempt_reviews: unknown criterion %', k using errcode = 'check_violation';
    end if;
    if jsonb_typeof(val) = 'null' then
      continue;
    end if;
    if jsonb_typeof(val) <> 'number' or (val #>> '{}')::numeric < 0 or (val #>> '{}')::numeric > mx then
      raise exception 'ale.attempt_reviews: score of % must be between 0 and %', k, mx using errcode = 'check_violation';
    end if;
    sum_scores := sum_scores + (val #>> '{}')::numeric;
  end loop;
  if sum_scores <> new.total then
    raise exception 'ale.attempt_reviews: total % is not the sum of the scores %', new.total, sum_scores using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function ale.check_review_scores() from public;

drop trigger if exists check_scores on ale.attempt_reviews;
create trigger check_scores before insert on ale.attempt_reviews for each row execute function ale.check_review_scores();

-- 5. Append-only (reuses 0036 guards) -------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['review_decisions', 'attempts', 'attempt_reviews'] loop
    execute format('drop trigger if exists append_only on ale.%I', t);
    execute format('create trigger append_only before update or delete on ale.%I for each row execute function ale.guard_append_only()', t);
    execute format('drop trigger if exists no_truncate on ale.%I', t);
    execute format('create trigger no_truncate before truncate on ale.%I for each statement execute function ale.guard_no_truncate()', t);
  end loop;
  -- Grants and enrollments end by setting ended_at, never by deleting; other columns never change.
  foreach t in array array['memberships', 'enrollments'] loop
    execute format('drop trigger if exists append_only on ale.%I', t);
    execute format('create trigger append_only before update or delete on ale.%I for each row execute function ale.guard_append_only(''ended_at'')', t);
    execute format('drop trigger if exists no_truncate on ale.%I', t);
    execute format('create trigger no_truncate before truncate on ale.%I for each statement execute function ale.guard_no_truncate()', t);
  end loop;
end $$;

-- 6. RLS, grants, policies --------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['memberships', 'enrollments', 'review_decisions', 'attempts', 'attempt_reviews'] loop
    execute format('alter table ale.%I enable row level security', t);
    execute format('revoke all on ale.%I from public, anon, authenticated', t);
    execute format('grant select on ale.%I to authenticated', t);
    execute format('grant select, insert, update on ale.%I to service_role', t);
  end loop;
end $$;

drop policy if exists own_or_parent on ale.memberships;
create policy own_or_parent on ale.memberships for select to authenticated
  using (ale.is_self(user_id) or ale.is_family_parent(family_id));

drop policy if exists own_or_parent on ale.enrollments;
create policy own_or_parent on ale.enrollments for select to authenticated
  using (ale.is_self(student_id) or ale.is_family_parent(family_id));

drop policy if exists parent_only on ale.review_decisions;
create policy parent_only on ale.review_decisions for select to authenticated
  using (ale.is_family_parent(family_id));

drop policy if exists own_or_parent on ale.attempts;
create policy own_or_parent on ale.attempts for select to authenticated
  using (ale.is_self(student_id) or ale.is_family_parent(family_id));

drop policy if exists own_or_parent on ale.attempt_reviews;
create policy own_or_parent on ale.attempt_reviews for select to authenticated
  using (ale.is_self(student_id) or ale.is_family_parent(family_id));
