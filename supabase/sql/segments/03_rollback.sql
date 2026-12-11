-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 03_rollback.sql   (ONLY if 03 must be undone)
-- Restores the original three functions (verbatim from P6) and the original
-- title-unique constraints. Leaves the new columns and Aura_Segments in place
-- (harmless; drop them by hand if wanted).
--
-- WARNING: the old functions DELETE rows that aren't in the outline, so on the
-- next sync any ARCHIVED unit/chapter/part is deleted for real (with cascades).
-- If archived rows exist, review them first:
--   select 'unit', id, title from "Aura_Units" where archived_at is not null union all
--   select 'chapter', id, title from "Aura_Chapters" where archived_at is not null union all
--   select 'part', id, part_title from "Aura_Lessons" where archived_at is not null;
-- Re-runnable (safe even if 03 never ran). Adding the constraints back fails if a live and an archived row share a title.
-- ════════════════════════════════════════════════════════════════════════════
begin;

drop index if exists public.aura_units_subject_title_live;
drop index if exists public.aura_chapters_unit_title_live;
drop index if exists public.aura_lessons_chapter_title_live;
alter table public."Aura_Units"    drop constraint if exists "Aura_Units_subject_id_title_key";
alter table public."Aura_Chapters" drop constraint if exists "Aura_Chapters_unit_id_title_key";
alter table public."Aura_Lessons"  drop constraint if exists "Aura_Lessons_chapter_id_part_title_key";
alter table public."Aura_Units"    add constraint "Aura_Units_subject_id_title_key"        unique (subject_id, title);
alter table public."Aura_Chapters" add constraint "Aura_Chapters_unit_id_title_key"        unique (unit_id, title);
alter table public."Aura_Lessons"  add constraint "Aura_Lessons_chapter_id_part_title_key" unique (chapter_id, part_title);

CREATE OR REPLACE FUNCTION public.sync_final_structure_to_units()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  unit_rec    jsonb;
  unit_idx    integer := 0;
  unit_titles text[];
BEGIN
  IF NEW.final_structure IS NULL
     OR NEW.final_structure = OLD.final_structure THEN
    RETURN NEW;
  END IF;

  -- Only sync when at least one heading has extracted content.
  IF NOT EXISTS (
    SELECT 1
    FROM   jsonb_path_query(
             NEW.final_structure,
             '$[*].chapters[*].topics[*].data[*].content'
           ) AS content_val
    WHERE  content_val::text NOT IN ('""', 'null', '')
  ) THEN
    RETURN NEW;
  END IF;

  -- Collect all unit titles from the new structure
  SELECT array_agg(value ->> 'unit')
  INTO   unit_titles
  FROM   jsonb_array_elements(NEW.final_structure);

  -- Remove units that no longer exist (cascade deletes their chapters too)
  DELETE FROM "Aura_Units"
  WHERE  subject_id = NEW.subject_id
    AND  (unit_titles IS NULL OR title != ALL(unit_titles));

  -- Upsert each unit — preserves existing ID if title matches
  FOR unit_rec IN
    SELECT value FROM jsonb_array_elements(NEW.final_structure)
  LOOP
    INSERT INTO "Aura_Units" (
      subject_id, title, display_order, contents
    ) VALUES (
      NEW.subject_id,
      unit_rec ->> 'unit',
      unit_idx,
      jsonb_build_object(
        'source_id', NEW.id::text,
        'chapters',  COALESCE(unit_rec -> 'chapters', '[]'::jsonb)
      )
    )
    ON CONFLICT (subject_id, title) DO UPDATE SET
      display_order = EXCLUDED.display_order,
      contents      = EXCLUDED.contents,
      updated_at    = now();
      -- title preserved on conflict; unit ID stays the same
      -- this means chapters (linked by unit_id) are never cascade-deleted

    unit_idx := unit_idx + 1;
  END LOOP;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_unit_contents_to_chapters()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  chapter_rec    jsonb;
  chapter_idx    integer := 0;
  chapter_titles text[];
BEGIN
  IF NEW.contents IS NULL
     OR NEW.contents -> 'chapters' IS NULL
     OR jsonb_array_length(COALESCE(NEW.contents -> 'chapters', '[]'::jsonb)) = 0 THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.contents IS NOT NULL
     AND OLD.contents = NEW.contents THEN
    RETURN NEW;
  END IF;

  -- Collect all chapter titles from the new structure
  SELECT array_agg(value ->> 'chapter')
  INTO   chapter_titles
  FROM   jsonb_array_elements(COALESCE(NEW.contents -> 'chapters', '[]'::jsonb));

  -- Remove chapters that no longer exist in the new structure
  DELETE FROM "Aura_Chapters"
  WHERE  unit_id = NEW.id
    AND  (chapter_titles IS NULL OR title != ALL(chapter_titles));

  FOR chapter_rec IN
    SELECT value
    FROM   jsonb_array_elements(COALESCE(NEW.contents -> 'chapters', '[]'::jsonb))
  LOOP
    INSERT INTO "Aura_Chapters" (
      unit_id, title, display_order, contents, contents_hash
    ) VALUES (
      NEW.id,
      chapter_rec ->> 'chapter',
      chapter_idx,
      jsonb_build_object('topics', COALESCE(chapter_rec -> 'topics', '[]'::jsonb)),
      md5(jsonb_build_object('topics', COALESCE(chapter_rec -> 'topics', '[]'::jsonb))::text)
    )
    ON CONFLICT (unit_id, title) DO UPDATE SET
      display_order = EXCLUDED.display_order,
      contents      = EXCLUDED.contents,
      contents_hash = EXCLUDED.contents_hash,
      updated_at    = now();

    chapter_idx := chapter_idx + 1;
  END LOOP;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_lessons_from_chapter_contents()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  topic    jsonb;
  idx      integer := 0;
BEGIN
  IF NEW.contents IS NULL OR jsonb_typeof(NEW.contents -> 'topics') IS DISTINCT FROM 'array' THEN
    RETURN NULL;
  END IF;

  IF jsonb_array_length(NEW.contents -> 'topics') = 0 THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (OLD.contents -> 'topics') IS NOT DISTINCT FROM (NEW.contents -> 'topics') THEN
      RETURN NULL;
    END IF;
  END IF;

  FOR topic IN
    SELECT value FROM jsonb_array_elements(NEW.contents -> 'topics')
  LOOP
    CONTINUE WHEN (topic ->> 'title') IS NULL OR trim(topic ->> 'title') = '';

    INSERT INTO "Aura_Lessons" (chapter_id, part_title, source, order_index, updated_at)
    VALUES (NEW.id, trim(topic ->> 'title'), topic -> 'data', idx, now())
    ON CONFLICT (chapter_id, part_title)
    DO UPDATE SET
      source      = EXCLUDED.source,
      order_index = EXCLUDED.order_index,
      updated_at  = now();

    idx := idx + 1;
  END LOOP;

  DELETE FROM "Aura_Lessons"
  WHERE chapter_id = NEW.id
    AND part_title NOT IN (
      SELECT trim(t ->> 'title')
      FROM   jsonb_array_elements(NEW.contents -> 'topics') AS t
      WHERE  (t ->> 'title') IS NOT NULL AND trim(t ->> 'title') <> ''
    );

  RETURN NULL;
END;
$function$;

commit;
