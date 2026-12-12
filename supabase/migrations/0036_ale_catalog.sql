-- 0036 ALE catalog (ALE-DEV-03; parent approved 12/12/2026, thread "Xây app học tập dài hạn cho hai con").
-- Schema `ale` = the private AI Learning Engine inside Study Launcher (decision: no separate app).
-- This file creates ONLY the content catalog: subject packs, programs, skills, question versions,
-- rubric criteria, assessment forms and other typed catalog objects, filled later by the importer
-- (ALE-DEV-04) from the private master pack. NO users, enrollments, answers, scores or grants.
--
-- Security (handover docs/02 + 05, adapted to the Launcher pattern, parent decision 3):
--   * The repository is PUBLIC: questions, answer keys and source records are never in git; they only
--     reach these tables through the server-side importer.
--   * Browsers get NOTHING here: no grant to anon / authenticated, RLS on with no policy. The server
--     (service_role) reads the catalog and returns only allowed fields (later stages, typed DAL).
--   * Every table is scoped by family_id (the "workspace"); composite foreign keys keep a question,
--     its skills, its program and its forms inside ONE subject pack and ONE program.
--   * Append-only: content rows can never be deleted, truncated or changed. Only the review lifecycle
--     columns of question_versions may change (review -> approved -> published -> retired), and a
--     question with an open source hold cannot be published. Corrections arrive as NEW versions.
--
-- ADDITIVE and idempotent: new schema, new tables, functions, triggers. Nothing existing is changed.

create schema if not exists ale;
revoke all on schema ale from public, anon, authenticated;
grant usage on schema ale to service_role;

-- 1. Guards ---------------------------------------------------------------------------------------

-- Blocks DELETE always, and UPDATE of every column except the ones named in the trigger arguments.
create or replace function ale.guard_append_only()
returns trigger language plpgsql set search_path = pg_catalog, ale as $$
declare
  allowed text[] := coalesce(tg_argv::text[], '{}');
  old_j jsonb;
  new_j jsonb;
  c text;
begin
  if tg_op = 'DELETE' then
    raise exception 'ale.%: catalog rows are append-only (retire instead of delete)', tg_table_name
      using errcode = 'check_violation';
  end if;
  old_j := to_jsonb(old);
  new_j := to_jsonb(new);
  foreach c in array allowed loop
    old_j := old_j - c;
    new_j := new_j - c;
  end loop;
  if old_j is distinct from new_j then
    raise exception 'ale.%: catalog content is immutable (import a new version instead)', tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create or replace function ale.guard_no_truncate()
returns trigger language plpgsql set search_path = pg_catalog, ale as $$
begin
  raise exception 'ale.%: truncate is not allowed on the catalog', tg_table_name
    using errcode = 'check_violation';
end $$;

-- Review lifecycle of a question version (handover docs/01 "Domain lifecycle").
create or replace function ale.guard_question_lifecycle()
returns trigger language plpgsql set search_path = pg_catalog, ale as $$
begin
  if new.catalog_status is distinct from old.catalog_status then
    if not (
      (old.catalog_status = 'review'    and new.catalog_status in ('approved', 'retired')) or
      (old.catalog_status = 'approved'  and new.catalog_status in ('published', 'retired')) or
      (old.catalog_status = 'published' and new.catalog_status = 'retired')
    ) then
      raise exception 'ale.question_versions: % -> % is not allowed', old.catalog_status, new.catalog_status
        using errcode = 'check_violation';
    end if;
    if new.catalog_status = 'approved' then
      if new.reviewed_by is null then
        raise exception 'ale.question_versions: approval needs reviewed_by' using errcode = 'check_violation';
      end if;
      new.reviewed_at := now();
    end if;
    if new.catalog_status = 'published' then
      if cardinality(new.hold_refs) > 0 then
        raise exception 'ale.question_versions: % has an open source hold and cannot be published', new.version_id
          using errcode = 'check_violation';
      end if;
      new.published_at := now();
    end if;
    if new.catalog_status = 'retired' then
      new.retired_at := now();
    end if;
  else
    -- Lifecycle stamps only move together with a status change.
    if new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
       or new.published_at is distinct from old.published_at or new.retired_at is distinct from old.retired_at then
      raise exception 'ale.question_versions: review fields change only with the status' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

revoke all on function ale.guard_append_only() from public;
revoke all on function ale.guard_no_truncate() from public;
revoke all on function ale.guard_question_lifecycle() from public;

-- 2. Import batches -------------------------------------------------------------------------------

create table if not exists ale.import_batches (
  id                 uuid primary key default gen_random_uuid(),
  family_id          uuid not null references public.families (id),
  batch_key          text not null,          -- sha256 of the import plan: same plan = same key = no-op
  package_name       text not null,
  source_lock_sha256 text not null,          -- sha256 of sources.lock.json of the pack
  counts             jsonb not null,
  created_at         timestamptz not null default now(),
  constraint import_batches_key_format check (batch_key ~ '^[0-9a-f]{64}$'),
  constraint import_batches_lock_format check (source_lock_sha256 ~ '^[0-9a-f]{64}$'),
  constraint import_batches_family_key unique (family_id, batch_key),
  constraint import_batches_family_id unique (family_id, id)
);

