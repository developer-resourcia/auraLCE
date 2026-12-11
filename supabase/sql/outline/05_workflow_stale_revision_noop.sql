-- Apply after 02_fresh_curriculum_architecture.sql.
--
-- Existing browser bundles can retain an old Aura_OutlineWorkflows revision
-- after an approval advances the workflow server-side. A stale write must not
-- overwrite that authoritative approval projection, and raising SQLSTATE 40001
-- makes old clients retry indefinitely. Return the locked authoritative row
-- instead so the caller converges and stops retrying.
begin;

create or replace function public.aura_outline_workflows_sync_v2(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  item               jsonb;
  existing_row       public."Aura_OutlineWorkflows"%rowtype;
  saved_row          public."Aura_OutlineWorkflows"%rowtype;
  result_rows        jsonb := '[]'::jsonb;
  row_id             uuid;
  unit_id_value      uuid;
  workspace_id_value uuid;
  chat_id_value      uuid;
  expected_revision  bigint;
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

revoke all on function public.aura_outline_workflows_sync_v2(jsonb)
  from public, anon;
grant execute on function public.aura_outline_workflows_sync_v2(jsonb)
  to authenticated;

commit;
