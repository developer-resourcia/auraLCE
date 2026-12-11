-- ════════════════════════════════════════════════════════════════════════════
-- Engine chat history — 01_engine_chats_table.sql   (run once; safe to re-run)
-- Single table public."Aura_EngineChats" storing persistent Engine chat threads
-- organized in the History pane by Workspace (workspace_id) -> Stage -> Chat.
--
--   • id             — unique UUID of the chat thread
--   • workspace_id   — unique UUID of the workspace session/tab
--   • user_id        — authenticated owner (auth.uid())
--   • class_id       — optional FK to Aura_Classes(id)
--   • subject_id     — optional FK to Aura_Subjects(id)
--   • stage          — Engine stage ('Chat','Source','Outline','Resource','Practice','Quiz','Present','Lesson')
--   • title          — chat display name in the History pane
--   • messages       — JSONB array of chat + Forge Bot (is_bot) messages
--   • target_context — JSONB object with active chapter/resource/part/segment metadata
--   • created_at     — creation timestamp
--   • updated_at     — last activity timestamp (auto-updated on row update)
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_EngineChats" (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null,
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id        uuid references public."Aura_Classes"(id) on delete set null,
  subject_id      uuid references public."Aura_Subjects"(id) on delete cascade,
  stage           text not null default 'Chat'
                    check (stage in ('Chat', 'Source', 'Outline', 'Resource', 'Practice', 'Quiz', 'Present', 'Lesson')),
  title           text not null default 'New chat',
  messages        jsonb not null default '[]'::jsonb
                    check (jsonb_typeof(messages) = 'array'),
  target_context  jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(target_context) = 'object'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists aura_engine_chats_user_updated_idx
  on public."Aura_EngineChats" (user_id, updated_at desc);

create index if not exists aura_engine_chats_workspace_stage_idx
  on public."Aura_EngineChats" (workspace_id, stage, updated_at desc);

create index if not exists aura_engine_chats_subject_idx
  on public."Aura_EngineChats" (subject_id, updated_at desc);

create or replace function public.aura_engine_chats_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_engine_chats_touch_updated_at on public."Aura_EngineChats";
create trigger aura_engine_chats_touch_updated_at
  before update on public."Aura_EngineChats"
  for each row execute function public.aura_engine_chats_touch_updated_at();

alter table public."Aura_EngineChats" enable row level security;

drop policy if exists "aura_engine_chats_user_all" on public."Aura_EngineChats";
create policy "aura_engine_chats_user_all" on public."Aura_EngineChats"
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public."Aura_EngineChats" from anon;
grant select, insert, update, delete on public."Aura_EngineChats" to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_EngineChats'
     ) then
    alter publication supabase_realtime add table public."Aura_EngineChats";
  end if;
end;
$$;

commit;

-- Verification query (optional):
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_EngineChats'
-- order by ordinal_position;
