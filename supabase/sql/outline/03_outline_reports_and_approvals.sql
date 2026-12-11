-- ============================================================================
-- Immutable Outline reports and approval-led phase progression
--
-- Run after 02_fresh_curriculum_architecture.sql.
--
-- Report approval is the only phase gate. Completion fields on Domains, Units,
-- and Workflows are UI projections maintained by aura_outline_report_decide.
-- Generating an alternative report does not disturb the approved chain.
-- Approving a different report supersedes the old approved report and marks all
-- of its downstream descendants stale for the same Domain/Unit lineage.
-- ============================================================================

begin;

create table if not exists public."Aura_OutlineReports" (
  id                    uuid primary key default gen_random_uuid(),
  subject_id            uuid not null references public."Aura_Subjects"(id) on delete cascade,
  source_id             uuid not null references public."Aura_Source"(id) on delete cascade,
  domain_id             uuid references public."Aura_OutlineDomains"(id) on delete cascade,
  unit_id               uuid references public."Aura_OutlineUnits"(id) on delete cascade,
  workflow_id           uuid references public."Aura_OutlineWorkflows"(id) on delete cascade,
  phase                 smallint not null check (phase between 1 and 6),
  report_kind           text not null check (report_kind in (
                          'domain', 'phase_2a', 'unit',
                          'phase_3', 'phase_4', 'phase_5', 'phase_6'
                        )),
  report_revision       bigint not null check (report_revision > 0),
  report                jsonb not null,
  report_hash           text not null check (report_hash ~ '^[a-f0-9]{32}$'),
  status                text not null default 'awaiting_review'
                          check (status in (
                            'awaiting_review', 'approved', 'rejected',
                            'superseded', 'stale', 'failed'
                          )),
  parent_report_id      uuid references public."Aura_OutlineReports"(id) on delete restrict,
  supersedes_report_id  uuid references public."Aura_OutlineReports"(id) on delete set null,
  proposal_id           text,
  generated_at          timestamptz not null default now(),
  approved_by           uuid references auth.users(id) on delete set null,
  approved_at           timestamptz,
  rejected_by           uuid references auth.users(id) on delete set null,
  rejected_at           timestamptz,
  decision_note         text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint aura_outline_reports_report_shape check (
    (phase between 1 and 5 and jsonb_typeof(report) = 'object')
    or
    (phase = 6 and jsonb_typeof(report) in ('array', 'object'))
  ),
  constraint aura_outline_reports_owner_by_phase check (
    (phase = 1 and report_kind = 'domain'
      and domain_id is not null and unit_id is null and workflow_id is null)
    or
    (phase = 2 and report_kind = 'phase_2a'
      and domain_id is not null and unit_id is null and workflow_id is null)
    or
    (phase = 2 and report_kind = 'unit'
      and domain_id is null and unit_id is not null and workflow_id is null)
    or
    (phase between 3 and 6
      and report_kind = ('phase_' || phase::text)
      and domain_id is null and unit_id is null and workflow_id is not null)
  ),
  constraint aura_outline_reports_decision_shape check (
    (status = 'approved' and approved_by is not null and approved_at is not null
      and rejected_by is null and rejected_at is null)
    or
    (status = 'rejected' and rejected_by is not null and rejected_at is not null
      and approved_by is null and approved_at is null)
    or
    (status not in ('approved', 'rejected')
      and approved_by is null and approved_at is null
      and rejected_by is null and rejected_at is null)
  )
);

create unique index if not exists aura_outline_reports_domain_revision_unique
  on public."Aura_OutlineReports" (domain_id, phase, report_revision)
  where domain_id is not null;

create unique index if not exists aura_outline_reports_unit_revision_unique
  on public."Aura_OutlineReports" (unit_id, phase, report_revision)
  where unit_id is not null;

create unique index if not exists aura_outline_reports_workflow_revision_unique
  on public."Aura_OutlineReports" (workflow_id, phase, report_revision)
  where workflow_id is not null;

