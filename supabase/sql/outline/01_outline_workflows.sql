-- ════════════════════════════════════════════════════════════════════════════
-- Outline workflow state — 01_outline_workflows.sql (safe to re-run)
--
-- Deploy this file in the Supabase SQL editor. It creates one workflow row per
-- Phase 2 Unit. Aura_Source.final_structure remains the canonical approved
-- outline; this table stores intermediate Phase 2–6 reports and lifecycle state.
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_OutlineWorkflows" (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id        uuid not null references public."Aura_Subjects"(id) on delete cascade,
  source_id         uuid not null references public."Aura_Source"(id) on delete cascade,
  workspace_id      uuid,
  chat_id           uuid references public."Aura_EngineChats"(id) on delete set null,

  -- Stable identity. workflow_key is "<domain id/title>::<unit id>" and avoids
  -- collisions when different Domains both contain an AI-generated "unit-1".
  workflow_key      text not null check (length(trim(workflow_key)) between 3 and 500),
  domain_id         text,
  domain_title      text not null default '',
  unit_id           text not null check (length(trim(unit_id)) between 1 and 240),
  unit_title        text not null check (length(trim(unit_title)) between 1 and 500),
  unit_position     integer not null default 0 check (unit_position >= 0),

  active_phase      smallint not null default 2 check (active_phase between 2 and 6),
  workflow_status   text not null default 'active'
                      check (workflow_status in ('active', 'paused', 'completed', 'failed', 'cancelled')),

  phase_2           jsonb not null default '{"status":"not_started"}'::jsonb
                      check (jsonb_typeof(phase_2) = 'object'),
  phase_3           jsonb not null default '{"status":"not_started"}'::jsonb
                      check (jsonb_typeof(phase_3) = 'object'),
  phase_4           jsonb not null default '{"status":"not_started"}'::jsonb
                      check (jsonb_typeof(phase_4) = 'object'),
  phase_5           jsonb not null default '{"status":"not_started"}'::jsonb
                      check (jsonb_typeof(phase_5) = 'object'),
  phase_6           jsonb not null default '{"status":"not_started"}'::jsonb
                      check (jsonb_typeof(phase_6) = 'object'),

  revision          bigint not null default 1 check (revision > 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  completed_at      timestamptz,

  constraint aura_outline_workflows_identity_unique
    unique (user_id, source_id, workflow_key),
  constraint aura_outline_workflows_phase_2_status_check check (
    phase_2->>'status' in ('not_started','ready','running','paused','awaiting_review','approved','completed','failed','rejected','superseded')
  ),
  constraint aura_outline_workflows_phase_3_status_check check (
    phase_3->>'status' in ('not_started','ready','running','paused','awaiting_review','approved','completed','failed','rejected','superseded')
  ),
  constraint aura_outline_workflows_phase_4_status_check check (
    phase_4->>'status' in ('not_started','ready','running','paused','awaiting_review','approved','completed','failed','rejected','superseded')
  ),
  constraint aura_outline_workflows_phase_5_status_check check (
    phase_5->>'status' in ('not_started','ready','running','paused','awaiting_review','approved','completed','failed','rejected','superseded')
  ),
  constraint aura_outline_workflows_phase_6_status_check check (
    phase_6->>'status' in ('not_started','ready','running','paused','awaiting_review','approved','completed','failed','rejected','superseded')
  )
);

alter table public."Aura_OutlineWorkflows"
  add column if not exists revision bigint not null default 1;

create index if not exists aura_outline_workflows_subject_idx
  on public."Aura_OutlineWorkflows" (subject_id, updated_at desc);

create index if not exists aura_outline_workflows_source_status_idx
  on public."Aura_OutlineWorkflows" (source_id, workflow_status, active_phase, unit_position);

create index if not exists aura_outline_workflows_workspace_idx
  on public."Aura_OutlineWorkflows" (workspace_id, updated_at desc);

