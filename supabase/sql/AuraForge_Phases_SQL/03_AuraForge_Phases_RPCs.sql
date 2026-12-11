-- ============================================================================
-- AuraForge Consolidated Phase Architecture — File 3 of 3
-- RPC Functions for public."AuraForge_PhaseWorkflows" & public."AuraForge_PhaseReports"
--
-- Apply after 01_AuraForge_PhaseWorkflows.sql and 02_AuraForge_PhaseReports.sql.
-- Non-destructive migration: does NOT drop or alter any existing tables or RPCs.
--
-- Functions provided:
--   1. public.auraforge_phase_workflows_sync(p_rows jsonb)
--   2. public.auraforge_phase_report_upsert(...)
--   3. public.auraforge_phase_report_decide(...)
--   4. public.auraforge_phase_delete(...)
-- ============================================================================

begin;

-- ── 1. Atomic bulk sync for AuraForge_PhaseWorkflows ─────────────────────────
-- Stale-revision safe: if expected_revision is null or does not match the
-- locked row's current revision, returns the authoritative existing row
-- instead of raising SQLSTATE 40001 so stale tabs never enter retry loops.

create or replace function public.auraforge_phase_workflows_sync(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item               jsonb;
  existing_row       public."AuraForge_PhaseWorkflows"%rowtype;
  saved_row          public."AuraForge_PhaseWorkflows"%rowtype;
  result_rows        jsonb := '[]'::jsonb;
  row_id             uuid;
  subject_id_value   uuid;
  stage_value        text;
  target_id_value    uuid;
  scope_key_value    text;
  workspace_id_value uuid;
  chat_id_value      uuid;
  expected_revision  bigint;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving Phase Workflows.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Phase workflow sync requires a JSON array.';
  end if;
  if jsonb_array_length(p_rows) > 200 then
    raise exception 'Phase workflow sync accepts at most 200 rows.';
  end if;

  for item in select value from jsonb_array_elements(p_rows)
  loop
    row_id := nullif(item->>'id', '')::uuid;
    subject_id_value := nullif(item->>'subject_id', '')::uuid;
    stage_value := trim(coalesce(item->>'stage', ''));
    target_id_value := nullif(item->>'target_id', '')::uuid;
    scope_key_value := coalesce(nullif(trim(coalesce(item->>'scope_key', '')), ''), 'default');
    workspace_id_value := nullif(item->>'workspace_id', '')::uuid;
    chat_id_value := nullif(item->>'chat_id', '')::uuid;
    expected_revision := nullif(item->>'revision', '')::bigint;

    if subject_id_value is null or target_id_value is null or stage_value = '' then
      raise exception 'Phase workflow identity (subject_id, stage, target_id) is incomplete.';
    end if;
    if not public.teacher_owns_subject(subject_id_value) then
      raise exception 'You do not have permission to save Phase Workflows for this subject.';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended('auraforge-wf:' || stage_value || ':' || target_id_value::text || ':' || scope_key_value, 0)
    );

    if row_id is not null then
      select * into existing_row
      from public."AuraForge_PhaseWorkflows"
      where id = row_id
      for update;
    else
      select * into existing_row
      from public."AuraForge_PhaseWorkflows"
      where stage = stage_value
        and target_id = target_id_value
        and scope_key = scope_key_value
      for update;
    end if;

    if row_id is not null and not found then
      raise exception 'Phase Workflow no longer exists. Reload and retry.';
    end if;

    if found then
      if existing_row.subject_id <> subject_id_value
         or existing_row.stage <> stage_value
         or existing_row.target_id <> target_id_value then
        raise exception 'An existing Phase Workflow cannot be moved to another subject, stage, or target.';
      end if;

      if expected_revision is null or expected_revision <> existing_row.revision then
        saved_row := existing_row;
      else
        update public."AuraForge_PhaseWorkflows"
        set
          scope_key = scope_key_value,
          title = coalesce(nullif(trim(coalesce(item->>'title', '')), ''), existing_row.title),
          order_index = coalesce((item->>'order_index')::integer, existing_row.order_index),
          active_phase = coalesce((item->>'active_phase')::smallint, existing_row.active_phase),
          workflow_status = coalesce(nullif(item->>'workflow_status', ''), existing_row.workflow_status),
          structure = coalesce(item->'structure', existing_row.structure),
          workspace_id = coalesce(workspace_id_value, existing_row.workspace_id),
          chat_id = coalesce(chat_id_value, existing_row.chat_id),
          archived_at = case
            when item ? 'archived_at' then nullif(item->>'archived_at', '')::timestamptz
            else existing_row.archived_at
          end,
          revision = existing_row.revision + 1
        where id = existing_row.id
        returning * into saved_row;
      end if;
    else
      insert into public."AuraForge_PhaseWorkflows" (
        subject_id,
        stage,
        target_id,
        scope_key,
        title,
        order_index,
        active_phase,
        workflow_status,
        structure,
        workspace_id,
        chat_id,
        archived_at
      )
      values (
        subject_id_value,
        stage_value,
        target_id_value,
        scope_key_value,
        coalesce(nullif(trim(coalesce(item->>'title', '')), ''), 'Untitled Workflow'),
        coalesce((item->>'order_index')::integer, 0),
        coalesce((item->>'active_phase')::smallint, 1),
        coalesce(nullif(item->>'workflow_status', ''), 'awaiting_review'),
        coalesce(item->'structure', '{}'::jsonb),
        workspace_id_value,
        chat_id_value,
        nullif(item->>'archived_at', '')::timestamptz
      )
      returning * into saved_row;
    end if;

    result_rows := result_rows || jsonb_build_array(to_jsonb(saved_row));
  end loop;

  return result_rows;
