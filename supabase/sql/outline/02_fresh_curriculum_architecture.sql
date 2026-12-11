-- ============================================================================
-- Fresh three-table Outline curriculum architecture
--
-- DESTRUCTIVE SCOPE:
--   * Deletes the existing Aura_OutlineWorkflows table and all of its rows.
--   * Replaces aura_outline_workflows_sync(jsonb).
--
-- PRESERVED:
--   Aura_Source, Aura_EngineChats, Aura_EngineGenerations, Aura_ReviewReceipts,
--   Aura_Versions, and all materialized curriculum tables.
--
-- No legacy Outline workflow or chat data is migrated into these tables.
-- Run this file as one transaction in the Supabase SQL editor.
-- ============================================================================

begin;

-- Acquire referenced-table locks before the destructive workflow-table lock.
-- ROW SHARE remains compatible with ordinary application inserts/updates, while
-- this fixed order prevents an app transaction and this migration from each
-- holding one relation and waiting for the other.
set local lock_timeout = '20s';
lock table public."Aura_Subjects" in row share mode;
lock table public."Aura_Source" in row share mode;
lock table public."Aura_EngineChats" in row share mode;
lock table public."Aura_OutlineWorkflows" in access exclusive mode;

-- The old frontend RPC and table belong to the combined Phase 2-6 model.
drop function if exists public.aura_outline_workflows_sync(jsonb);
drop table if exists public."Aura_OutlineWorkflows" cascade;
drop function if exists public.aura_outline_workflows_touch_updated_at();

-- ── Phase 1: year-long Domain blueprint ─────────────────────────────────────