create or replace function public.aura_outline_workflows_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if new.workflow_status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  elsif new.workflow_status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists aura_outline_workflows_touch_updated_at on public."Aura_OutlineWorkflows";
create trigger aura_outline_workflows_touch_updated_at
  before update on public."Aura_OutlineWorkflows"
  for each row execute function public.aura_outline_workflows_touch_updated_at();

alter table public."Aura_OutlineWorkflows" enable row level security;

drop policy if exists "aura_outline_workflows_teacher_select" on public."Aura_OutlineWorkflows";
create policy "aura_outline_workflows_teacher_select"
  on public."Aura_OutlineWorkflows"
  for select to authenticated
  using (
    auth.uid() = user_id
    and public.teacher_owns_subject(subject_id)
  );

drop policy if exists "aura_outline_workflows_teacher_insert" on public."Aura_OutlineWorkflows";
create policy "aura_outline_workflows_teacher_insert"
  on public."Aura_OutlineWorkflows"
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.teacher_owns_subject(subject_id)
    and exists (
      select 1
      from public."Aura_Source" source
      where source.id = source_id
        and source.subject_id = subject_id
    )
  );

drop policy if exists "aura_outline_workflows_teacher_update" on public."Aura_OutlineWorkflows";
create policy "aura_outline_workflows_teacher_update"
  on public."Aura_OutlineWorkflows"
  for update to authenticated
  using (
    auth.uid() = user_id
    and public.teacher_owns_subject(subject_id)
  )
  with check (
    auth.uid() = user_id
    and public.teacher_owns_subject(subject_id)
    and exists (
      select 1
      from public."Aura_Source" source
      where source.id = source_id
        and source.subject_id = subject_id
    )
  );

drop policy if exists "aura_outline_workflows_teacher_delete" on public."Aura_OutlineWorkflows";
create policy "aura_outline_workflows_teacher_delete"
  on public."Aura_OutlineWorkflows"
  for delete to authenticated
  using (
    auth.uid() = user_id
    and public.teacher_owns_subject(subject_id)
  );

revoke all on public."Aura_OutlineWorkflows" from public, anon;
grant select, insert, update, delete on public."Aura_OutlineWorkflows" to authenticated;

