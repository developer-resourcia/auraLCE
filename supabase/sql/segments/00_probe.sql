-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 00_probe.sql   (READ-ONLY: every statement is a SELECT)
-- Run each numbered block on its own in the Supabase SQL Editor and paste the
-- result back (CSV/JSON/table is fine). Nothing here changes data or schema.
-- If a block errors (e.g. an extension isn't installed), paste the error too —
-- that is useful information as well.
-- ════════════════════════════════════════════════════════════════════════════


-- ── P1. Columns of the tables we will touch ─────────────────────────────────
-- Why: exact column names / types / nullability / defaults (e.g. is id uuid?
-- is Objectives_SourceData jsonb or text?) so the SQL I write matches reality.
select table_name, ordinal_position, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('Aura_Source','Aura_Units','Aura_Chapters','Aura_Lessons')
order by table_name, ordinal_position;


-- ── P2. Constraints: primary keys, unique keys, foreign keys + delete rules ─
-- Why: the triggers use ON CONFLICT (subject_id,title) etc. — I need the exact
-- unique constraints, and whether deletes CASCADE (that decides how harsh a
-- rename is today and how Aura_Segments.part_id should behave).
select c.conrelid::regclass as table_name,
       c.conname,
       case c.contype when 'p' then 'PRIMARY KEY' when 'u' then 'UNIQUE'
                      when 'f' then 'FOREIGN KEY' when 'c' then 'CHECK' else c.contype::text end as kind,
       pg_get_constraintdef(c.oid) as definition,
       case c.confdeltype when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'r' then 'RESTRICT'
                          when 'a' then 'NO ACTION' when 'd' then 'SET DEFAULT' end as on_delete
from pg_constraint c
where c.conrelid in ('public."Aura_Source"'::regclass, 'public."Aura_Units"'::regclass,
                     'public."Aura_Chapters"'::regclass, 'public."Aura_Lessons"'::regclass)
order by 1, 3, 2;


-- ── P3. Foreign keys from OTHER tables pointing at units / chapters / lessons ─
-- Why: shows everything that would be orphaned or cascade-deleted if a unit,
-- chapter or part row is deleted (Resources, Practice, QuizBank, …).
select c.conrelid::regclass as child_table,
       c.confrelid::regclass as parent_table,
       c.conname,
       pg_get_constraintdef(c.oid) as definition,
       case c.confdeltype when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'r' then 'RESTRICT'
                          when 'a' then 'NO ACTION' when 'd' then 'SET DEFAULT' end as on_delete
from pg_constraint c
where c.contype = 'f'
  and c.confrelid in ('public."Aura_Units"'::regclass, 'public."Aura_Chapters"'::regclass,
                      'public."Aura_Lessons"'::regclass)
order by 2, 1;


-- ── P4. Indexes ─────────────────────────────────────────────────────────────
-- Why: unique indexes can back ON CONFLICT too (not only constraints).
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('Aura_Source','Aura_Units','Aura_Chapters','Aura_Lessons')
order by tablename, indexname;


-- ── P5. ALL triggers on these tables, with full definitions ─────────────────
-- Why: the earlier probe returned function bodies only. This also gives the
-- trigger timing (BEFORE/AFTER), events, WHEN clauses, and catches any trigger
-- I haven't seen yet (e.g. updated_at, AI kick-off, webhooks).
select t.tgrelid::regclass as table_name,
       t.tgname,
       t.tgenabled,
       pg_get_triggerdef(t.oid) as trigger_definition,
       p.proname as function_name
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where not t.tgisinternal
  and t.tgrelid in ('public."Aura_Source"'::regclass, 'public."Aura_Units"'::regclass,
                    'public."Aura_Chapters"'::regclass, 'public."Aura_Lessons"'::regclass)
order by 1, 2;


-- ── P6. Full source of every trigger function above ─────────────────────────
-- Why: exact CREATE FUNCTION text (security definer? search_path? language?)
-- so the rewrites keep the same settings.
select p.proname, pg_get_functiondef(p.oid) as function_definition
from pg_proc p
where p.oid in (
  select t.tgfoid from pg_trigger t
  where not t.tgisinternal
    and t.tgrelid in ('public."Aura_Source"'::regclass, 'public."Aura_Units"'::regclass,
                      'public."Aura_Chapters"'::regclass, 'public."Aura_Lessons"'::regclass)
);


-- ── P7. Any OTHER database function that mentions these tables / columns ────
-- Why: RPCs, AI jobs or hash watchers that read contents_hash, lessons_hash,
-- Objectives_SourceData or Objective_Contents would be affected by our changes.
select n.nspname as schema, p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname not in ('pg_catalog','information_schema')
  and (p.prosrc ilike '%Aura_Units%' or p.prosrc ilike '%Aura_Chapters%' or p.prosrc ilike '%Aura_Lessons%'
       or p.prosrc ilike '%contents_hash%' or p.prosrc ilike '%lessons_hash%'
       or p.prosrc ilike '%Objectives_SourceData%' or p.prosrc ilike '%Objective_Contents%'
       or p.prosrc ilike '%final_structure%')
order by 1, 2;


-- ── P8. Row-level security: is it on, and what are the policies? ────────────
-- Why: Aura_Segments must copy Aura_Lessons' access rules exactly.
select relname as table_name, relrowsecurity as rls_enabled, relforcerowsecurity as rls_forced
from pg_class
where oid in ('public."Aura_Units"'::regclass, 'public."Aura_Chapters"'::regclass,
              'public."Aura_Lessons"'::regclass);

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename in ('Aura_Units','Aura_Chapters','Aura_Lessons')
order by tablename, policyname;


-- ── P9. Cron jobs (pg_cron) ─────────────────────────────────────────────────
-- Why: rules out a scheduled job that re-runs AI when contents_hash changes.
-- If this errors with "relation cron.job does not exist", pg_cron isn't
-- installed — just tell me that.
select jobid, jobname, schedule, command, active
from cron.job
order by jobid;


-- ── P10. Database webhooks (pg_net / supabase_functions) ────────────────────
-- Why: Supabase "Database Webhooks" are triggers calling http_request; they
-- would fire edge functions on row changes. Lists any trigger in the DB that
-- calls out over HTTP.
select t.tgrelid::regclass as table_name, t.tgname, pg_get_triggerdef(t.oid) as definition
from pg_trigger t
where not t.tgisinternal
  and pg_get_triggerdef(t.oid) ilike any (array['%http_request%', '%net.http%', '%supabase_functions%'])
order by 1, 2;


-- ── P11. final_structure shape (one subject) ────────────────────────────────
-- Why: confirm the exact keys on unit / chapter / topic / header nodes, and
-- whether topics really carry an "id" (and units / chapters don't).
-- Replace the subject id, or leave as-is to take the first source row.
with src as (
  select final_structure from "Aura_Source"
  where final_structure is not null
  -- and subject_id = 'PUT-SUBJECT-ID-HERE'
  order by created_at limit 1
)
select 'unit' as level, jsonb_object_keys(u) as key from src, jsonb_array_elements(final_structure) u
union
select 'chapter', jsonb_object_keys(c) from src, jsonb_array_elements(final_structure) u, jsonb_array_elements(u->'chapters') c
union
select 'topic', jsonb_object_keys(t) from src, jsonb_array_elements(final_structure) u, jsonb_array_elements(u->'chapters') c, jsonb_array_elements(c->'topics') t
union
select 'topic.data[]', jsonb_object_keys(h) from src, jsonb_array_elements(final_structure) u, jsonb_array_elements(u->'chapters') c, jsonb_array_elements(c->'topics') t, jsonb_array_elements(case when jsonb_typeof(t->'data') = 'array' then t->'data' else '[]'::jsonb end) h
order by 1, 2;


-- ── P12. One topic node in full (trimmed) ───────────────────────────────────
-- Why: see real values (id format, data/headers naming) — not just key names.
select jsonb_pretty(final_structure -> 0 -> 'chapters' -> 0 -> 'topics' -> 0) as first_topic
from "Aura_Source"
where final_structure is not null
order by created_at limit 1;


-- ── P13. Topics ↔ parts: is it one-to-one? ──────────────────────────────────
-- Why: the key backfill pairs topics with Aura_Lessons rows. Shows, per
-- chapter, how many topics the chapter JSON has vs. how many part rows exist,
-- and lists any mismatch.
select ch.id as chapter_id, ch.title as chapter,
       jsonb_array_length(coalesce(ch.contents->'topics','[]'::jsonb)) as topics_in_json,
       (select count(*) from "Aura_Lessons" l where l.chapter_id = ch.id) as part_rows
from "Aura_Chapters" ch
where jsonb_array_length(coalesce(ch.contents->'topics','[]'::jsonb))
      <> (select count(*) from "Aura_Lessons" l where l.chapter_id = ch.id)
order by ch.title;


-- ── P14. Duplicate titles (would break title-based pairing) ─────────────────
-- Why: the one-time backfill matches by title; duplicates need hand-fixing.
select 'unit' as level, subject_id::text as parent, title, count(*) from "Aura_Units" group by 2, 3 having count(*) > 1
union all
select 'chapter', unit_id::text, title, count(*) from "Aura_Chapters" group by 2, 3 having count(*) > 1
union all
select 'part', chapter_id::text, part_title, count(*) from "Aura_Lessons" group by 2, 3 having count(*) > 1;


-- ── P15. How objectives are stored today (sizes + types) ────────────────────
-- Why: confirms the JSON type of both columns and how much data the migration
-- will move.
select count(*) as parts,
       count(*) filter (where "Objectives_SourceData" is not null) as with_source,
       count(*) filter (where "Objective_Contents" is not null) as with_contents,
       pg_typeof(max("Objectives_SourceData"::text))::text as note_cast_ok
from "Aura_Lessons";

select jsonb_typeof("Objectives_SourceData"::jsonb) as source_type,
       jsonb_typeof("Objective_Contents"::jsonb)    as contents_type,
       count(*)
from "Aura_Lessons"
group by 1, 2;


-- ── P16. Does Aura_Segments (or a similar name) already exist? ──────────────
select table_schema, table_name
from information_schema.tables
where table_name ilike '%segment%' or table_name ilike '%presentation%';
