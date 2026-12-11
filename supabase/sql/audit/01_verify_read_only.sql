begin transaction isolation level repeatable read read only;

set local statement_timeout = '30s';
set local lock_timeout = '3s';

with seed_relations as (
  select relation.oid, namespace.nspname as schema_name, relation.relname as table_name
  from pg_catalog.pg_class relation
  join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
  where namespace.nspname = 'public'
    and left(relation.relname, 5) = 'Aura_'
    and relation.relkind in ('r', 'p', 'v', 'm')
), relevant_relations as (
  select seed.oid from seed_relations seed
  union
  select constraint_row.confrelid
  from pg_catalog.pg_constraint constraint_row
  join seed_relations seed on seed.oid = constraint_row.conrelid
  where constraint_row.contype = 'f'
), relations as (
  select relation.*, namespace.nspname as schema_name
  from pg_catalog.pg_class relation
  join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
  join relevant_relations relevant on relevant.oid = relation.oid
), relevant_functions as (
  select trigger_row.tgfoid as oid
  from pg_catalog.pg_trigger trigger_row
  join relations relation on relation.oid = trigger_row.tgrelid
  where not trigger_row.tgisinternal
  union
  select function_row.oid
  from pg_catalog.pg_proc function_row
  join pg_catalog.pg_namespace namespace on namespace.oid = function_row.pronamespace
  where namespace.nspname = 'public'
    and function_row.prokind = 'f'
    and (
      left(lower(function_row.proname), 5) = 'aura_'
      or function_row.proname in (
        'sync_final_structure_to_units',
        'sync_unit_contents_to_chapters',
        'sync_lessons_from_chapter_contents'
      )
      or function_row.prosecdef
    )
)
select jsonb_build_object(
  'report_version', 1,
  'collected_at', transaction_timestamp(),
  'database_name', current_database(),
  'database_version', current_setting('server_version'),
  'read_only', current_setting('transaction_read_only'),
  'session_role', session_user,
  'current_role', current_user,
  'expected_tables', (
    select jsonb_agg(jsonb_build_object(
      'name', expected.table_name,
      'exists', exists (
        select 1 from seed_relations seed where seed.table_name = expected.table_name
      )
    ) order by expected.table_name)
    from (values
      ('Aura_Source'), ('Aura_Units'), ('Aura_Chapters'), ('Aura_Lessons'),
      ('Aura_Segments'), ('Aura_Resources'), ('Aura_Practice'), ('Aura_QuizBank'),
      ('Aura_Versions'), ('Aura_Bibliography')
    ) expected(table_name)
  ),
  'roles', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', role_row.rolname,
      'bypass_rls', role_row.rolbypassrls,
      'superuser', role_row.rolsuper
    ) order by role_row.rolname), '[]'::jsonb)
    from pg_catalog.pg_roles role_row
    where role_row.rolname in ('anon', 'authenticated', 'service_role')
  ),
  'tables', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'name', relation.relname,
      'kind', relation.relkind,
      'owner', pg_catalog.pg_get_userbyid(relation.relowner),
      'rls_enabled', relation.relrowsecurity,
      'rls_forced', relation.relforcerowsecurity,
      'replica_identity', relation.relreplident
    ) order by relation.schema_name, relation.relname), '[]'::jsonb)
    from relations relation
  ),
  'columns', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'table', relation.relname,
      'position', attribute_row.attnum,
      'name', attribute_row.attname,
      'type', pg_catalog.format_type(attribute_row.atttypid, attribute_row.atttypmod),
      'not_null', attribute_row.attnotnull,
      'identity', attribute_row.attidentity,
      'generated', attribute_row.attgenerated,
      'default', pg_catalog.pg_get_expr(default_row.adbin, default_row.adrelid),
      'column_acl', attribute_row.attacl
    ) order by relation.schema_name, relation.relname, attribute_row.attnum), '[]'::jsonb)
    from relations relation
    join pg_catalog.pg_attribute attribute_row on attribute_row.attrelid = relation.oid
    left join pg_catalog.pg_attrdef default_row
      on default_row.adrelid = relation.oid and default_row.adnum = attribute_row.attnum
    where attribute_row.attnum > 0 and not attribute_row.attisdropped
  ),
  'policies', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', policy_row.schemaname,
      'table', policy_row.tablename,
      'name', policy_row.policyname,
      'permissive', policy_row.permissive,
      'roles', policy_row.roles,
      'command', policy_row.cmd,
      'using', policy_row.qual,
      'with_check', policy_row.with_check
    ) order by policy_row.schemaname, policy_row.tablename, policy_row.policyname), '[]'::jsonb)
    from pg_catalog.pg_policies policy_row
    join relations relation
      on relation.schema_name = policy_row.schemaname and relation.relname = policy_row.tablename
  ),
  'table_grants', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'table', relation.relname,
      'grantee', case when grant_row.grantee = 0 then 'PUBLIC'
        else pg_catalog.pg_get_userbyid(grant_row.grantee) end,
      'grantor', pg_catalog.pg_get_userbyid(grant_row.grantor),
      'privilege', grant_row.privilege_type,
      'grantable', grant_row.is_grantable
    ) order by relation.schema_name, relation.relname, grant_row.grantee, grant_row.privilege_type), '[]'::jsonb)
    from relations relation
    cross join lateral pg_catalog.aclexplode(
      coalesce(relation.relacl, pg_catalog.acldefault('r', relation.relowner))
    ) grant_row
  ),
  'constraints', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'table', relation.relname,
      'name', constraint_row.conname,
      'type', constraint_row.contype,
      'validated', constraint_row.convalidated,
      'deferrable', constraint_row.condeferrable,
      'initially_deferred', constraint_row.condeferred,
      'definition', pg_catalog.pg_get_constraintdef(constraint_row.oid, true)
    ) order by relation.schema_name, relation.relname, constraint_row.conname), '[]'::jsonb)
    from relations relation
    join pg_catalog.pg_constraint constraint_row on constraint_row.conrelid = relation.oid
  ),
  'indexes', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'table', relation.relname,
      'name', index_relation.relname,
      'unique', index_row.indisunique,
      'primary', index_row.indisprimary,
      'valid', index_row.indisvalid,
      'ready', index_row.indisready,
      'definition', pg_catalog.pg_get_indexdef(index_row.indexrelid)
    ) order by relation.schema_name, relation.relname, index_relation.relname), '[]'::jsonb)
    from relations relation
    join pg_catalog.pg_index index_row on index_row.indrelid = relation.oid
    join pg_catalog.pg_class index_relation on index_relation.oid = index_row.indexrelid
  ),
  'triggers', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'schema', relation.schema_name,
      'table', relation.relname,
      'name', trigger_row.tgname,
      'enabled', trigger_row.tgenabled,
      'function', trigger_row.tgfoid::regprocedure::text,
      'definition', pg_catalog.pg_get_triggerdef(trigger_row.oid, true)
    ) order by relation.schema_name, relation.relname, trigger_row.tgname), '[]'::jsonb)
    from relations relation
    join pg_catalog.pg_trigger trigger_row on trigger_row.tgrelid = relation.oid
    where not trigger_row.tgisinternal
  ),
  'public_function_inventory', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'signature', function_row.oid::regprocedure::text,
      'security_definer', function_row.prosecdef,
      'owner', pg_catalog.pg_get_userbyid(function_row.proowner),
      'settings', function_row.proconfig
    ) order by function_row.proname, function_row.oid), '[]'::jsonb)
    from pg_catalog.pg_proc function_row
    join pg_catalog.pg_namespace namespace on namespace.oid = function_row.pronamespace
    where namespace.nspname = 'public' and function_row.prokind = 'f'
  ),
  'relevant_function_definitions', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'signature', function_row.oid::regprocedure::text,
      'owner', pg_catalog.pg_get_userbyid(function_row.proowner),
      'security_definer', function_row.prosecdef,
      'settings', function_row.proconfig,
      'definition', pg_catalog.pg_get_functiondef(function_row.oid),
      'grants', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'grantee', case when grant_row.grantee = 0 then 'PUBLIC'
            else pg_catalog.pg_get_userbyid(grant_row.grantee) end,
          'privilege', grant_row.privilege_type,
          'grantable', grant_row.is_grantable
        ) order by grant_row.grantee, grant_row.privilege_type), '[]'::jsonb)
        from pg_catalog.aclexplode(
          coalesce(function_row.proacl, pg_catalog.acldefault('f', function_row.proowner))
        ) grant_row
      )
    ) order by function_row.proname, function_row.oid), '[]'::jsonb)
    from pg_catalog.pg_proc function_row
    join relevant_functions relevant on relevant.oid = function_row.oid
    where function_row.prokind = 'f'
  )
) as verification_report;

rollback;