-- Atomically inserts or updates a batch of Unit workflows. Existing rows require
-- the exact revision last read by the caller, so a stale tab/device can never
-- overwrite newer Phase reports. All rows commit together or none do.
create or replace function public.aura_outline_workflows_sync(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item jsonb;
  expected_revision bigint;
  existing_row public."Aura_OutlineWorkflows"%rowtype;
  saved_row public."Aura_OutlineWorkflows"%rowtype;
  result_rows jsonb := '[]'::jsonb;
  source_id_value uuid;
  subject_id_value uuid;
  workspace_id_value uuid;
  chat_id_value uuid;
  workflow_key_value text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving an outline workflow.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Outline workflow sync requires a JSON array.';
  end if;
  if jsonb_array_length(p_rows) > 100 then
    raise exception 'Outline workflow sync accepts at most 100 Units.';
  end if;

  for item in select value from jsonb_array_elements(p_rows)
  loop
    source_id_value := nullif(item->>'source_id', '')::uuid;
    subject_id_value := nullif(item->>'subject_id', '')::uuid;
    workspace_id_value := nullif(item->>'workspace_id', '')::uuid;
    chat_id_value := nullif(item->>'chat_id', '')::uuid;
    workflow_key_value := trim(item->>'workflow_key');
    expected_revision := nullif(item->>'revision', '')::bigint;

    if source_id_value is null or subject_id_value is null or workflow_key_value is null then
      raise exception 'Outline workflow identity is incomplete.';
    end if;
    if not public.teacher_owns_subject(subject_id_value) then
      raise exception 'You cannot update an outline workflow for this subject.';
    end if;
    if not exists (
      select 1
      from public."Aura_Source" source
      where source.id = source_id_value
        and source.subject_id = subject_id_value
    ) then
      raise exception 'Outline source does not exist or is not accessible.';
    end if;
    if chat_id_value is not null and not exists (
      select 1
      from public."Aura_EngineChats" chat
      where chat.id = chat_id_value
        and chat.user_id = auth.uid()
    ) then
      chat_id_value := null;
    end if;

    -- Serialize every writer for this exact Unit before checking its revision.
    perform pg_advisory_xact_lock(
      hashtextextended(auth.uid()::text || ':' || source_id_value::text || ':' || workflow_key_value, 0)
    );

    select *
      into existing_row
      from public."Aura_OutlineWorkflows"
      where user_id = auth.uid()
        and source_id = source_id_value
        and workflow_key = workflow_key_value
      for update;

    if found then
      if expected_revision is null or expected_revision <> existing_row.revision then
        raise exception using
          errcode = '40001',
          message = 'Outline workflow changed in another tab or device. Reload and retry.';
      end if;

      update public."Aura_OutlineWorkflows"
      set
        subject_id = subject_id_value,
        workspace_id = workspace_id_value,
        chat_id = chat_id_value,
        domain_id = nullif(trim(item->>'domain_id'), ''),
        domain_title = coalesce(item->>'domain_title', ''),
        unit_id = item->>'unit_id',
        unit_title = item->>'unit_title',
        unit_position = coalesce((item->>'unit_position')::integer, 0),
        active_phase = coalesce((item->>'active_phase')::smallint, 2),
        workflow_status = coalesce(item->>'workflow_status', 'active'),
        phase_2 = coalesce(item->'phase_2', '{"status":"not_started"}'::jsonb),
        phase_3 = coalesce(item->'phase_3', '{"status":"not_started"}'::jsonb),
        phase_4 = coalesce(item->'phase_4', '{"status":"not_started"}'::jsonb),
        phase_5 = coalesce(item->'phase_5', '{"status":"not_started"}'::jsonb),
        phase_6 = coalesce(item->'phase_6', '{"status":"not_started"}'::jsonb),
        revision = existing_row.revision + 1
      where id = existing_row.id
      returning * into saved_row;
    else
      insert into public."Aura_OutlineWorkflows" (
        user_id, subject_id, source_id, workspace_id, chat_id,
        workflow_key, domain_id, domain_title, unit_id, unit_title, unit_position,
        active_phase, workflow_status, phase_2, phase_3, phase_4, phase_5, phase_6, revision
      )
      values (
        auth.uid(), subject_id_value, source_id_value, workspace_id_value, chat_id_value,
        workflow_key_value, nullif(trim(item->>'domain_id'), ''), coalesce(item->>'domain_title', ''),
        item->>'unit_id', item->>'unit_title', coalesce((item->>'unit_position')::integer, 0),
        coalesce((item->>'active_phase')::smallint, 2), coalesce(item->>'workflow_status', 'active'),
        coalesce(item->'phase_2', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_3', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_4', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_5', '{"status":"not_started"}'::jsonb),
        coalesce(item->'phase_6', '{"status":"not_started"}'::jsonb),
        1
      )
      returning * into saved_row;
    end if;

    result_rows := result_rows || jsonb_build_array(to_jsonb(saved_row));
  end loop;

  return result_rows;
end;
$$;

revoke all on function public.aura_outline_workflows_sync(jsonb) from public, anon;
grant execute on function public.aura_outline_workflows_sync(jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_OutlineWorkflows'
     ) then
    alter publication supabase_realtime add table public."Aura_OutlineWorkflows";
  end if;
end;
$$;

commit;

-- Optional verification:
-- select unit_title, active_phase, workflow_status,
--        phase_2->>'status' as phase_2_status,
--        phase_3->>'status' as phase_3_status,
--        phase_4->>'status' as phase_4_status,
--        phase_5->>'status' as phase_5_status,
--        phase_6->>'status' as phase_6_status
-- from public."Aura_OutlineWorkflows"
-- order by unit_position, created_at;
