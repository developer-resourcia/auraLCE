-- Aura Demo — standalone, user-owned Presenter and Practice documents.
-- Review and run this file in the intended Supabase project. The application
-- does not execute schema SQL.
begin;

create table if not exists public."Aura_Demo" (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null
                check (kind in ('Presenter', 'Practice')),
  title       text not null default 'Untitled'
                check (length(trim(title)) between 1 and 200),
  contents    jsonb not null default '{}'::jsonb
                check (jsonb_typeof(contents) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists aura_demo_user_kind_updated_idx
  on public."Aura_Demo" (user_id, kind, updated_at desc);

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

drop trigger if exists aura_demo_touch_updated_at on public."Aura_Demo";
create trigger aura_demo_touch_updated_at
  before update on public."Aura_Demo"
  for each row execute function public.aura_demo_touch_updated_at();

alter table public."Aura_Demo" enable row level security;

drop policy if exists "aura_demo_user_all" on public."Aura_Demo";
create policy "aura_demo_user_all" on public."Aura_Demo"
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public."Aura_Demo" from anon;
grant select, insert, update, delete on public."Aura_Demo" to authenticated;

commit;

-- Optional verification after application:
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_Demo'
-- order by ordinal_position;
--
-- select policyname, roles, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public' and tablename = 'Aura_Demo';
