-- Apply after 05_workflow_stale_revision_noop.sql.
-- Phase 6 stores the exact Aura_Source.final_structure JSON array so its
-- report hash can match the canonical review receipt hash.
begin;

alter table public."Aura_OutlineReports"
  drop constraint if exists aura_outline_reports_report_shape;
alter table public."Aura_OutlineReports"
  drop constraint if exists "Aura_OutlineReports_report_check";
alter table public."Aura_OutlineReports"
  add constraint aura_outline_reports_report_shape check (
    (phase between 1 and 5 and jsonb_typeof(report) = 'object')
    or
    (phase = 6 and jsonb_typeof(report) in ('array', 'object'))
  );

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

revoke all on function public.aura_outline_report_create(text, uuid, smallint, jsonb, uuid, text)
  from public, anon;
grant execute on function public.aura_outline_report_create(text, uuid, smallint, jsonb, uuid, text)
  to authenticated;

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
  if p_decision = 'rejected'
     and selected_row.phase = 6
     and selected_row.status = 'approved'
     and not exists (
       select 1
       from public."Aura_ReviewReceipts" as receipt
       where receipt.actor_id = auth.uid()
         and receipt.subject_id = selected_row.subject_id
         and receipt.stage = 'Outline'
         and receipt.target_id = selected_row.source_id
         and receipt.proposal_id like split_part(coalesce(selected_row.proposal_id, ''), ':', 1) || ':decline:%'
     ) then
    raise exception 'Approved Phase 6 reports must be rejected by reverting the canonical Outline commit.';
  end if;

  if p_decision = 'rejected' then
    update public."Aura_OutlineReports"
    set status = 'rejected',
        approved_by = null,
        approved_at = null,
        rejected_by = auth.uid(),
        rejected_at = now(),
        decision_note = nullif(trim(p_note), '')
    where id = selected_row.id
    returning * into result_row;

    if result_row.phase = 1
       and not exists (
         select 1
         from public."Aura_OutlineReports"
         where domain_id = result_row.domain_id
           and phase = 1
           and status = 'approved'
       ) then
      update public."Aura_OutlineDomains"
      set status = 'awaiting_review', revision = revision + 1
      where id = result_row.domain_id and status = 'completed';
    elsif result_row.phase = 2
       and result_row.report_kind = 'unit'
       and not exists (
         select 1
         from public."Aura_OutlineReports"
         where unit_id = result_row.unit_id
           and phase = 2
           and report_kind = 'unit'
           and status = 'approved'
       ) then
      update public."Aura_OutlineUnits"
      set status = 'awaiting_review', revision = revision + 1
      where id = result_row.unit_id and status = 'completed';
    elsif result_row.phase between 3 and 6
       and not exists (
         select 1
         from public."Aura_OutlineReports"
         where workflow_id = result_row.workflow_id
           and phase = result_row.phase
           and status = 'approved'
       ) then
      if result_row.phase = 3 then
        update public."Aura_OutlineWorkflows"
        set active_phase = 3,
            workflow_status = 'running',
            phase_3 = jsonb_build_object(
              'status', 'rejected', 'reportId', result_row.id, 'report', result_row.report
            ),
            revision = revision + 1
        where id = result_row.workflow_id;
      elsif result_row.phase = 4 then
        update public."Aura_OutlineWorkflows"
        set active_phase = 4,
            workflow_status = 'running',
            phase_4 = jsonb_build_object(
              'status', 'rejected', 'reportId', result_row.id, 'report', result_row.report
            ),
            revision = revision + 1
        where id = result_row.workflow_id;
      elsif result_row.phase = 5 then
        update public."Aura_OutlineWorkflows"
        set active_phase = 5,
            workflow_status = 'running',
            phase_5 = jsonb_build_object(
              'status', 'rejected', 'reportId', result_row.id, 'report', result_row.report
            ),
            revision = revision + 1
        where id = result_row.workflow_id;
      else
        update public."Aura_OutlineWorkflows"
        set active_phase = 6,
            workflow_status = 'running',
            phase_6 = jsonb_build_object(
              'status', 'rejected',
              'reportId', result_row.id,
              'proposalId', result_row.proposal_id
            ),
            revision = revision + 1
        where id = result_row.workflow_id;
      end if;
    end if;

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

revoke all on function public.aura_outline_report_decide(uuid, text, text, text)
  from public, anon;
grant execute on function public.aura_outline_report_decide(uuid, text, text, text)
  to authenticated;

create or replace function public.aura_outline_phase6_receipt_decide()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  report_row public."Aura_OutlineReports"%rowtype;
  base_proposal_id text;
begin
  if new.stage <> 'Outline' then
    return new;
  end if;
  if position(':decline:' in new.proposal_id) > 0 then
    base_proposal_id := split_part(new.proposal_id, ':decline:', 1);
    select * into report_row
    from public."Aura_OutlineReports"
    where phase = 6
      and subject_id = new.subject_id
      and source_id = new.target_id
      and (
        proposal_id = base_proposal_id
        or proposal_id like base_proposal_id || ':%'
      )
      and status in ('approved', 'rejected')
    order by report_revision desc
    limit 1;
    if not found then
      raise exception 'The Phase 6 report is not ready for revert.';
    end if;
    perform public.aura_outline_report_decide(
      report_row.id,
      report_row.report_hash,
      'rejected',
      'Reverted approved Outline commit'
    );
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

revoke all on function public.aura_outline_phase6_receipt_decide()
  from public, anon, authenticated;

commit;