create unique index if not exists aura_outline_reports_one_approved_domain
  on public."Aura_OutlineReports" (domain_id, phase)
  where domain_id is not null and status = 'approved';

create unique index if not exists aura_outline_reports_one_approved_unit
  on public."Aura_OutlineReports" (unit_id, phase)
  where unit_id is not null and status = 'approved';

create unique index if not exists aura_outline_reports_one_approved_workflow
  on public."Aura_OutlineReports" (workflow_id, phase)
  where workflow_id is not null and status = 'approved';

create index if not exists aura_outline_reports_source_phase_idx
  on public."Aura_OutlineReports" (source_id, phase, created_at desc);

create index if not exists aura_outline_reports_parent_idx
  on public."Aura_OutlineReports" (parent_report_id);

create index if not exists aura_outline_reports_proposal_idx
  on public."Aura_OutlineReports" (proposal_id)
  where proposal_id is not null;

create or replace function public.aura_outline_report_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.subject_id, new.source_id, new.domain_id, new.unit_id, new.workflow_id,
      new.phase, new.report_kind, new.report_revision, new.report, new.report_hash,
      new.parent_report_id, new.proposal_id)
     is distinct from
     (old.subject_id, old.source_id, old.domain_id, old.unit_id, old.workflow_id,
      old.phase, old.report_kind, old.report_revision, old.report, old.report_hash,
      old.parent_report_id, old.proposal_id) then
    raise exception 'Outline report identity and contents are immutable.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_outline_reports_before_update
  on public."Aura_OutlineReports";
create trigger aura_outline_reports_before_update
  before update on public."Aura_OutlineReports"
  for each row execute function public.aura_outline_report_before_update();

alter table public."Aura_OutlineReports" enable row level security;

drop policy if exists aura_outline_reports_teacher_select
  on public."Aura_OutlineReports";
create policy aura_outline_reports_teacher_select
  on public."Aura_OutlineReports"
  for select to authenticated
  using (public.teacher_owns_subject(subject_id));

drop policy if exists aura_outline_reports_teacher_insert
  on public."Aura_OutlineReports";
create policy aura_outline_reports_teacher_insert
  on public."Aura_OutlineReports"
  for insert to authenticated
  with check (
    public.teacher_owns_subject(subject_id)
    and exists (
      select 1
      from public."Aura_Source" as src
      where src.id = "Aura_OutlineReports".source_id
        and src.subject_id = "Aura_OutlineReports".subject_id
    )
  );

drop policy if exists aura_outline_reports_teacher_update
  on public."Aura_OutlineReports";
create policy aura_outline_reports_teacher_update
  on public."Aura_OutlineReports"
  for update to authenticated
  using (public.teacher_owns_subject(subject_id))
  with check (public.teacher_owns_subject(subject_id));

revoke all on public."Aura_OutlineReports" from public, anon, authenticated;
grant select, insert, update on public."Aura_OutlineReports" to authenticated;

