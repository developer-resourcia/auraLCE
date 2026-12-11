begin;

-- Drop RPC functions created by 01_storage_sessions.sql, 02_storage_admission.sql, and 03_workspace_selection.sql
drop function if exists public.aura_engine_selection_save(uuid, bigint, jsonb);
drop function if exists public.aura_engine_selection_read(uuid);
drop function if exists public.aura_engine_storage_usage();
drop function if exists public.aura_engine_object_read(uuid, uuid);
drop function if exists public.aura_engine_messages_read(uuid, bigint);
drop function if exists public.aura_engine_workspace_restore(uuid);
drop function if exists public.aura_engine_task_read(uuid);
drop function if exists public.aura_engine_message_append(uuid, uuid, uuid);
drop function if exists public.aura_engine_object_publish(uuid, uuid, text, bigint);
drop function if exists public.aura_engine_object_reserve(uuid, uuid, text, text, text, text, text, bigint, text);
drop function if exists public.aura_engine_workspace_activate(uuid, bigint, uuid);
drop function if exists public.aura_engine_task_create(uuid, uuid, text, uuid, text);
drop function if exists public.aura_engine_workspace_create(uuid);

-- Drop circular foreign key before dropping tables in dependency order
alter table if exists public."Aura_EngineWorkspaces"
  drop constraint if exists engine_active_task_binding;

drop table if exists public."Aura_EngineMessages";
drop table if exists public."Aura_EngineObjects";
drop table if exists public."Aura_EngineTasks";
drop table if exists public."Aura_EngineWorkspaces";
drop table if exists public."Aura_EngineStorageLimits";

-- Drop trigger functions
drop function if exists public.aura_engine_storage_admit();
drop function if exists public.aura_engine_immutable_metadata();

commit;
