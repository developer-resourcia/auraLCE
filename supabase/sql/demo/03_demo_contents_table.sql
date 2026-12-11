-- Aura DemoContents — stores Presenter, Practice, and Resource payloads for each topic in Aura_DemoTopics.
-- Review and run this file in the intended Supabase project. The application
-- does not execute schema SQL.
begin;

create table if not exists public."Aura_DemoContents" (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null unique references public."Aura_DemoTopics"(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  presenter   jsonb not null default '{}'::jsonb
                check (jsonb_typeof(presenter) = 'object'),
  practice    jsonb not null default '{}'::jsonb
                check (jsonb_typeof(practice) = 'object'),
  resource    jsonb not null default '[]'::jsonb
                check (jsonb_typeof(resource) in ('array', 'object')),
  scores      jsonb not null default '[]'::jsonb
                check (jsonb_typeof(scores) in ('array', 'object')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public."Aura_DemoContents"
  add column if not exists scores jsonb not null default '[]'::jsonb;

create index if not exists aura_demo_contents_user_topic_idx
  on public."Aura_DemoContents" (user_id, topic_id);

create or replace function public.aura_demo_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_demo_contents_touch_updated_at on public."Aura_DemoContents";
create trigger aura_demo_contents_touch_updated_at
  before update on public."Aura_DemoContents"
  for each row execute function public.aura_demo_touch_updated_at();

alter table public."Aura_DemoContents" disable row level security;

grant select, update (scores) on public."Aura_DemoContents" to anon;
grant select, insert, update, delete on public."Aura_DemoContents" to authenticated;

commit;

-- Optional verification after application:
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_DemoContents'
-- order by ordinal_position;
