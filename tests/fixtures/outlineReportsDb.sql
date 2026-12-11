create extension if not exists pgcrypto;

create role anon nologin;
create role authenticated nologin;
create schema auth;

create table auth.users (
  id uuid primary key
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid
$$;

create function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;

create table public."Aura_Subjects" (
  id uuid primary key,
  owner_id uuid not null references auth.users(id)
);

create function public.teacher_owns_subject(subject uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public."Aura_Subjects"
    where id = subject and owner_id = auth.uid()
  )
$$;

create table public."Aura_Source" (
  id uuid primary key,
  subject_id uuid not null references public."Aura_Subjects"(id),
  final_structure jsonb,
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
alter table public."Aura_Source" enable row level security;
create policy source_owner on public."Aura_Source"
  for all to authenticated
  using (public.teacher_owns_subject(subject_id))
  with check (public.teacher_owns_subject(subject_id));
grant select, update on public."Aura_Source" to authenticated;

create table public."Aura_EngineChats" (
  id uuid primary key,
  user_id uuid not null references auth.users(id)
);

-- The Phase 2 architecture migration replaces this legacy table.
create table public."Aura_OutlineWorkflows" (
  id uuid primary key default gen_random_uuid()
);

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');
insert into public."Aura_Subjects" (id, owner_id) values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111');
insert into public."Aura_Source" (id, subject_id, final_structure) values
  ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', '{"published":"original"}');
