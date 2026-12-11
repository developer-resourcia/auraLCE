with expected_functions(signature) as (
  values ('public.aura_review_target(text,uuid,boolean)'),
    ('public.aura_review_read(text,uuid)'),
    ('public.aura_review_commit(text,uuid,text,jsonb,text)'),
    ('public.aura_review_status(text,uuid,text,jsonb,text)')
), functions as (
  select signature, to_regprocedure(signature) as oid from expected_functions
), expected_targets(table_name, column_name) as (
  values ('Aura_Resources', 'content'), ('Aura_Practice', 'questions'),
    ('Aura_QuizBank', 'questions'), ('Aura_Lessons', 'contents'),
    ('Aura_Segments', 'presentation'), ('Aura_Source', 'final_structure')
), checks as (
  select
    to_regclass('public."Aura_ReviewReceipts"') is not null as receipts_table_exists,
    coalesce((select relrowsecurity from pg_class where oid = to_regclass('public."Aura_ReviewReceipts"')), false) as receipts_rls_enabled,
    (select count(*) = 4 from functions where oid is not null) as all_four_functions_exist,
    (select count(*) = 4 from functions f join pg_proc p on p.oid = f.oid where not p.prosecdef) as all_functions_security_invoker,
    (select count(*) = 4 from functions f where f.oid is not null
      and has_function_privilege('authenticated', f.oid, 'EXECUTE')
      and not has_function_privilege('anon', f.oid, 'EXECUTE')) as function_permissions_correct,
    (select count(*) = 6 from expected_targets t join information_schema.columns c
      on c.table_schema = 'public' and c.table_name = t.table_name and c.column_name = t.column_name and c.data_type = 'jsonb'
      join pg_class relation on relation.oid = to_regclass(format('public.%I', t.table_name)) and relation.relrowsecurity) as all_target_columns_jsonb_and_rls_enabled,
    coalesce((select relrowsecurity from pg_class where oid = to_regclass('public."Aura_Versions"')), false) as history_rls_enabled,
    to_regprocedure('public.teacher_owns_subject(uuid)') is not null as ownership_helper_exists,
    (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'Aura_ReviewReceipts'
      and ((policyname = 'review_receipt_access' and cmd = 'SELECT') or (policyname = 'review_receipt_insert' and cmd = 'INSERT'))
      and roles = array['authenticated']::name[]
      and coalesce(qual, with_check) like '%auth.uid()%'
      and coalesce(qual, with_check) like '%teacher_owns_subject%') as receipt_policies_present,
    case when to_regclass('public."Aura_ReviewReceipts"') is null then false else
      has_table_privilege('authenticated', 'public."Aura_ReviewReceipts"', 'SELECT')
      and has_table_privilege('authenticated', 'public."Aura_ReviewReceipts"', 'INSERT')
      and not has_table_privilege('authenticated', 'public."Aura_ReviewReceipts"', 'UPDATE')
      and not has_table_privilege('authenticated', 'public."Aura_ReviewReceipts"', 'DELETE')
      and not has_table_privilege('anon', 'public."Aura_ReviewReceipts"', 'SELECT')
      and not has_table_privilege('anon', 'public."Aura_ReviewReceipts"', 'INSERT')
    end as receipt_permissions_correct
), result as (
  select to_jsonb(checks) as checks from checks
)
select jsonb_build_object(
  'mode', 'READ_ONLY. No content or schema changed.',
  'status', case when not exists (select 1 from jsonb_each(result.checks) entry where entry.value is distinct from 'true'::jsonb)
    then 'DEPLOYMENT_STRUCTURE_VERIFIED' else 'DEPLOYMENT_CHECK_FAILED' end,
  'checks', result.checks,
  'scope', 'Catalog structure and permissions only. Does not test approval transactions, tenant denial, rollback, retry recovery, triggers, or undo.'
) as review_approval_deployment_verification from result;