-- Creates an immutable candidate report. An existing approved report remains
-- approved until another candidate is explicitly approved.
create or replace function public.aura_outline_report_create(
  p_owner_type text,
  p_owner_id uuid,
  p_phase smallint,
  p_report jsonb,
  p_parent_report_id uuid default null,
  p_proposal_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  subject_value uuid;
  source_value uuid;
  domain_value uuid;
  unit_value uuid;
  workflow_value uuid;
  report_kind_value text;
  hash_value text;
  revision_value bigint;
  parent_row public."Aura_OutlineReports"%rowtype;
  existing_row public."Aura_OutlineReports"%rowtype;
  saved_row public."Aura_OutlineReports"%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in before creating an Outline report.';
  end if;
  if p_phase not between 1 and 6 then
    raise exception 'Outline report phase must be between 1 and 6.';
  end if;
  if p_report is null
     or (p_phase between 1 and 5 and jsonb_typeof(p_report) <> 'object')
     or (p_phase = 6 and jsonb_typeof(p_report) not in ('array', 'object')) then
    raise exception 'Outline report content has the wrong JSON shape for its phase.';
  end if;
  if p_phase = 6 and nullif(trim(p_proposal_id), '') is null then
    raise exception 'Phase 6 reports require a proposal identity.';
  end if;

  if p_owner_type = 'domain' and p_phase = 1 then
    select d.id, d.subject_id, d.source_id
      into domain_value, subject_value, source_value
    from public."Aura_OutlineDomains" as d
    where d.id = p_owner_id and d.archived_at is null;
    report_kind_value := 'domain';
  elsif p_owner_type = 'domain' and p_phase = 2 then
    select d.id, d.subject_id, d.source_id
      into domain_value, subject_value, source_value
    from public."Aura_OutlineDomains" as d
    where d.id = p_owner_id and d.archived_at is null;
    report_kind_value := 'phase_2a';
  elsif p_owner_type = 'unit' and p_phase = 2 then
    select u.id, d.subject_id, d.source_id
      into unit_value, subject_value, source_value
    from public."Aura_OutlineUnits" as u
    join public."Aura_OutlineDomains" as d on d.id = u.domain_id
    where u.id = p_owner_id
      and u.archived_at is null
      and d.archived_at is null;
    report_kind_value := 'unit';
  elsif p_owner_type = 'workflow' and p_phase between 3 and 6 then
    select w.id, d.subject_id, d.source_id
      into workflow_value, subject_value, source_value
    from public."Aura_OutlineWorkflows" as w
    join public."Aura_OutlineUnits" as u on u.id = w.unit_id
    join public."Aura_OutlineDomains" as d on d.id = u.domain_id
    where w.id = p_owner_id
      and u.archived_at is null
      and d.archived_at is null;
    report_kind_value := 'phase_' || p_phase::text;
  else
    raise exception 'Report owner type does not match its phase.';
  end if;

  if subject_value is null or not public.teacher_owns_subject(subject_value) then
    raise exception 'Report owner does not exist or is not accessible.';
  end if;

  if p_phase = 1 then
    if p_parent_report_id is not null then
      raise exception 'Phase 1 reports cannot have a parent report.';
    end if;
  else
    select * into parent_row
    from public."Aura_OutlineReports"
    where id = p_parent_report_id
    for share;
    if not found or parent_row.status <> 'approved' then
      raise exception 'The immediately preceding report must still be approved.';
    end if;
    if report_kind_value = 'unit' then
      if not (
        (parent_row.phase = 2 and parent_row.report_kind = 'phase_2a')
        or parent_row.phase = 1
      ) then
        raise exception 'Phase 2 Unit reports require an approved Domain report.';
      end if;
    elsif parent_row.phase <> p_phase - 1 then
      raise exception 'The immediately preceding report must still be approved.';
    end if;
    if parent_row.subject_id <> subject_value
       or parent_row.source_id <> source_value then
      raise exception 'Parent report belongs to another Outline.';
    end if;
    if report_kind_value = 'phase_2a' and parent_row.domain_id <> domain_value then
      raise exception 'Phase 2A parent must be the same Domain''s approved Phase 1 report.';
    end if;
    if report_kind_value = 'unit' and parent_row.domain_id <> (
      select domain_id from public."Aura_OutlineUnits" where id = unit_value
    ) then
      raise exception 'Phase 2 parent must be the Unit Domain''s approved Phase 1 report.';
    end if;
    if p_phase = 3 and parent_row.unit_id <> (
      select unit_id from public."Aura_OutlineWorkflows" where id = workflow_value
    ) then
      raise exception 'Phase 3 parent must be the Unit''s approved Phase 2 report.';
    end if;
    if p_phase between 4 and 6
       and parent_row.workflow_id <> workflow_value then
      raise exception 'Downstream report parent must belong to the same Workflow.';
    end if;
  end if;

  hash_value := md5(p_report::text);
  perform pg_advisory_xact_lock(
    hashtextextended(
      'outline-report:' || p_owner_type || ':' || p_owner_id::text || ':' || p_phase::text,
      0
    )
  );

  select * into existing_row
  from public."Aura_OutlineReports"
  where phase = p_phase
    and report_hash = hash_value
    and domain_id is not distinct from domain_value
    and unit_id is not distinct from unit_value
    and workflow_id is not distinct from workflow_value
    and status in ('awaiting_review', 'approved')
    and (
      p_phase <> 6
      or proposal_id = nullif(trim(p_proposal_id), '')
    )
  order by report_revision desc
  limit 1;
  if found then
    return to_jsonb(existing_row);
  end if;

  select coalesce(max(report_revision), 0) + 1
    into revision_value
  from public."Aura_OutlineReports"
  where phase = p_phase
    and domain_id is not distinct from domain_value
    and unit_id is not distinct from unit_value
    and workflow_id is not distinct from workflow_value;

  insert into public."Aura_OutlineReports" (
    subject_id, source_id, domain_id, unit_id, workflow_id,
    phase, report_kind, report_revision, report, report_hash,
    parent_report_id, proposal_id
  )
  values (
    subject_value, source_value, domain_value, unit_value, workflow_value,
    p_phase, report_kind_value, revision_value, p_report, hash_value,
    p_parent_report_id, nullif(trim(p_proposal_id), '')
  )
  returning * into saved_row;

  return to_jsonb(saved_row);
end;
$$;

-- Approves or rejects one exact immutable report. Approving a different report
-- supersedes the previous approved report and invalidates only its descendants.
create or replace function public.aura_outline_report_decide(
  p_report_id uuid,
  p_expected_hash text,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  selected_row public."Aura_OutlineReports"%rowtype;
  old_approved public."Aura_OutlineReports"%rowtype;
  parent_row public."Aura_OutlineReports"%rowtype;
  unit_for_workflow uuid;
  result_row public."Aura_OutlineReports"%rowtype;
  invalidated_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in before deciding an Outline report.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  select * into selected_row
  from public."Aura_OutlineReports"
  where id = p_report_id
  for update;
  if not found or not public.teacher_owns_subject(selected_row.subject_id) then
    raise exception 'Outline report does not exist or is not accessible.';
  end if;
  if selected_row.report_hash <> p_expected_hash then
    raise exception 'Report changed after review. Reload before deciding.';
  end if;
  if selected_row.status = p_decision then
    return jsonb_build_object(
      'report', to_jsonb(selected_row),
      'nextPhase', case
        when p_decision <> 'approved' then null
        when selected_row.report_kind = 'phase_2a' then 2
        when selected_row.phase < 6 then selected_row.phase + 1
        else null
      end,
      'invalidated', 0,
      'idempotent', true
    );
  end if;
  if selected_row.status in ('superseded', 'stale', 'failed') then
    raise exception 'This report is no longer eligible for a decision.';
  end if;
  if selected_row.phase > 1 then
    select * into parent_row
    from public."Aura_OutlineReports"
    where id = selected_row.parent_report_id
    for share;
    if not found or parent_row.status <> 'approved' then
      raise exception 'The report dependency is no longer approved.';
    end if;
  end if;
  if p_decision = 'approved' and selected_row.phase = 6
     and not exists (
       select 1
       from public."Aura_ReviewReceipts" as receipt
       where receipt.actor_id = auth.uid()
         and receipt.subject_id = selected_row.subject_id
         and receipt.stage = 'Outline'
         and receipt.target_id = selected_row.source_id
         and receipt.proposal_id = selected_row.proposal_id
         and receipt.value_hash = selected_row.report_hash
     ) then
    raise exception 'Phase 6 must be approved with the canonical Outline commit.';
  end if;

  if p_decision = 'rejected' then
    update public."Aura_OutlineReports"
    set status = 'rejected',
        rejected_by = auth.uid(),
        rejected_at = now(),
        decision_note = nullif(trim(p_note), '')
    where id = selected_row.id
    returning * into result_row;
    return jsonb_build_object(
      'report', to_jsonb(result_row),
      'nextPhase', null,
      'invalidated', 0,
      'idempotent', false
    );
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'outline-report-approve:' ||
      coalesce(selected_row.domain_id::text, selected_row.unit_id::text, selected_row.workflow_id::text) ||
      ':' || selected_row.phase::text,
      0
    )
  );

  select * into old_approved
  from public."Aura_OutlineReports"
  where phase = selected_row.phase
    and status = 'approved'
    and id <> selected_row.id
    and domain_id is not distinct from selected_row.domain_id
    and unit_id is not distinct from selected_row.unit_id
    and workflow_id is not distinct from selected_row.workflow_id
  for update;

  if found then
    update public."Aura_OutlineReports"
    set status = 'superseded',
        approved_by = null,
        approved_at = null,
        decision_note = 'Superseded by report ' || selected_row.id::text
    where id = old_approved.id;

    with recursive descendants as (
      select child.id
      from public."Aura_OutlineReports" as child
      where child.parent_report_id = old_approved.id
      union all
      select child.id
      from public."Aura_OutlineReports" as child
      join descendants as parent on parent.id = child.parent_report_id
    )
    update public."Aura_OutlineReports" as report_row
    set status = 'stale',
        approved_by = null,
        approved_at = null,
        rejected_by = null,
        rejected_at = null,
        decision_note = 'Upstream report was superseded'
    where report_row.id in (select id from descendants)
      and report_row.status not in ('superseded', 'stale');
    get diagnostics invalidated_count = row_count;
  end if;

  update public."Aura_OutlineReports"
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now(),
      rejected_by = null,
      rejected_at = null,
      decision_note = nullif(trim(p_note), ''),
      supersedes_report_id = old_approved.id
  where id = selected_row.id
  returning * into result_row;

  -- Rebuild the fast UI projection from the approved phase. These completion
  -- values describe progress only; report approval remains the phase gate.
  if result_row.phase = 1 then
    update public."Aura_OutlineDomains"
    set status = 'completed', revision = revision + 1
    where id = result_row.domain_id;

    if old_approved.id is not null then
      update public."Aura_OutlineUnits"
      set status = 'not_started', revision = revision + 1
      where domain_id = result_row.domain_id and archived_at is null;

      update public."Aura_OutlineWorkflows" as workflow_row
      set active_phase = 3,
          workflow_status = 'not_started',
          phase_3 = '{"status":"not_started"}'::jsonb,
          phase_4 = '{"status":"not_started"}'::jsonb,
          phase_5 = '{"status":"not_started"}'::jsonb,
          phase_6 = '{"status":"not_started"}'::jsonb,
          revision = revision + 1
      from public."Aura_OutlineUnits" as unit_row
      where unit_row.domain_id = result_row.domain_id
        and workflow_row.unit_id = unit_row.id;
    end if;
  elsif result_row.phase = 2 and result_row.report_kind = 'phase_2a' then
    update public."Aura_OutlineDomains"
    set status = 'in_progress', revision = revision + 1
    where id = result_row.domain_id;
  elsif result_row.phase = 2 then
    update public."Aura_OutlineUnits"
    set status = 'completed', revision = revision + 1
    where id = result_row.unit_id;

    update public."Aura_OutlineWorkflows"
    set active_phase = 3,
        workflow_status = 'running',
        phase_3 = '{"status":"ready"}'::jsonb,
        phase_4 = '{"status":"not_started"}'::jsonb,
        phase_5 = '{"status":"not_started"}'::jsonb,
        phase_6 = '{"status":"not_started"}'::jsonb,
        revision = revision + 1
    where unit_id = result_row.unit_id;
  else
    select unit_id into unit_for_workflow
    from public."Aura_OutlineWorkflows"
    where id = result_row.workflow_id;

    if result_row.phase = 3 then
      update public."Aura_OutlineWorkflows"
      set active_phase = 4,
          workflow_status = 'running',
          phase_3 = jsonb_build_object(
            'status', 'completed', 'reportId', result_row.id, 'report', result_row.report
          ),
          phase_4 = '{"status":"ready"}'::jsonb,
          phase_5 = '{"status":"not_started"}'::jsonb,
          phase_6 = '{"status":"not_started"}'::jsonb,
          revision = revision + 1
      where id = result_row.workflow_id;
    elsif result_row.phase = 4 then
      update public."Aura_OutlineWorkflows"
      set active_phase = 5,
          workflow_status = 'running',
          phase_4 = jsonb_build_object(
            'status', 'completed', 'reportId', result_row.id, 'report', result_row.report
          ),
          phase_5 = '{"status":"ready"}'::jsonb,
          phase_6 = '{"status":"not_started"}'::jsonb,
          revision = revision + 1
      where id = result_row.workflow_id;
    elsif result_row.phase = 5 then
      update public."Aura_OutlineWorkflows"
      set active_phase = 6,
          workflow_status = 'running',
          phase_5 = jsonb_build_object(
            'status', 'completed', 'reportId', result_row.id, 'report', result_row.report
          ),
          phase_6 = '{"status":"ready"}'::jsonb,
          revision = revision + 1
      where id = result_row.workflow_id;
    else
      update public."Aura_OutlineWorkflows"
      set active_phase = 6,
          workflow_status = 'completed',
          phase_6 = jsonb_build_object(
            'status', 'completed',
            'reportId', result_row.id,
            'proposalId', result_row.proposal_id
          ),
          revision = revision + 1
      where id = result_row.workflow_id;
    end if;
  end if;

  return jsonb_build_object(
    'report', to_jsonb(result_row),
    'nextPhase', case
      when result_row.report_kind = 'phase_2a' then 2
      when result_row.phase < 6 then result_row.phase + 1
      else null
    end,
    'invalidated', invalidated_count,
    'idempotent', false
  );
