-- ============================================================================
-- AuraForge Consolidated Phase Architecture — File 2 of 3
-- Table & RLS Policies: public."AuraForge_PhaseReports"
--
-- Apply after 01_AuraForge_PhaseWorkflows.sql.
-- Non-destructive migration: does NOT drop or alter any existing tables.
--
-- Stores Phase 1..6 reports across all stages (Outline, Resource, Practice,
-- Quiz, Lesson, Present), supporting both:
--   • In-place Feedback edits (updating the active awaiting_review report)
--   • Explicit Approval / Rejection gating with downstream invalidation
-- ============================================================================

begin;

create table if not exists public."AuraForge_PhaseReports" (
  id                    uuid primary key default gen_random_uuid(),
  workflow_id           uuid not null references public."AuraForge_PhaseWorkflows"(id) on delete cascade,
  subject_id            uuid not null references public."Aura_Subjects"(id) on delete cascade,
  stage                 text not null
                          check (stage in ('Outline', 'Resource', 'Practice', 'Quiz', 'Lesson', 'Present')),
  target_id             uuid not null,
  unit_key              text not null default ''
                          check (length(unit_key) <= 240),
  phase                 smallint not null
                          check (phase between 1 and 6),
  report_kind           text not null
                          check (length(trim(report_kind)) between 1 and 60),
  report_revision       integer not null default 1
                          check (report_revision >= 1),
  report                jsonb not null default '{}'::jsonb,
  report_hash           text not null
                          check (report_hash ~ '^[a-f0-9]{32}$'),
  status                text not null default 'awaiting_review'
                          check (status in (
                            'awaiting_review',
                            'approved',
                            'rejected',
                            'superseded',
                            'stale',
                            'failed'
                          )),
  feedback_history      jsonb not null default '[]'::jsonb
                          check (jsonb_typeof(feedback_history) = 'array'),
  parent_report_id      uuid null references public."AuraForge_PhaseReports"(id) on delete set null,
  supersedes_report_id  uuid null references public."AuraForge_PhaseReports"(id) on delete set null,
  proposal_id           text null,
  generated_at          timestamptz not null default now(),
  approved_by           uuid null references auth.users(id) on delete set null,
  approved_at           timestamptz null,
  rejected_by           uuid null references auth.users(id) on delete set null,
  rejected_at           timestamptz null,
  decision_note         text null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint auraforge_phase_reports_stage_phase_limit_check check (
    (stage = 'Outline' and phase between 1 and 6)
    or (stage in ('Practice', 'Quiz', 'Present') and phase between 1 and 2)
    or (stage in ('Resource', 'Lesson') and phase between 1 and 3)
  ),
  constraint auraforge_phase_reports_decision_metadata_check check (
    (status = 'approved' and approved_at is not null and rejected_at is null)
    or (status = 'rejected' and rejected_at is not null and approved_at is null)
    or (status in ('awaiting_review', 'stale', 'failed') and approved_at is null and rejected_at is null)
    or (status = 'superseded' and approved_at is not null)
  )
);

-- At most one approved report per (workflow_id, unit_key, phase, report_kind).
create unique index if not exists auraforge_phase_reports_one_approved_idx
  on public."AuraForge_PhaseReports" (workflow_id, unit_key, phase, report_kind)
  where status = 'approved';

create unique index if not exists auraforge_phase_reports_revision_unique_idx
  on public."AuraForge_PhaseReports" (workflow_id, unit_key, phase, report_kind, report_revision);

create index if not exists auraforge_phase_reports_subject_stage_idx
  on public."AuraForge_PhaseReports" (subject_id, stage, phase, status, created_at desc);

create index if not exists auraforge_phase_reports_workflow_lookup_idx
  on public."AuraForge_PhaseReports" (workflow_id, unit_key, phase, report_revision desc);

create index if not exists auraforge_phase_reports_parent_idx
  on public."AuraForge_PhaseReports" (parent_report_id)
  where parent_report_id is not null;

-- ── Timestamp & hash trigger ─────────────────────────────────────────────────

create or replace function public.auraforge_phase_report_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.report_hash := md5(coalesce(new.report, '{}'::jsonb)::text);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists auraforge_phase_reports_before_write
  on public."AuraForge_PhaseReports";
create trigger auraforge_phase_reports_before_write
  before insert or update on public."AuraForge_PhaseReports"
  for each row execute function public.auraforge_phase_report_before_write();

-- ── Row Level Security ───────────────────────────────────────────────────────

alter table public."AuraForge_PhaseReports" enable row level security;

drop policy if exists auraforge_phase_reports_teacher_select
  on public."AuraForge_PhaseReports";
create policy auraforge_phase_reports_teacher_select
  on public."AuraForge_PhaseReports"
  for select to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseReports".subject_id));

drop policy if exists auraforge_phase_reports_teacher_insert
  on public."AuraForge_PhaseReports";
create policy auraforge_phase_reports_teacher_insert
  on public."AuraForge_PhaseReports"
  for insert to authenticated
  with check (public.teacher_owns_subject("AuraForge_PhaseReports".subject_id));

drop policy if exists auraforge_phase_reports_teacher_update
  on public."AuraForge_PhaseReports";
create policy auraforge_phase_reports_teacher_update
  on public."AuraForge_PhaseReports"
  for update to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseReports".subject_id))
  with check (public.teacher_owns_subject("AuraForge_PhaseReports".subject_id));

drop policy if exists auraforge_phase_reports_teacher_delete
  on public."AuraForge_PhaseReports";
create policy auraforge_phase_reports_teacher_delete
  on public."AuraForge_PhaseReports"
  for delete to authenticated
  using (public.teacher_owns_subject("AuraForge_PhaseReports".subject_id));

revoke all on public."AuraForge_PhaseReports" from public, anon, authenticated;
grant select, insert, update, delete on public."AuraForge_PhaseReports" to authenticated;

-- ── Realtime ─────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'AuraForge_PhaseReports'
     ) then
    alter publication supabase_realtime add table public."AuraForge_PhaseReports";
  end if;
end
$$;

commit;