create table public."Aura_OutlineDomains" (
  id                  uuid primary key default gen_random_uuid(),
  subject_id          uuid not null references public."Aura_Subjects"(id) on delete cascade,
  source_id           uuid not null references public."Aura_Source"(id) on delete cascade,
  domain_key          text not null check (length(trim(domain_key)) between 1 and 240),
  title               text not null check (length(trim(title)) between 1 and 500),
  order_index         integer not null default 0 check (order_index >= 0),
  domain_report       jsonb not null default '{}'::jsonb
                        check (jsonb_typeof(domain_report) = 'object'),
  proposed_unit_map   jsonb not null default '[]'::jsonb
                        check (jsonb_typeof(proposed_unit_map) = 'array'),
  status              text not null default 'not_started'
                        check (status in (
                          'not_started', 'in_progress', 'awaiting_review',
                          'completed', 'failed', 'cancelled'
                        )),
  revision            bigint not null default 1 check (revision > 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,
  constraint aura_outline_domains_source_key_unique unique (source_id, domain_key)
);

create index aura_outline_domains_subject_order_idx
  on public."Aura_OutlineDomains" (subject_id, order_index)
  where archived_at is null;

create index aura_outline_domains_source_status_idx
  on public."Aura_OutlineDomains" (source_id, status, order_index)
  where archived_at is null;

-- ── Phase 2: approved Unit and Chapter blueprint ────────────────────────────

create table public."Aura_OutlineUnits" (
  id                  uuid primary key default gen_random_uuid(),
  domain_id           uuid not null references public."Aura_OutlineDomains"(id) on delete cascade,
  unit_key            text not null check (length(trim(unit_key)) between 1 and 240),
  title               text not null check (length(trim(title)) between 1 and 500),
  order_index         integer not null default 0 check (order_index >= 0),
  unit_report         jsonb not null default '{}'::jsonb
                        check (jsonb_typeof(unit_report) = 'object'),
  chapter_map         jsonb not null default '[]'::jsonb
                        check (jsonb_typeof(chapter_map) = 'array'),
  status              text not null default 'not_started'
                        check (status in (
                          'not_started', 'in_progress', 'awaiting_review',
                          'completed', 'failed', 'cancelled'
                        )),
  revision            bigint not null default 1 check (revision > 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,
  constraint aura_outline_units_domain_key_unique unique (domain_id, unit_key)
);

create index aura_outline_units_domain_order_idx
  on public."Aura_OutlineUnits" (domain_id, order_index)
  where archived_at is null;

create index aura_outline_units_domain_status_idx
  on public."Aura_OutlineUnits" (domain_id, status, order_index)
  where archived_at is null;

-- ── Phases 3-6: Unit execution state machine ────────────────────────────────

create table public."Aura_OutlineWorkflows" (
  id                  uuid primary key default gen_random_uuid(),
  unit_id             uuid not null unique
                        references public."Aura_OutlineUnits"(id) on delete cascade,
  workspace_id        uuid,
  chat_id             uuid references public."Aura_EngineChats"(id) on delete set null,
  active_phase        smallint not null default 3 check (active_phase between 3 and 6),
  workflow_status     text not null default 'not_started'
                        check (workflow_status in (
                          'not_started', 'running', 'paused', 'awaiting_review',
                          'completed', 'failed', 'cancelled', 'superseded'
                        )),
  phase_3             jsonb not null default '{"status":"not_started"}'::jsonb
                        check (jsonb_typeof(phase_3) = 'object'),
  phase_4             jsonb not null default '{"status":"not_started"}'::jsonb
                        check (jsonb_typeof(phase_4) = 'object'),
  phase_5             jsonb not null default '{"status":"not_started"}'::jsonb
                        check (jsonb_typeof(phase_5) = 'object'),
  phase_6             jsonb not null default '{"status":"not_started"}'::jsonb
                        check (jsonb_typeof(phase_6) = 'object'),
  revision            bigint not null default 1 check (revision > 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  completed_at        timestamptz,
  constraint aura_outline_workflows_phase_3_status_check check (
    phase_3 ? 'status' and phase_3->>'status' in (
      'not_started', 'ready', 'running', 'paused', 'awaiting_review',
      'approved', 'completed', 'failed', 'rejected', 'superseded'
    )
  ),
  constraint aura_outline_workflows_phase_4_status_check check (
    phase_4 ? 'status' and phase_4->>'status' in (
      'not_started', 'ready', 'running', 'paused', 'awaiting_review',
      'approved', 'completed', 'failed', 'rejected', 'superseded'
    )
  ),
  constraint aura_outline_workflows_phase_5_status_check check (
    phase_5 ? 'status' and phase_5->>'status' in (
      'not_started', 'ready', 'running', 'paused', 'awaiting_review',
      'approved', 'completed', 'failed', 'rejected', 'superseded'
    )
  ),
  constraint aura_outline_workflows_phase_6_status_check check (
    phase_6 ? 'status' and phase_6->>'status' in (
      'not_started', 'ready', 'running', 'paused', 'awaiting_review',
      'approved', 'completed', 'failed', 'rejected', 'superseded'
    )
  )
);

create index aura_outline_workflows_status_idx
  on public."Aura_OutlineWorkflows" (workflow_status, active_phase, updated_at desc);

create index aura_outline_workflows_workspace_idx
  on public."Aura_OutlineWorkflows" (workspace_id, updated_at desc);

create index aura_outline_workflows_chat_idx
  on public."Aura_OutlineWorkflows" (chat_id, updated_at desc);

-- ── Revision and timestamp enforcement ──────────────────────────────────────

create or replace function public.aura_outline_row_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.revision <> old.revision + 1 then
    raise exception 'Outline row revision must increase by exactly one.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger aura_outline_domains_before_update
  before update on public."Aura_OutlineDomains"
  for each row execute function public.aura_outline_row_before_update();

create trigger aura_outline_units_before_update
  before update on public."Aura_OutlineUnits"
  for each row execute function public.aura_outline_row_before_update();

create or replace function public.aura_outline_workflow_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.revision <> old.revision + 1 then
    raise exception 'Outline workflow revision must increase by exactly one.';
  end if;
  new.updated_at := now();
  if new.workflow_status = 'completed' and old.workflow_status <> 'completed' then
    new.completed_at := now();
  elsif new.workflow_status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger aura_outline_workflows_before_update
  before update on public."Aura_OutlineWorkflows"
  for each row execute function public.aura_outline_workflow_before_update();

-- ── Row Level Security ──────────────────────────────────────────────────────

alter table public."Aura_OutlineDomains" enable row level security;
alter table public."Aura_OutlineUnits" enable row level security;
alter table public."Aura_OutlineWorkflows" enable row level security;

create policy aura_outline_domains_teacher_select
  on public."Aura_OutlineDomains"
  for select to authenticated
  using (public.teacher_owns_subject("Aura_OutlineDomains".subject_id));

create policy aura_outline_domains_teacher_insert
  on public."Aura_OutlineDomains"
  for insert to authenticated
  with check (
    public.teacher_owns_subject("Aura_OutlineDomains".subject_id)
    and exists (
      select 1
      from public."Aura_Source" as src
      where src.id = "Aura_OutlineDomains".source_id
        and src.subject_id = "Aura_OutlineDomains".subject_id
    )
  );

create policy aura_outline_domains_teacher_update
  on public."Aura_OutlineDomains"
  for update to authenticated
  using (public.teacher_owns_subject("Aura_OutlineDomains".subject_id))
  with check (
    public.teacher_owns_subject("Aura_OutlineDomains".subject_id)
    and exists (
      select 1
      from public."Aura_Source" as src
      where src.id = "Aura_OutlineDomains".source_id
        and src.subject_id = "Aura_OutlineDomains".subject_id
    )
  );

create policy aura_outline_domains_teacher_delete
  on public."Aura_OutlineDomains"
  for delete to authenticated
  using (public.teacher_owns_subject("Aura_OutlineDomains".subject_id));

create policy aura_outline_units_teacher_select
  on public."Aura_OutlineUnits"
  for select to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = "Aura_OutlineUnits".domain_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_units_teacher_insert
  on public."Aura_OutlineUnits"
  for insert to authenticated
  with check (
    exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = "Aura_OutlineUnits".domain_id
        and domain_row.archived_at is null
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_units_teacher_update
  on public."Aura_OutlineUnits"
  for update to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = "Aura_OutlineUnits".domain_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  )
  with check (
    exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = "Aura_OutlineUnits".domain_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_units_teacher_delete
  on public."Aura_OutlineUnits"
  for delete to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = "Aura_OutlineUnits".domain_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_workflows_teacher_select
  on public."Aura_OutlineWorkflows"
  for select to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = "Aura_OutlineWorkflows".unit_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_workflows_teacher_insert
  on public."Aura_OutlineWorkflows"
  for insert to authenticated
  with check (
    exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = "Aura_OutlineWorkflows".unit_id
        and unit_row.archived_at is null
        and domain_row.archived_at is null
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_workflows_teacher_update
  on public."Aura_OutlineWorkflows"
  for update to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = "Aura_OutlineWorkflows".unit_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  )
  with check (
    exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = "Aura_OutlineWorkflows".unit_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

create policy aura_outline_workflows_teacher_delete
  on public."Aura_OutlineWorkflows"
  for delete to authenticated
  using (
    exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = "Aura_OutlineWorkflows".unit_id
        and public.teacher_owns_subject(domain_row.subject_id)
    )
  );

-- Remove Supabase default broad table grants before adding only the required DML.
revoke all on public."Aura_OutlineDomains" from public, anon, authenticated;
revoke all on public."Aura_OutlineUnits" from public, anon, authenticated;
revoke all on public."Aura_OutlineWorkflows" from public, anon, authenticated;

grant select, insert, update, delete on public."Aura_OutlineDomains" to authenticated;
grant select, insert, update, delete on public."Aura_OutlineUnits" to authenticated;
grant select, insert, update, delete on public."Aura_OutlineWorkflows" to authenticated;

-- ── Atomic bulk save: Domains ───────────────────────────────────────────────

create or replace function public.aura_outline_domains_sync(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item              jsonb;
  existing_row      public."Aura_OutlineDomains"%rowtype;
  saved_row         public."Aura_OutlineDomains"%rowtype;
  result_rows       jsonb := '[]'::jsonb;
  row_id            uuid;
  subject_id_value  uuid;
  source_id_value   uuid;
  expected_revision bigint;
  domain_key_value  text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving Outline Domains.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Domain sync requires a JSON array.';
  end if;
  if jsonb_array_length(p_rows) > 100 then
    raise exception 'Domain sync accepts at most 100 rows.';
  end if;

  for item in select value from jsonb_array_elements(p_rows)
  loop
    row_id := nullif(item->>'id', '')::uuid;
    subject_id_value := nullif(item->>'subject_id', '')::uuid;
    source_id_value := nullif(item->>'source_id', '')::uuid;
    expected_revision := nullif(item->>'revision', '')::bigint;
    domain_key_value := trim(coalesce(item->>'domain_key', ''));

    if subject_id_value is null or source_id_value is null or domain_key_value = '' then
      raise exception 'Domain identity is incomplete.';
    end if;
    if not public.teacher_owns_subject(subject_id_value) then
      raise exception 'You cannot save Domains for this subject.';
    end if;
    if not exists (
      select 1
      from public."Aura_Source" as src
      where src.id = source_id_value
        and src.subject_id = subject_id_value
    ) then
      raise exception 'Domain source does not belong to the selected subject.';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended('outline-domain:' || source_id_value::text || ':' || domain_key_value, 0)
    );

    if row_id is not null then
      select * into existing_row
      from public."Aura_OutlineDomains"
      where id = row_id
      for update;
    else
      select * into existing_row
      from public."Aura_OutlineDomains"
      where source_id = source_id_value
        and domain_key = domain_key_value
      for update;
    end if;

    if row_id is not null and not found then
      raise exception 'Outline Domain no longer exists. Reload and retry.';
    end if;

    if found then
      if existing_row.source_id <> source_id_value
         or existing_row.subject_id <> subject_id_value then
        raise exception 'An existing Domain cannot be moved to another source or subject.';
      end if;

      if expected_revision is null or expected_revision <> existing_row.revision then
        saved_row := existing_row;
      else
        update public."Aura_OutlineDomains"
        set
          domain_key = domain_key_value,
          title = item->>'title',
          order_index = coalesce((item->>'order_index')::integer, 0),
          domain_report = coalesce(item->'domain_report', '{}'::jsonb),
          proposed_unit_map = coalesce(item->'proposed_unit_map', '[]'::jsonb),
          status = coalesce(item->>'status', 'not_started'),
          archived_at = nullif(item->>'archived_at', '')::timestamptz,
          revision = existing_row.revision + 1
        where id = existing_row.id
        returning * into saved_row;
      end if;
    else
      if expected_revision is not null then
        raise exception 'New Outline Domains must not provide a revision.';
      end if;
      insert into public."Aura_OutlineDomains" (
        subject_id, source_id, domain_key, title, order_index,
        domain_report, proposed_unit_map, status, archived_at
      )
      values (
        subject_id_value,
        source_id_value,
        domain_key_value,
        item->>'title',
        coalesce((item->>'order_index')::integer, 0),
        coalesce(item->'domain_report', '{}'::jsonb),
        coalesce(item->'proposed_unit_map', '[]'::jsonb),
        coalesce(item->>'status', 'not_started'),
        nullif(item->>'archived_at', '')::timestamptz
      )
      returning * into saved_row;
    end if;

    result_rows := result_rows || jsonb_build_array(to_jsonb(saved_row));
  end loop;

  return result_rows;
end;
$$;

-- ── Atomic bulk save: Units ─────────────────────────────────────────────────

create or replace function public.aura_outline_units_sync(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item              jsonb;
  existing_row      public."Aura_OutlineUnits"%rowtype;
  saved_row         public."Aura_OutlineUnits"%rowtype;
  result_rows       jsonb := '[]'::jsonb;
  row_id            uuid;
  domain_id_value   uuid;
  expected_revision bigint;
  unit_key_value    text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving Outline Units.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Unit sync requires a JSON array.';
  end if;
  if jsonb_array_length(p_rows) > 200 then
    raise exception 'Unit sync accepts at most 200 rows.';
  end if;

  for item in select value from jsonb_array_elements(p_rows)
  loop
    row_id := nullif(item->>'id', '')::uuid;
    domain_id_value := nullif(item->>'domain_id', '')::uuid;
    expected_revision := nullif(item->>'revision', '')::bigint;
    unit_key_value := trim(coalesce(item->>'unit_key', ''));

    if domain_id_value is null or unit_key_value = '' then
      raise exception 'Unit identity is incomplete.';
    end if;
    if not exists (
      select 1
      from public."Aura_OutlineDomains" as domain_row
      where domain_row.id = domain_id_value
        and domain_row.archived_at is null
        and public.teacher_owns_subject(domain_row.subject_id)
    ) then
      raise exception 'Unit Domain does not exist or is not accessible.';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended('outline-unit:' || domain_id_value::text || ':' || unit_key_value, 0)
    );

    if row_id is not null then
      select * into existing_row
      from public."Aura_OutlineUnits"
      where id = row_id
      for update;
    else
      select * into existing_row
      from public."Aura_OutlineUnits"
      where domain_id = domain_id_value
        and unit_key = unit_key_value
      for update;
    end if;

    if row_id is not null and not found then
      raise exception 'Outline Unit no longer exists. Reload and retry.';
    end if;

    if found then
      if existing_row.domain_id <> domain_id_value then
        raise exception 'An existing Unit cannot be moved to another Domain.';
      end if;

      if expected_revision is null or expected_revision <> existing_row.revision then
        saved_row := existing_row;
      else
        update public."Aura_OutlineUnits"
        set
          unit_key = unit_key_value,
          title = item->>'title',
          order_index = coalesce((item->>'order_index')::integer, 0),
          unit_report = coalesce(item->'unit_report', '{}'::jsonb),
          chapter_map = coalesce(item->'chapter_map', '[]'::jsonb),
          status = coalesce(item->>'status', 'not_started'),
          archived_at = nullif(item->>'archived_at', '')::timestamptz,
          revision = existing_row.revision + 1
        where id = existing_row.id
        returning * into saved_row;
      end if;
    else
      if expected_revision is not null then
        raise exception 'New Outline Units must not provide a revision.';
      end if;
      insert into public."Aura_OutlineUnits" (
        domain_id, unit_key, title, order_index,
        unit_report, chapter_map, status, archived_at
      )
      values (
        domain_id_value,
        unit_key_value,
        item->>'title',
        coalesce((item->>'order_index')::integer, 0),
        coalesce(item->'unit_report', '{}'::jsonb),
        coalesce(item->'chapter_map', '[]'::jsonb),
        coalesce(item->>'status', 'not_started'),
        nullif(item->>'archived_at', '')::timestamptz
      )
      returning * into saved_row;
    end if;

    result_rows := result_rows || jsonb_build_array(to_jsonb(saved_row));
  end loop;

  return result_rows;
end;
$$;

-- ── Atomic bulk save: Phase 3-6 Workflows ───────────────────────────────────

create or replace function public.aura_outline_workflows_sync_v2(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item              jsonb;
  existing_row      public."Aura_OutlineWorkflows"%rowtype;
  saved_row         public."Aura_OutlineWorkflows"%rowtype;
  result_rows       jsonb := '[]'::jsonb;
  row_id            uuid;
  unit_id_value     uuid;
  workspace_id_value uuid;
  chat_id_value     uuid;
  expected_revision bigint;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving Outline Workflows.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Workflow sync requires a JSON array.';
  end if;
  if jsonb_array_length(p_rows) > 200 then
    raise exception 'Workflow sync accepts at most 200 rows.';
  end if;

  for item in select value from jsonb_array_elements(p_rows)
  loop
    row_id := nullif(item->>'id', '')::uuid;
    unit_id_value := nullif(item->>'unit_id', '')::uuid;
    workspace_id_value := nullif(item->>'workspace_id', '')::uuid;
    chat_id_value := nullif(item->>'chat_id', '')::uuid;
    expected_revision := nullif(item->>'revision', '')::bigint;

    if unit_id_value is null then
      raise exception 'Workflow Unit identity is incomplete.';
    end if;
    if not exists (
      select 1
      from public."Aura_OutlineUnits" as unit_row
      join public."Aura_OutlineDomains" as domain_row
        on domain_row.id = unit_row.domain_id
      where unit_row.id = unit_id_value
        and unit_row.archived_at is null
        and domain_row.archived_at is null
        and public.teacher_owns_subject(domain_row.subject_id)
    ) then
      raise exception 'Workflow Unit does not exist or is not accessible.';
    end if;
    if chat_id_value is not null and not exists (
      select 1
      from public."Aura_EngineChats" as chat_row
      where chat_row.id = chat_id_value
        and chat_row.user_id = auth.uid()
    ) then
      raise exception 'Workflow chat does not exist or belongs to another user.';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended('outline-workflow:' || unit_id_value::text, 0)
    );

    if row_id is not null then
      select * into existing_row
      from public."Aura_OutlineWorkflows"
      where id = row_id
      for update;
    else
      select * into existing_row
      from public."Aura_OutlineWorkflows"
      where unit_id = unit_id_value
      for update;
    end if;

    if row_id is not null and not found then
      raise exception 'Outline Workflow no longer exists. Reload and retry.';
    end if;

    if found then
      if existing_row.unit_id <> unit_id_value then
        raise exception 'An existing Workflow cannot be moved to another Unit.';
      end if;

      if expected_revision is null or expected_revision <> existing_row.revision then
        saved_row := existing_row;
      else
        update public."Aura_OutlineWorkflows"
        set
          workspace_id = workspace_id_value,
          chat_id = chat_id_value,
          active_phase = coalesce((item->>'active_phase')::smallint, 3),
          workflow_status = coalesce(item->>'workflow_status', 'not_started'),
          phase_3 = coalesce(item->'phase_3', '{"status":"not_started"}'::jsonb),
          phase_4 = coalesce(item->'phase_4', '{"status":"not_started"}'::jsonb),
          phase_5 = coalesce(item->'phase_5', '{"status":"not_started"}'::jsonb),
          phase_6 = coalesce(item->'phase_6', '{"status":"not_started"}'::jsonb),
          revision = existing_row.revision + 1
        where id = existing_row.id
        returning * into saved_row;
      end if;
    else
      if expected_revision is not null then
        raise exception 'New Outline Workflows must not provide a revision.';
      end if;
      insert into public."Aura_OutlineWorkflows" (
        unit_id, workspace_id, chat_id, active_phase, workflow_status,
        phase_3, phase_4, phase_5, phase_6
      )
      values (
        unit_id_value,
        workspace_id_value,
        chat_id_value,
        coalesce((item->>'active_phase')::smallint, 3),
        coalesce(item->>'workflow_status', 'not_started'),
        coalesce(item->'phase_3', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_4', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_5', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_6', '{"status":"not_started"}'::jsonb)
      )
      returning * into saved_row;
    end if;

    result_rows := result_rows || jsonb_build_array(to_jsonb(saved_row));
  end loop;

  return result_rows;
end;
$$;

revoke all on function public.aura_outline_domains_sync(jsonb)
  from public, anon;
revoke all on function public.aura_outline_units_sync(jsonb)
  from public, anon;
revoke all on function public.aura_outline_workflows_sync_v2(jsonb)
  from public, anon;

grant execute on function public.aura_outline_domains_sync(jsonb)
  to authenticated;
grant execute on function public.aura_outline_units_sync(jsonb)
  to authenticated;
grant execute on function public.aura_outline_workflows_sync_v2(jsonb)
  to authenticated;

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$
declare
  table_name_value text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name_value in array array[
      'Aura_OutlineDomains',
      'Aura_OutlineUnits',
      'Aura_OutlineWorkflows'
    ]
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name_value
      ) then
        execute format(
          'alter publication supabase_realtime add table public.%I',
          table_name_value
        );
      end if;
    end loop;
  end if;
end;
$$;

commit;

-- Verification: all three tables should exist and contain zero rows immediately
-- after this fresh deployment.
select
  (select count(*) from public."Aura_OutlineDomains") as domains,
  (select count(*) from public."Aura_OutlineUnits") as units,
  (select count(*) from public."Aura_OutlineWorkflows") as workflows;

select
  cls.relname as table_name,
  cls.relrowsecurity as rls_enabled,
  cls.relforcerowsecurity as rls_forced
from pg_class as cls
join pg_namespace as ns
  on ns.oid = cls.relnamespace
where ns.nspname = 'public'
  and cls.relname in (
    'Aura_OutlineDomains',
    'Aura_OutlineUnits',
    'Aura_OutlineWorkflows'
  )
order by cls.relname;