-- 3. Subjects, programs, skills -------------------------------------------------------------------

create table if not exists ale.subject_packs (
  family_id       uuid not null references public.families (id),
  subject_pack    text not null,
  grade           smallint,
  title           text not null,
  sha256          text not null,
  payload         jsonb not null,
  import_batch_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (family_id, subject_pack),
  constraint subject_packs_code check (subject_pack ~ '^[A-Z]{2,6}-G[0-9]{2}$'),
  constraint subject_packs_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint subject_packs_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

create table if not exists ale.programs (
  family_id       uuid not null,
  program_id      text not null,
  subject_pack    text not null,
  status          text,
  sha256          text not null,
  payload         jsonb not null,
  import_batch_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (family_id, program_id),
  constraint programs_scope unique (family_id, program_id, subject_pack),
  constraint programs_code check (program_id ~ '^[A-Z0-9][A-Z0-9-]{1,63}$'),
  constraint programs_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint programs_subject_fk foreign key (family_id, subject_pack) references ale.subject_packs (family_id, subject_pack),
  constraint programs_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

create table if not exists ale.skills (
  family_id       uuid not null,
  skill_id        text not null,
  subject_pack    text not null,
  name            text not null,
  kind            text,
  approval_status text,
  sha256          text not null,
  payload         jsonb not null,
  import_batch_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (family_id, skill_id),
  constraint skills_scope unique (family_id, skill_id, subject_pack),
  constraint skills_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint skills_subject_fk foreign key (family_id, subject_pack) references ale.subject_packs (family_id, subject_pack),
  constraint skills_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

-- Source prerequisite edges only; proposed edges stay in catalog_objects until a reviewer decides.
create table if not exists ale.skill_prerequisites (
  family_id       uuid not null,
  subject_pack    text not null,
  skill_id        text not null,
  prerequisite_id text not null,
  import_batch_id uuid not null,
  primary key (family_id, skill_id, prerequisite_id),
  constraint skill_prerequisites_not_self check (skill_id <> prerequisite_id),
  constraint skill_prerequisites_skill_fk foreign key (family_id, skill_id, subject_pack) references ale.skills (family_id, skill_id, subject_pack),
  constraint skill_prerequisites_pre_fk foreign key (family_id, prerequisite_id, subject_pack) references ale.skills (family_id, skill_id, subject_pack),
  constraint skill_prerequisites_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

-- 4. Question versions ----------------------------------------------------------------------------

create table if not exists ale.question_versions (
  family_id           uuid not null,
  version_id          text not null,
  question_id         text not null,
  subject_pack        text not null,
  program_id          text not null,
  package             text not null,
  module_id           text,
  topic_id            text,
  mode                text not null,
  response_type       text,
  primary_skill       text,
  max_score           numeric not null,
  difficulty          smallint,
  minutes             smallint,
  rubric_snapshot_id  text not null,
  source_hash_profile text not null,
  source_sha256       text not null,        -- hash of the ORIGINAL record (basis per package, never recomputed)
  normalized_sha256   text not null,        -- hash of the normalized envelope
  source_gate         text not null,
  hold_refs           text[] not null default '{}',
  student_payload     jsonb not null,       -- allowlisted fields only: prompt, options without the key, figures
  catalog_status      text not null default 'review',
  reviewed_by         uuid,
  reviewed_at         timestamptz,
  published_at        timestamptz,
  retired_at          timestamptz,
  import_batch_id     uuid not null,
  created_at          timestamptz not null default now(),
  primary key (family_id, version_id),
  constraint question_versions_program_scope unique (family_id, version_id, program_id),
  constraint question_versions_subject_scope unique (family_id, version_id, subject_pack),
  constraint question_versions_status check (catalog_status in ('review', 'approved', 'published', 'retired')),
  constraint question_versions_source_sha check (source_sha256 ~ '^[0-9a-f]{64}$'),
  constraint question_versions_norm_sha check (normalized_sha256 ~ '^[0-9a-f]{64}$'),
  constraint question_versions_new_is_review check (catalog_status <> 'review' or (reviewed_by is null and published_at is null)),
  constraint question_versions_program_fk foreign key (family_id, program_id, subject_pack) references ale.programs (family_id, program_id, subject_pack),
  constraint question_versions_reviewer_fk foreign key (reviewed_by) references public.profiles (id),
  constraint question_versions_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);
create index if not exists question_versions_program_idx on ale.question_versions (family_id, program_id, catalog_status);
create index if not exists question_versions_skill_idx on ale.question_versions (family_id, primary_skill);

-- The exact original envelope (incl. answer key, steps, hints, source record). Server only, never sent
-- to a browser as is.
create table if not exists ale.question_private (
  family_id  uuid not null,
  version_id text not null,
  envelope   jsonb not null,
  primary key (family_id, version_id),
  constraint question_private_q_fk foreign key (family_id, version_id) references ale.question_versions (family_id, version_id)
);

create table if not exists ale.question_skills (
  family_id    uuid not null,
  version_id   text not null,
  skill_id     text not null,
  subject_pack text not null,
  primary key (family_id, version_id, skill_id),
  constraint question_skills_q_fk foreign key (family_id, version_id, subject_pack) references ale.question_versions (family_id, version_id, subject_pack),
  constraint question_skills_skill_fk foreign key (family_id, skill_id, subject_pack) references ale.skills (family_id, skill_id, subject_pack)
);
create index if not exists question_skills_skill_idx on ale.question_skills (family_id, skill_id);

create table if not exists ale.rubric_criteria (
  family_id          uuid not null,
  version_id         text not null,
  criterion_id       text not null,
  rubric_snapshot_id text not null,
  label              text not null,
  max_score          numeric not null check (max_score >= 0),
  scoring_policy     text,
  skill_ids          text[] not null default '{}',
  sha256             text not null,
  payload            jsonb not null,
  primary key (family_id, version_id, criterion_id),
  constraint rubric_criteria_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint rubric_criteria_q_fk foreign key (family_id, version_id) references ale.question_versions (family_id, version_id)
);

-- 5. Assessment forms -----------------------------------------------------------------------------

create table if not exists ale.assessment_forms (
  family_id       uuid not null,
  form_version_id text not null,
  form_id         text not null,
  program_id      text not null,
  role            text,
  item_count      integer not null check (item_count >= 0),
  payload_sha256  text not null,
  payload         jsonb not null,
  import_batch_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (family_id, form_version_id),
  constraint assessment_forms_scope unique (family_id, form_version_id, program_id),
  constraint assessment_forms_sha check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  constraint assessment_forms_program_fk foreign key (family_id, program_id) references ale.programs (family_id, program_id),
  constraint assessment_forms_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

-- Exact source order. A form can only hold questions of its own program.
create table if not exists ale.form_items (
  family_id       uuid not null,
  form_version_id text not null,
  ordinal         integer not null check (ordinal >= 1),
  version_id      text not null,
  program_id      text not null,
  primary key (family_id, form_version_id, ordinal),
  constraint form_items_unique_q unique (family_id, form_version_id, version_id),
  constraint form_items_form_fk foreign key (family_id, form_version_id, program_id) references ale.assessment_forms (family_id, form_version_id, program_id),
  constraint form_items_q_fk foreign key (family_id, version_id, program_id) references ale.question_versions (family_id, version_id, program_id)
);

-- 6. Other typed catalog objects --------------------------------------------------------------------
-- Passages, vocabulary senses, evidence/topic cards, module groups, asset metadata, reserved exams,
-- source holds, proposed edges, DTO previews... kept whole with their hash until a later stage gives
-- a kind its own table.
create table if not exists ale.catalog_objects (
  family_id       uuid not null,
  kind            text not null,
  object_id       text not null,
  sha256          text not null,
  payload         jsonb not null,
  import_batch_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (family_id, kind, object_id),
  constraint catalog_objects_kind check (kind ~ '^[a-z][a-z_]{1,39}$'),
  constraint catalog_objects_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint catalog_objects_batch_fk foreign key (family_id, import_batch_id) references ale.import_batches (family_id, id)
);

-- 7. Append-only triggers ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['import_batches', 'subject_packs', 'programs', 'skills', 'skill_prerequisites',
                           'question_private', 'question_skills', 'rubric_criteria', 'assessment_forms',
                           'form_items', 'catalog_objects'] loop
    execute format('drop trigger if exists append_only on ale.%I', t);
    execute format('create trigger append_only before update or delete on ale.%I for each row execute function ale.guard_append_only()', t);
    execute format('drop trigger if exists no_truncate on ale.%I', t);
    execute format('create trigger no_truncate before truncate on ale.%I for each statement execute function ale.guard_no_truncate()', t);
  end loop;
end $$;

drop trigger if exists append_only on ale.question_versions;
create trigger append_only before update or delete on ale.question_versions for each row
  execute function ale.guard_append_only('catalog_status', 'reviewed_by', 'reviewed_at', 'published_at', 'retired_at');
drop trigger if exists lifecycle on ale.question_versions;
create trigger lifecycle before update on ale.question_versions for each row
  execute function ale.guard_question_lifecycle();
drop trigger if exists no_truncate on ale.question_versions;
create trigger no_truncate before truncate on ale.question_versions for each statement
  execute function ale.guard_no_truncate();

-- 8. RLS and grants -------------------------------------------------------------------------------
-- RLS on, no policy: a browser role sees nothing even if a grant is added by mistake later.
-- service_role: read, insert, update (lifecycle). No delete, no truncate (also blocked by triggers).

do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'ale' loop
    execute format('alter table ale.%I enable row level security', t);
    execute format('revoke all on ale.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on ale.%I to service_role', t);
  end loop;
end $$;
