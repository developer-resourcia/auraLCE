-- Apply after 06_phase6_array_reports_and_identity.sql.
-- Deletes one Phase Pane card and resets only that card's downstream lineage.
begin;

create or replace function public.aura_outline_phase_delete(
  p_phase smallint,
  p_domain_id uuid default null,
  p_unit_id uuid default null,
  p_workflow_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  subject_value uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in before deleting an Outline phase.';
  end if;
  if p_phase not between 1 and 6 then
    raise exception 'Outline phase must be between 1 and 6.';
  end if;

  if p_phase = 1 then
    select subject_id into subject_value
    from public."Aura_OutlineDomains"
    where id = p_domain_id and archived_at is null;
  elsif p_phase = 2 then
    select d.subject_id into subject_value
    from public."Aura_OutlineUnits" u
    join public."Aura_OutlineDomains" d on d.id = u.domain_id
    where u.id = p_unit_id and u.archived_at is null and d.archived_at is null;
  else
    select d.subject_id into subject_value
    from public."Aura_OutlineWorkflows" w
    join public."Aura_OutlineUnits" u on u.id = w.unit_id
    join public."Aura_OutlineDomains" d on d.id = u.domain_id
    where w.id = p_workflow_id and u.archived_at is null and d.archived_at is null;
  end if;

  if subject_value is null or not public.teacher_owns_subject(subject_value) then
    raise exception 'Outline phase does not exist or is not accessible.';
  end if;

  if p_phase = 1 then
    delete from public."Aura_OutlineDomains" where id = p_domain_id;
    return;
  end if;
  if p_phase = 2 then
    delete from public."Aura_OutlineUnits" where id = p_unit_id;
    return;
  end if;

  delete from public."Aura_OutlineReports"
  where workflow_id = p_workflow_id and phase >= p_phase;

  update public."Aura_OutlineWorkflows"
  set active_phase = p_phase,
      workflow_status = 'running',
      phase_3 = case when p_phase <= 3 then '{"status":"ready"}'::jsonb else phase_3 end,
      phase_4 = case when p_phase <= 4 then
        case when p_phase = 4 then '{"status":"ready"}'::jsonb else '{"status":"not_started"}'::jsonb end
        else phase_4 end,
      phase_5 = case when p_phase <= 5 then
        case when p_phase = 5 then '{"status":"ready"}'::jsonb else '{"status":"not_started"}'::jsonb end
        else phase_5 end,
      phase_6 = case when p_phase = 6 then '{"status":"ready"}'::jsonb else '{"status":"not_started"}'::jsonb end,
      revision = revision + 1
  where id = p_workflow_id;
end;
$$;

revoke all on function public.aura_outline_phase_delete(smallint, uuid, uuid, uuid)
  from public, anon;
grant execute on function public.aura_outline_phase_delete(smallint, uuid, uuid, uuid)
  to authenticated;

commit;
