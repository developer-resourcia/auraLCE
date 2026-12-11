-- ============================================================================
-- AuraForge Consolidated Phase Architecture — File 1 of 3
-- Table & RLS Policies: public."AuraForge_PhaseWorkflows"
--
-- Non-destructive migration: does NOT drop or alter any existing tables.
--
-- Granularity by stage:
--   • Outline  : 1 row per Domain  (target_id = Aura_Source.id,   scope_key = domain_key)
--   • Resource : 1 row per Chapter (target_id = Aura_Chapters.id, scope_key = resource_key)
--   • Practice : 1 row per Chapter (target_id = Aura_Chapters.id, scope_key = 'default')
--   • Quiz     : 1 row per Chapter (target_id = Aura_Chapters.id, scope_key = 'default')
--   • Lesson   : 1 row per Topic   (target_id = Aura_Lessons.id,  scope_key = 'default')
--   • Present  : 1 row per Topic   (target_id = Aura_Lessons.id,  scope_key = 'default')
-- ============================================================================

begin;

create table if not exists public."AuraForge_PhaseWorkflows" (
  id              uuid primary key default gen_random_uuid(),
  subject_id      uuid not null references public."Aura_Subjects"(id) on delete cascade,
  stage           text not null
                    check (stage in ('Outline', 'Resource', 'Practice', 'Quiz', 'Lesson', 'Present')),
  target_id       uuid not null,
  scope_key       text not null default 'default'
                    check (length(trim(scope_key)) between 1 and 240),
  title           text not null
                    check (length(trim(title)) between 1 and 300),
  order_index     integer not null default 0
                    check (order_index >= 0),
  active_phase    smallint not null default 1
                    check (active_phase between 1 and 6),
  workflow_status text not null default 'not_started'
                    check (workflow_status in (
                      'not_started',
                      'in_progress',
                      'running',
                      'paused',
                      'awaiting_review',
                      'completed',
                      'failed',
                      'cancelled',
                      'superseded'
                    )),
  structure       jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(structure) = 'object'),
  workspace_id    uuid null,
  chat_id         uuid null references public."Aura_EngineChats"(id) on delete set null,
  revision        bigint not null default 1
                    check (revision >= 1),
  archived_at     timestamptz null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz null,

  constraint auraforge_phase_workflows_target_scope_unique
    unique (stage, target_id, scope_key)
);

create index if not exists auraforge_phase_workflows_subject_stage_idx
  on public."AuraForge_PhaseWorkflows" (subject_id, stage, order_index)
  where archived_at is null;

create index if not exists auraforge_phase_workflows_target_stage_idx
  on public."AuraForge_PhaseWorkflows" (target_id, stage, order_index)
  where archived_at is null;

create index if not exists auraforge_phase_workflows_status_idx
  on public."AuraForge_PhaseWorkflows" (stage, workflow_status, active_phase, updated_at desc);

create index if not exists auraforge_phase_workflows_chat_idx
  on public."AuraForge_PhaseWorkflows" (chat_id, updated_at desc)
  where chat_id is not null;

-- ── Revision & timestamp trigger ─────────────────────────────────────────────

create or replace function public.auraforge_phase_workflow_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.chat_id is not null and new.chat_id is null and new.revision = old.revision then
    new.revision := old.revision + 1;
  elsif new.revision <> old.revision + 1 then
    raise exception 'AuraForge_PhaseWorkflows revision must increase by exactly one.';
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

drop trigger if exists auraforge_phase_workflows_before_update
  on public."AuraForge_PhaseWorkflows";
create trigger auraforge_phase_workflows_before_update
  before update on public."AuraForge_PhaseWorkflows"
  for each row execute function public.auraforge_phase_workflow_before_update();

-- ── Row Level Security ───────────────────────────────────────────────────────

alter table public."AuraForge_PhaseWorkflows" enable row level security;

drop policy if exists auraforge_phase_workflows_teacher_select
  on public."AuraForge_PhaseWorkflows";
create policy auraforge_phase_workflows_teacher_select
  on public."AuraForge_PhaseWorkflows"
  for select to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseWorkflows".subject_id));

drop policy if exists auraforge_phase_workflows_teacher_insert
  on public."AuraForge_PhaseWorkflows";
create policy auraforge_phase_workflows_teacher_insert
  on public."AuraForge_PhaseWorkflows"
  for insert to authenticated
  with check (public.teacher_owns_subject("AuraForge_PhaseWorkflows".subject_id));

drop policy if exists auraforge_phase_workflows_teacher_update
  on public."AuraForge_PhaseWorkflows";
create policy auraforge_phase_workflows_teacher_update
  on public."AuraForge_PhaseWorkflows"
  for update to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseWorkflows".subject_id))
  with check (public.teacher_owns_subject("AuraForge_PhaseWorkflows".subject_id));

drop policy if exists auraforge_phase_workflows_teacher_delete
  on public."AuraForge_PhaseWorkflows";
create policy auraforge_phase_workflows_teacher_delete
  on public."AuraForge_PhaseWorkflows"
  for delete to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseWorkflows".subject_id));

revoke all on public."AuraForge_PhaseWorkflows" from public, anon, authenticated;
grant select, insert, update, delete on public."AuraForge_PhaseWorkflows" to authenticated;

-- ── Realtime ─────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'AuraForge_PhaseWorkflows'
     ) then
    alter publication supabase_realtime add table public."AuraForge_PhaseWorkflows";
  end if;
end
$$;

commit;
