begin;

set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $verification$
begin
  if not exists (
    select 1
    from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'Aura_Versions'
      and relation.relkind = 'r'
      and relation.relrowsecurity
  ) then
    raise exception 'Expected Aura_Versions table with RLS enabled. Re-run verification before applying this proposal.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_policies policy_row
    where policy_row.schemaname = 'public'
      and policy_row.tablename = 'Aura_Versions'
      and policy_row.policyname = 'aura_versions_teacher_all'
      and policy_row.cmd = 'ALL'
      and policy_row.roles = array['authenticated']::name[]
      and policy_row.qual = 'teacher_owns_subject(subject_id)'
      and policy_row.with_check = 'teacher_owns_subject(subject_id)'
  ) then
    raise exception 'History ownership policy differs from the supplied report. Re-verify before applying.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_proc function_row
    where function_row.oid = pg_catalog.to_regprocedure('public.aura_versions_apply(uuid,text,text)')
      and not function_row.prosecdef
  ) then
    raise exception 'Expected invoker-security History RPC signature. Re-verify before applying.';
  end if;
end;
$verification$;

revoke all privileges on table public."Aura_Versions" from public, anon;
revoke truncate, references, trigger, maintain on table public."Aura_Versions" from authenticated;
grant select, insert, update, delete on table public."Aura_Versions" to authenticated;

revoke execute on function public.aura_versions_apply(uuid, text, text) from public, anon;
grant execute on function public.aura_versions_apply(uuid, text, text) to authenticated;

revoke execute on function public.aura_versions_prune() from public, anon, authenticated;
revoke execute on function public.aura_versions_stamp() from public, anon, authenticated;

commit;