end;
$$;

-- ── 2. Create or In-Place Edit a Phase Report ────────────────────────────────
-- Supports both initial report creation (Input Mode) and in-place report
-- updates (Feedback -> PhaseEdits Mode) without creating duplicate report cards.

create or replace function public.auraforge_phase_report_upsert(
  p_workflow_id      uuid,
  p_phase            smallint,
  p_report_kind      text,
  p_report           jsonb,
  p_unit_key         text default '',
  p_parent_report_id uuid default null,
  p_proposal_id      text default null,
  p_edit_in_place    boolean default true,
  p_feedback_note    text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  workflow_row    public."AuraForge_PhaseWorkflows"%rowtype;
  existing_report public."AuraForge_PhaseReports"%rowtype;
  saved_report    public."AuraForge_PhaseReports"%rowtype;
  clean_unit_key  text := trim(coalesce(p_unit_key, ''));
  clean_kind      text := trim(coalesce(p_report_kind, ''));
  clean_report    jsonb := coalesce(p_report, '{}'::jsonb);
  computed_hash   text := md5(coalesce(p_report, '{}'::jsonb)::text);
  next_revision   integer;
  feedback_entry  jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in before saving a Phase Report.';
  end if;
  if p_workflow_id is null or clean_kind = '' then
    raise exception 'Phase report workflow_id and report_kind are required.';
  end if;

  select * into workflow_row
  from public."AuraForge_PhaseWorkflows"
  where id = p_workflow_id
    and archived_at is null
  for update;

  if not found or not public.teacher_owns_subject(workflow_row.subject_id) then
    raise exception 'Phase Workflow does not exist or is not accessible.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'auraforge-report:' || p_workflow_id::text || ':' || clean_unit_key || ':' || p_phase::text || ':' || clean_kind,
      0
    )
  );

  -- If an identical report hash already exists in awaiting_review or approved state, return it idempotently.
  select * into existing_report
  from public."AuraForge_PhaseReports"
  where workflow_id = p_workflow_id
    and unit_key = clean_unit_key
    and phase = p_phase
    and report_kind = clean_kind
    and report_hash = computed_hash
    and status in ('awaiting_review', 'approved')
  order by report_revision desc
  limit 1;

  if found then
    return to_jsonb(existing_report);
  end if;

  -- In-place Feedback Edit mode: update the active awaiting_review report row in place.
  if coalesce(p_edit_in_place, true) then
    select * into existing_report
    from public."AuraForge_PhaseReports"
    where workflow_id = p_workflow_id
      and unit_key = clean_unit_key
      and phase = p_phase
      and report_kind = clean_kind
      and status = 'awaiting_review'
    order by report_revision desc
    limit 1
    for update;

    if found then
      feedback_entry := case
        when nullif(trim(coalesce(p_feedback_note, '')), '') is not null then
          jsonb_build_array(
            jsonb_build_object(
              'note', trim(p_feedback_note),
              'edited_at', now(),
              'previous_hash', existing_report.report_hash
            )
          )
        else '[]'::jsonb
      end;

      update public."AuraForge_PhaseReports"
      set
        report = clean_report,
        report_hash = computed_hash,
        parent_report_id = coalesce(p_parent_report_id, existing_report.parent_report_id),
        proposal_id = coalesce(nullif(trim(coalesce(p_proposal_id, '')), ''), existing_report.proposal_id),
        feedback_history = existing_report.feedback_history || feedback_entry,
        generated_at = now()
      where id = existing_report.id
      returning * into saved_report;

      return to_jsonb(saved_report);
    end if;
  end if;

  select coalesce(max(report_revision), 0) + 1 into next_revision
  from public."AuraForge_PhaseReports"
  where workflow_id = p_workflow_id
    and unit_key = clean_unit_key
    and phase = p_phase
    and report_kind = clean_kind;

  insert into public."AuraForge_PhaseReports" (
    workflow_id,
    subject_id,
    stage,
    target_id,
    unit_key,
    phase,
    report_kind,
    report_revision,
    report,
    report_hash,
    status,
    parent_report_id,
    proposal_id
  )
  values (
    p_workflow_id,
    workflow_row.subject_id,
    workflow_row.stage,
    workflow_row.target_id,
    clean_unit_key,
    p_phase,
    clean_kind,
    next_revision,
    clean_report,
    computed_hash,
    'awaiting_review',
    p_parent_report_id,
    nullif(trim(coalesce(p_proposal_id, '')), '')
  )
  returning * into saved_report;

  return to_jsonb(saved_report);
