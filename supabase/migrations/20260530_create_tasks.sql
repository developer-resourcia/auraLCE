-- Tasks table
-- Each row is a weekly task assigned to a subject. Subtasks live in a jsonb array
-- so we can append/edit them from the client without schema changes.

create table if not exists public."Tasks" (
  id            uuid        primary key default gen_random_uuid(),
  subject_id    uuid        not null references public."Subjects"(id) on delete cascade,
  created_by    uuid        not null,
  title         text        not null,
  description   text,
  start_at      timestamptz not null,   -- Monday 09:00 of the chosen week
  deadline_at   timestamptz not null,   -- Saturday 23:59 of the chosen week
  subtasks      jsonb       not null default '[]'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint tasks_window_chk check (deadline_at > start_at)
);

create index if not exists tasks_subject_id_idx     on public."Tasks" (subject_id);
create index if not exists tasks_subject_window_idx on public."Tasks" (subject_id, start_at, deadline_at);
create index if not exists tasks_subtasks_gin_idx   on public."Tasks" using gin (subtasks);

-- keep updated_at in sync
create or replace function public.tasks_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public."Tasks";
create trigger tasks_set_updated_at
  before update on public."Tasks"
  for each row execute function public.tasks_set_updated_at();

-- Append one or more subtasks to the end of the subtasks array.
-- Pass either a single subtask object or a jsonb array of subtasks.
create or replace function public.tasks_append_subtasks(p_task_id uuid, p_subtasks jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_payload jsonb;
  v_result  jsonb;
begin
  v_payload := case
    when jsonb_typeof(p_subtasks) = 'array' then p_subtasks
    else jsonb_build_array(p_subtasks)
  end;

  update public."Tasks"
     set subtasks = coalesce(subtasks, '[]'::jsonb) || v_payload
   where id = p_task_id
  returning subtasks into v_result;

  return v_result;
end;
$$;

-- Row level security
alter table public."Tasks" enable row level security;

drop policy if exists "Tasks read access" on public."Tasks";
create policy "Tasks read access"
  on public."Tasks" for select
  using (auth.role() = 'authenticated');

drop policy if exists "Tasks owner write" on public."Tasks";
create policy "Tasks owner write"
  on public."Tasks" for all
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);
