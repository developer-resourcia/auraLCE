-- ════════════════════════════════════════════════════════════════════════════
-- Version history — 01_versions_table.sql   (run once; safe to re-run)
-- New table Aura_Versions: before every save the app stores the row's previous values here,
-- so Undo / History work across reloads, devices and team members.
--   • scope      — one history list, e.g. 'outline:<source id>', 'Lesson:<chapter id>'
--   • batch_id   — rows written by one save (one Undo step restores the whole batch)
--   • entity_*   — which row was changed (table + id); snapshot = its column values before the save
--   • undone_at  — set when that step is undone (so the next Undo goes one further back)
-- Per Outline / chapter: newest 100 steps, at most 7 days old (pruned on insert). Nothing existing is changed.
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_Versions" (
  id            uuid primary key default gen_random_uuid(),
  scope         text not null,
  batch_id      uuid not null,
  subject_id    uuid not null,
  entity_table  text not null check (entity_table in
                  ('Aura_Source','Aura_Lessons','Aura_Resources','Aura_Practice','Aura_QuizBank','Aura_Segments')),
  entity_id     text not null,   -- text so any id type fits
  snapshot      jsonb not null,
  label         text not null default '',
  created_by    uuid default auth.uid(),
  created_by_email text default (auth.jwt() ->> 'email'),
  created_at    timestamptz not null default now(),
  undone_at     timestamptz
);
create index if not exists aura_versions_scope_time on public."Aura_Versions" (scope, created_at desc);
create index if not exists aura_versions_batch      on public."Aura_Versions" (batch_id);

-- Retention, per scope (one Outline or one chapter): keep the newest 100 steps, and nothing older
-- than 7 days. Runs once per insert statement (a save inserts its whole batch in one statement).
create or replace function public.aura_versions_prune() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public."Aura_Versions" v
  where v.scope in (select distinct scope from inserted)
    and (v.created_at < now() - interval '7 days'
         or v.batch_id in (
           select b.batch_id from (
             select batch_id, scope, max(created_at) as t,
                    row_number() over (partition by scope order by max(created_at) desc) as rn
             from public."Aura_Versions"
             where scope in (select distinct scope from inserted)
             group by batch_id, scope
           ) b where b.rn > 100));
  return null;
end $$;
drop trigger if exists aura_versions_prune on public."Aura_Versions";
create trigger aura_versions_prune after insert on public."Aura_Versions"
  referencing new table as inserted
  for each statement execute function public.aura_versions_prune();

-- RLS: only the teacher who owns the subject (same helper the other Aura tables use).
alter table public."Aura_Versions" enable row level security;
drop policy if exists "aura_versions_teacher_all" on public."Aura_Versions";
create policy "aura_versions_teacher_all" on public."Aura_Versions"
  for all to authenticated
  using      (teacher_owns_subject(subject_id))
  with check (teacher_owns_subject(subject_id));

commit;

-- Check: select policyname, cmd from pg_policies where tablename = 'Aura_Versions';
