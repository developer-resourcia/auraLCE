-- Aura DemoTopics — standalone, user-owned topics (Subject, Grade, Topic) for the Demo topic list.
-- Review and run this file in the intended Supabase project. The application
-- does not execute schema SQL.
begin;

create table if not exists public."Aura_DemoTopics" (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject        text not null
                   check (length(trim(subject)) between 1 and 200),
  grade          text not null
                   check (length(trim(grade)) between 1 and 100),
  topic          text not null
                   check (length(trim(topic)) between 1 and 200),
  display_order  integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists aura_demo_topics_user_order_idx
  on public."Aura_DemoTopics" (user_id, display_order asc, created_at asc);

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

drop trigger if exists aura_demo_topics_touch_updated_at on public."Aura_DemoTopics";
create trigger aura_demo_topics_touch_updated_at
  before update on public."Aura_DemoTopics"
  for each row execute function public.aura_demo_touch_updated_at();

alter table public."Aura_DemoTopics" disable row level security;

grant select on public."Aura_DemoTopics" to anon;
grant select, insert, update, delete on public."Aura_DemoTopics" to authenticated;

commit;

-- Optional verification after application:
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_DemoTopics'
-- order by ordinal_position;
