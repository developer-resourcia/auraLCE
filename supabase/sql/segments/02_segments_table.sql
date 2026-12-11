-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 02_segments_table.sql
-- New table Aura_Segments (child of Aura_Lessons = parts) + RLS copied from
-- Aura_Lessons (P8): anon read, enrolled students read, owning teacher all.
-- Nothing writes to it until 03_triggers.sql.
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_Segments" (
  id            uuid primary key default gen_random_uuid(),
  part_id       uuid not null references public."Aura_Lessons"(id) on delete cascade,
  segment_key   text not null,                       -- segment id from final_structure
  order_index   integer not null default 0,
  title         text not null default '',
  source        jsonb not null default '{}'::jsonb,  -- { content, comment, images:{content,question} } (trigger-owned)
  presentation  jsonb not null default '{}'::jsonb,  -- { notes, images, videos, embeds, practiceQuestions } (app-owned, trigger never touches)
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint aura_segments_part_key unique (part_id, segment_key)
);
-- Not unique on purpose: reordering updates rows one at a time.
create index if not exists aura_segments_part_order on public."Aura_Segments" (part_id, order_index);

alter table public."Aura_Segments" enable row level security;

-- Subject of a segment: part → chapter → subject (chapter_subject_id is the existing
-- SECURITY DEFINER helper used by the other policies).
drop policy if exists "aura_segments_anon_select"    on public."Aura_Segments";
drop policy if exists "aura_segments_student_select" on public."Aura_Segments";
drop policy if exists "aura_segments_teacher_all"    on public."Aura_Segments";

create policy "aura_segments_anon_select" on public."Aura_Segments"
  for select to anon using (true);

create policy "aura_segments_student_select" on public."Aura_Segments"
  for select to public
  using (student_enrolled_in_subject(chapter_subject_id(
    (select l.chapter_id from public."Aura_Lessons" l where l.id = "Aura_Segments".part_id))));

create policy "aura_segments_teacher_all" on public."Aura_Segments"
  for all to public
  using      (teacher_owns_subject(chapter_subject_id(
    (select l.chapter_id from public."Aura_Lessons" l where l.id = "Aura_Segments".part_id))))
  with check (teacher_owns_subject(chapter_subject_id(
    (select l.chapter_id from public."Aura_Lessons" l where l.id = "Aura_Segments".part_id))));

grant select on public."Aura_Segments" to anon;
grant select, insert, update, delete on public."Aura_Segments" to authenticated;

commit;

-- Check: select policyname, cmd, roles from pg_policies where tablename = 'Aura_Segments';
