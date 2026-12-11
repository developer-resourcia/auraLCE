-- ════════════════════════════════════════════════════════════════════════════
-- Engine AI JSON generations — 04_engine_generations_table.sql (run once; safe to re-run)
-- Dedicated table public."Aura_EngineGenerations" storing every validated AI JSON
-- answer produced in the Engine so teachers can reopen, inspect, or restore any
-- generated answer from chat at any time (similar to Figma version cards).
--
--   • id             — unique UUID of the generation record
--   • proposal_id    — unique proposal identifier referenced by chat result cards
--   • user_id        — authenticated owner (auth.uid())
--   • workspace_id   — workspace session UUID where the generation occurred
--   • chat_id        — optional FK to Aura_EngineChats(id) (on delete set null)
--   • subject_id     — optional FK to Aura_Subjects(id) (on delete cascade)
--   • stage          — Engine stage ('Outline','Resource','Practice','Quiz','Present','Lesson')
--   • target_id      — UUID of the stage target row
--   • chapter_title  — display name of the chapter/scope
--   • target_label   — optional sub-target label (e.g. Resource title, Part, Segment)
--   • title          — concise generation card title
--   • summary        — generation summary text
--   • model          — AI model used (e.g. 'gemini-2.5-flash')
--   • status         — current resolution state ('pending','approved','declined')
--   • revision       — target revision hash at generation time
--   • context        — ReviewContext JSONB (className, subject, chapter, segments)
--   • before_json    — target JSON snapshot before this generation
--   • after_json     — full validated AI JSON answer (restorable at any time)
--   • report         — ReviewReport JSONB (summary, changes, warnings)
--   • stats          — diff stats JSONB (added, changed, removed, questionsCount)
--   • created_at     — generation timestamp
--   • updated_at     — last status/restore update timestamp
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_EngineGenerations" (
  id             uuid primary key default gen_random_uuid(),
  proposal_id    text not null check (length(trim(proposal_id)) > 0),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workspace_id   uuid,
  chat_id        uuid references public."Aura_EngineChats"(id) on delete set null,
  subject_id     uuid references public."Aura_Subjects"(id) on delete cascade,
  stage          text not null
                   check (stage in ('Outline', 'Resource', 'Practice', 'Quiz', 'Present', 'Lesson')),
  target_id      uuid not null,
  chapter_title  text not null default '',
  target_label   text,
  title          text not null default '',
  summary        text not null default '',
  model          text not null default '',
  status         text not null default 'pending'
                   check (status in ('pending', 'approved', 'declined')),
  revision       text not null default '0',
  context        jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(context) = 'object'),
  before_json    jsonb not null default 'null'::jsonb,
  after_json     jsonb not null default 'null'::jsonb,
  report         jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(report) = 'object'),
  stats          jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(stats) = 'object'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint aura_engine_generations_user_proposal_unique unique (user_id, proposal_id)
);

create index if not exists aura_engine_generations_user_created_idx
  on public."Aura_EngineGenerations" (user_id, created_at desc);

create index if not exists aura_engine_generations_target_created_idx
  on public."Aura_EngineGenerations" (target_id, stage, created_at desc);

create index if not exists aura_engine_generations_chat_created_idx
  on public."Aura_EngineGenerations" (chat_id, created_at desc);

create or replace function public.aura_engine_generations_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_engine_generations_touch_updated_at on public."Aura_EngineGenerations";
create trigger aura_engine_generations_touch_updated_at
  before update on public."Aura_EngineGenerations"
  for each row execute function public.aura_engine_generations_touch_updated_at();

alter table public."Aura_EngineGenerations" enable row level security;

drop policy if exists "aura_engine_generations_user_all" on public."Aura_EngineGenerations";
create policy "aura_engine_generations_user_all" on public."Aura_EngineGenerations"
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public."Aura_EngineGenerations" from anon;
grant select, insert, update, delete on public."Aura_EngineGenerations" to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_EngineGenerations'
     ) then
    alter publication supabase_realtime add table public."Aura_EngineGenerations";
  end if;
end;
$$;

commit;

-- Verification query (optional):
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_EngineGenerations'
-- order by ordinal_position;