end;
$$;

-- ── 3. Approve or Reject a Phase Report ──────────────────────────────────────
-- Approving a report supersedes any previous approved report for the same slot,
-- marks downstream phase reports for that workflow/unit as stale, and advances
-- the parent workflow projection.

create or replace function public.auraforge_phase_report_decide(
  p_report_id     uuid,
  p_expected_hash text default null,
  p_decision      text default 'approved',
  p_note          text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  selected_row      public."AuraForge_PhaseReports"%rowtype;
  workflow_row      public."AuraForge_PhaseWorkflows"%rowtype;
  old_approved      public."AuraForge_PhaseReports"%rowtype;
  result_row        public."AuraForge_PhaseReports"%rowtype;
  invalidated_count integer := 0;
  max_phase_for_stage smallint;
  next_phase_value  smallint;
begin
  if auth.uid() is null then
    raise exception 'Sign in before deciding a Phase Report.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  select * into selected_row
  from public."AuraForge_PhaseReports"
  where id = p_report_id
  for update;

  if not found or not public.teacher_owns_subject(selected_row.subject_id) then
    raise exception 'Phase Report does not exist or is not accessible.';
  end if;

  if nullif(trim(coalesce(p_expected_hash, '')), '') is not null
     and selected_row.report_hash <> trim(p_expected_hash) then
    raise exception 'The report changed since it was opened. Reload and review the latest version.';
  end if;

  if selected_row.status = p_decision then
    return jsonb_build_object(
      'report', to_jsonb(selected_row),
      'nextPhase', null,
      'invalidated', 0,
      'idempotent', true
    );
  end if;

  select * into workflow_row
  from public."AuraForge_PhaseWorkflows"
  where id = selected_row.workflow_id
  for update;

  max_phase_for_stage := case
    when selected_row.stage = 'Outline' then 6
    when selected_row.stage in ('Practice', 'Quiz', 'Present') then 2
    else 3
  end;

  if p_decision = 'rejected' then
    update public."AuraForge_PhaseReports"
    set
      status = 'rejected',
      rejected_by = auth.uid(),
      rejected_at = now(),
      approved_by = null,
      approved_at = null,
      decision_note = nullif(trim(coalesce(p_note, '')), '')
    where id = selected_row.id
    returning * into result_row;

    return jsonb_build_object(
      'report', to_jsonb(result_row),
      'nextPhase', null,
      'invalidated', 0,
      'idempotent', false
    );
  end if;

  -- Supersede any prior approved report for the same slot.
  select * into old_approved
  from public."AuraForge_PhaseReports"
  where workflow_id = selected_row.workflow_id
    and unit_key = selected_row.unit_key
    and phase = selected_row.phase
    and report_kind = selected_row.report_kind
    and status = 'approved'
    and id <> selected_row.id
  for update;

  if found then
    update public."AuraForge_PhaseReports"
    set status = 'superseded'
    where id = old_approved.id;

    update public."AuraForge_PhaseReports"
    set
      status = 'stale',
      approved_by = null,
      approved_at = null,
      rejected_by = null,
      rejected_at = null
    where workflow_id = selected_row.workflow_id
      and (selected_row.unit_key = '' or unit_key = selected_row.unit_key)
      and phase > selected_row.phase
      and status in ('awaiting_review', 'approved');

    get diagnostics invalidated_count = row_count;
  end if;

  update public."AuraForge_PhaseReports"
  set
    status = 'approved',
    approved_by = auth.uid(),
    approved_at = now(),
    rejected_by = null,
    rejected_at = null,
    decision_note = nullif(trim(coalesce(p_note, '')), ''),
    supersedes_report_id = old_approved.id
  where id = selected_row.id
  returning * into result_row;

  next_phase_value := case
    when result_row.report_kind = 'phase_2a' then 2
    when result_row.phase < max_phase_for_stage then result_row.phase + 1
    else null
  end;

  update public."AuraForge_PhaseWorkflows"
  set
    active_phase = coalesce(next_phase_value, max_phase_for_stage),
    workflow_status = case
      when next_phase_value is null then 'completed'
      else 'in_progress'
    end,
    revision = workflow_row.revision + 1
  where id = workflow_row.id;

  return jsonb_build_object(
    'report', to_jsonb(result_row),
    'nextPhase', next_phase_value,
    'invalidated', invalidated_count,
    'idempotent', false
  );
end;
$$;

-- ── 4. Delete a Phase or Workflow ────────────────────────────────────────────

create or replace function public.auraforge_phase_delete(
  p_workflow_id uuid,
  p_phase       smallint default null,
  p_unit_key    text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  workflow_row   public."AuraForge_PhaseWorkflows"%rowtype;
  clean_unit_key text := trim(coalesce(p_unit_key, ''));
  deleted_count  integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in before deleting a Phase.';
  end if;

  select * into workflow_row
  from public."AuraForge_PhaseWorkflows"
  where id = p_workflow_id
  for update;

  if not found or not public.teacher_owns_subject(workflow_row.subject_id) then
    raise exception 'Phase Workflow does not exist or is not accessible.';
  end if;

  if p_phase is null or (p_phase = 1 and clean_unit_key = '') then
    delete from public."AuraForge_PhaseWorkflows"
    where id = p_workflow_id;
    return jsonb_build_object('deletedWorkflow', true, 'workflowId', p_workflow_id);
  end if;

  delete from public."AuraForge_PhaseReports"
  where workflow_id = p_workflow_id
    and (clean_unit_key = '' or unit_key = clean_unit_key)
    and phase >= p_phase;

  get diagnostics deleted_count = row_count;

  update public."AuraForge_PhaseWorkflows"
  set
    active_phase = greatest(1, p_phase),
    workflow_status = 'in_progress',
    revision = workflow_row.revision + 1
  where id = p_workflow_id;

  return jsonb_build_object(
    'deletedWorkflow', false,
    'workflowId', p_workflow_id,
    'phase', p_phase,
    'deletedReports', deleted_count
  );
end;
$$;

revoke all on function public.auraforge_phase_workflows_sync(jsonb) from public, anon;
revoke all on function public.auraforge_phase_report_upsert(uuid, smallint, text, jsonb, text, uuid, text, boolean, text) from public, anon;
revoke all on function public.auraforge_phase_report_decide(uuid, text, text, text) from public, anon;
revoke all on function public.auraforge_phase_delete(uuid, smallint, text) from public, anon;

grant execute on function public.auraforge_phase_workflows_sync(jsonb) to authenticated;
grant execute on function public.auraforge_phase_report_upsert(uuid, smallint, text, jsonb, text, uuid, text, boolean, text) to authenticated;
grant execute on function public.auraforge_phase_report_decide(uuid, text, text, text) to authenticated;
grant execute on function public.auraforge_phase_delete(uuid, smallint, text) to authenticated;

commit;
