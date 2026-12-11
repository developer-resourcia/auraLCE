-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 01_keys.sql
-- Adds stable keys + archiving columns. Safe to run while the OLD triggers are
-- live: nothing reads these columns until 03_triggers.sql, and the title-unique
-- constraints are left alone here (03 swaps them).
-- Re-runnable (IF NOT EXISTS everywhere).
-- ════════════════════════════════════════════════════════════════════════════
begin;

alter table public."Aura_Units"    add column if not exists source_key  text;
alter table public."Aura_Units"    add column if not exists archived_at timestamptz;
alter table public."Aura_Chapters" add column if not exists source_key  text;
alter table public."Aura_Chapters" add column if not exists archived_at timestamptz;
alter table public."Aura_Lessons"  add column if not exists source_key  text;
alter table public."Aura_Lessons"  add column if not exists archived_at timestamptz;

-- One key per parent. Partial, so rows without a key yet (before 04) don't clash.
create unique index if not exists aura_units_subject_source_key
  on public."Aura_Units"    (subject_id, source_key) where source_key is not null;
create unique index if not exists aura_chapters_unit_source_key
  on public."Aura_Chapters" (unit_id,    source_key) where source_key is not null;
create unique index if not exists aura_lessons_chapter_source_key
  on public."Aura_Lessons"  (chapter_id, source_key) where source_key is not null;

commit;

-- Check (should list 6 rows):
-- select table_name, column_name, data_type from information_schema.columns
-- where table_schema='public' and column_name in ('source_key','archived_at')
--   and table_name in ('Aura_Units','Aura_Chapters','Aura_Lessons') order by 1,2;