end;
$$;

revoke all on function public.aura_outline_report_create(text, uuid, smallint, jsonb, uuid, text)
  from public, anon;
revoke all on function public.aura_outline_report_decide(uuid, text, text, text)
  from public, anon;
grant execute on function public.aura_outline_report_create(text, uuid, smallint, jsonb, uuid, text)
  to authenticated;
grant execute on function public.aura_outline_report_decide(uuid, text, text, text)
  to authenticated;

-- Phase 6 report approval and the canonical Aura_Source commit occur in the
-- same aura_review_commit transaction. If the report is missing or stale, this
-- trigger raises and the content update, receipt, and decision all roll back.
create or replace function public.aura_outline_phase6_receipt_decide()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  report_row public."Aura_OutlineReports"%rowtype;
begin
  if new.stage <> 'Outline' then
    return new;
  end if;
  select * into report_row
  from public."Aura_OutlineReports"
  where proposal_id = new.proposal_id
    and phase = 6
    and subject_id = new.subject_id
    and source_id = new.target_id
    and report_hash = new.value_hash
    and status in ('awaiting_review', 'approved')
  order by report_revision desc
  limit 1;
  if not found then
    raise exception 'The Phase 6 report is not ready for approval. Wait for it to finish saving.';
  end if;
  perform public.aura_outline_report_decide(
    report_row.id,
    report_row.report_hash,
    'approved',
    'Approved with canonical Outline commit'
  );
  return new;
end;
$$;

drop trigger if exists aura_outline_phase6_receipt_decide
  on public."Aura_ReviewReceipts";
create trigger aura_outline_phase6_receipt_decide
  after insert on public."Aura_ReviewReceipts"
  for each row execute function public.aura_outline_phase6_receipt_decide();

revoke all on function public.aura_outline_phase6_receipt_decide()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_OutlineReports'
     ) then
    alter publication supabase_realtime add table public."Aura_OutlineReports";
  end if;
end;
$$;

commit;

select
  to_regclass('public."Aura_OutlineReports"') is not null as reports_table_exists,
  (select count(*) from public."Aura_OutlineReports") as report_count;
