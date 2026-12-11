-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 03_triggers.sql      (run AFTER 01 and 02)
--
-- Rewrites the three sync functions (the triggers themselves are unchanged — same
-- names, events, timing; CREATE OR REPLACE FUNCTION keeps them attached).
--
-- What changes vs. today (P5/P6):
--   • Matching: by stable key (node "id" in final_structure ↔ source_key), falling
--     back to the old title match for rows that have no key yet (so this is safe to
--     run before 04_backfill_keys.sql — behaviour is then the same as today).
--   • Removed items are ARCHIVED (archived_at = now()), never deleted — so Resources,
--     Practice, QuizBank, script, audio … survive a rename or an accidental removal.
--     Putting the item back (same key) un-archives it.
--   • Renames/swaps: two passes (park renamed rows on a temp title, then set real
--     titles), so swapping two titles can't hit the title-unique index mid-loop.
--   • Title uniqueness now applies to live rows only (archived rows may share a title).
--   • Trigger 3 also syncs each topic's "segments" into Aura_Segments, matched on
--     (part_id, segment_key), writing ONLY title / source / order_index (+ archive).
--     presentation is never touched.
--
-- Kept exactly as today:
--   • T1/T2 SECURITY DEFINER + search_path=public; T3 runs as the caller (RLS: the
--     owning teacher may write Aura_Segments via aura_segments_teacher_all).
--   • T1 content guard; early-return guards; part titles trimmed, blank titles skipped.
--   • Columns written: units (title, display_order, contents); chapters (title,
--     display_order, description, objectives, prerequisites, contents, contents_hash);
--     parts (part_title, source = topic.data, order_index — contents,
--     script, audio, description, max_duration_minutes, objective columns untouched).
--
-- Undo: 03_rollback.sql.
-- ════════════════════════════════════════════════════════════════════════════
begin;

-- ── Title uniqueness: live rows only ─────────────────────────────────────────
alter table public."Aura_Units"    drop constraint if exists "Aura_Units_subject_id_title_key";
alter table public."Aura_Chapters" drop constraint if exists "Aura_Chapters_unit_id_title_key";
alter table public."Aura_Lessons"  drop constraint if exists "Aura_Lessons_chapter_id_part_title_key";
create unique index if not exists aura_units_subject_title_live
  on public."Aura_Units"    (subject_id, title)      where archived_at is null;
create unique index if not exists aura_chapters_unit_title_live
  on public."Aura_Chapters" (unit_id, title)         where archived_at is null;
create unique index if not exists aura_lessons_chapter_title_live
  on public."Aura_Lessons"  (chapter_id, part_title) where archived_at is null;


-- ── T1: Aura_Source.final_structure → Aura_Units ─────────────────────────────
create or replace function public.sync_final_structure_to_units()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  n     integer;
  i     integer;
  rec   jsonb;
  k     text;
  rid   uuid;
  ids   uuid[] := '{}';   -- ids[i+1]  = matched row for node i (null → new row)
  keys  text[] := '{}';   -- keys[i+1] = key to store for node i
begin
  if NEW.final_structure is null
     or NEW.final_structure = OLD.final_structure
     or jsonb_typeof(NEW.final_structure) <> 'array' then
    return NEW;
  end if;

  -- Only sync when at least one heading has extracted content (unchanged guard).
  if not exists (
    select 1
    from   jsonb_path_query(NEW.final_structure, '$[*].chapters[*].topics[*].data[*].content') as content_val
    where  content_val::text not in ('""', 'null', '')
  ) then
    return NEW;
  end if;

  n := jsonb_array_length(NEW.final_structure);

  -- 1. Resolve: by key, else (legacy) by title on a row that has no key yet.
  for i in 0 .. n - 1 loop
    rec := NEW.final_structure -> i;
    k   := nullif(rec ->> 'id', '');
    rid := null;
    if k is not null then
      select id into rid from "Aura_Units" where subject_id = NEW.subject_id and source_key = k;
    end if;
    if rid is null then
      select id into rid from "Aura_Units"
      where  subject_id = NEW.subject_id and source_key is null and title = rec ->> 'unit'
        and  not (id = any (array_remove(ids, null)))
      order  by archived_at nulls first limit 1;
    end if;
    -- The same key twice in the outline: the second copy becomes a new row without a key.
    if rid = any (array_remove(ids, null)) then rid := null; k := null; end if;
    if rid is null and k is not null
       and exists (select 1 from "Aura_Units" where subject_id = NEW.subject_id and source_key = k) then
      k := null;
    end if;
    ids  := array_append(ids, rid);
    keys := array_append(keys, k);
  end loop;

  -- 2. Archive live rows that left the outline (never delete).
  update "Aura_Units" set archived_at = now(), updated_at = now()
  where  subject_id = NEW.subject_id and archived_at is null
    and  not (id = any (array_remove(ids, null)));

  -- 3. Pass 1: park renamed rows on a unique temp title.
  for i in 0 .. n - 1 loop
    if ids[i + 1] is not null then
      update "Aura_Units" set title = '~' || id::text
      where  id = ids[i + 1] and title is distinct from (NEW.final_structure -> i ->> 'unit');
    end if;
  end loop;

  -- 4. Pass 2: real titles, order, contents; insert new ones.
  for i in 0 .. n - 1 loop
    rec := NEW.final_structure -> i;
    if ids[i + 1] is null then
      insert into "Aura_Units" (subject_id, title, display_order, contents, source_key)
      values (NEW.subject_id, rec ->> 'unit', i,
              jsonb_build_object('source_id', NEW.id::text, 'chapters', coalesce(rec -> 'chapters', '[]'::jsonb)),
              keys[i + 1]);
    else
      update "Aura_Units" set
        title         = rec ->> 'unit',
        display_order = i,
        contents      = jsonb_build_object('source_id', NEW.id::text, 'chapters', coalesce(rec -> 'chapters', '[]'::jsonb)),
        source_key    = coalesce(keys[i + 1], source_key),
        archived_at   = null,
        updated_at    = now()
      where id = ids[i + 1];
    end if;
  end loop;

  return NEW;
end;
$function$;


-- ── T2: Aura_Units.contents → Aura_Chapters ──────────────────────────────────
create or replace function public.sync_unit_contents_to_chapters()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  chs   jsonb;
  n     integer;
  i     integer;
  rec   jsonb;
  k     text;
  rid   uuid;
  ids   uuid[] := '{}';
  keys  text[] := '{}';
  body  jsonb;
begin
  if NEW.contents is null
     or NEW.contents -> 'chapters' is null
     or jsonb_typeof(NEW.contents -> 'chapters') <> 'array'
     or jsonb_array_length(NEW.contents -> 'chapters') = 0 then
    return NEW;
  end if;

  if TG_OP = 'UPDATE' and OLD.contents is not null and OLD.contents = NEW.contents then
    return NEW;
  end if;

  chs := NEW.contents -> 'chapters';
  n   := jsonb_array_length(chs);

  -- 1. Resolve
  for i in 0 .. n - 1 loop
    rec := chs -> i;
    k   := nullif(rec ->> 'id', '');
    rid := null;
    if k is not null then
      select id into rid from "Aura_Chapters" where unit_id = NEW.id and source_key = k;
    end if;
    if rid is null then
      select id into rid from "Aura_Chapters"
      where  unit_id = NEW.id and source_key is null and title = rec ->> 'chapter'
        and  not (id = any (array_remove(ids, null)))
      order  by archived_at nulls first limit 1;
    end if;
    if rid = any (array_remove(ids, null)) then rid := null; k := null; end if;
    if rid is null and k is not null
       and exists (select 1 from "Aura_Chapters" where unit_id = NEW.id and source_key = k) then
      k := null;
    end if;
    ids  := array_append(ids, rid);
    keys := array_append(keys, k);
  end loop;

  -- 2. Archive
  update "Aura_Chapters" set archived_at = now(), updated_at = now()
  where  unit_id = NEW.id and archived_at is null
    and  not (id = any (array_remove(ids, null)));

  -- 3. Pass 1
  for i in 0 .. n - 1 loop
    if ids[i + 1] is not null then
      update "Aura_Chapters" set title = '~' || id::text
      where  id = ids[i + 1] and title is distinct from (chs -> i ->> 'chapter');
    end if;
  end loop;

  -- 4. Pass 2 — sync title, display_order, description, objectives, prerequisites, and contents.
  for i in 0 .. n - 1 loop
    rec  := chs -> i;
    body := jsonb_build_object('topics', coalesce(rec -> 'topics', '[]'::jsonb));
    if ids[i + 1] is null then
      insert into "Aura_Chapters" (
        unit_id, title, display_order,
        description, objectives, prerequisites,
        contents, contents_hash, source_key
      )
      values (
        NEW.id,
        rec ->> 'chapter',
        i,
        nullif(btrim(coalesce(rec ->> 'description', '')), ''),
        case when jsonb_typeof(rec -> 'objectives') = 'array' then rec -> 'objectives' else '[]'::jsonb end,
        case when jsonb_typeof(rec -> 'prerequisites') = 'array' then rec -> 'prerequisites' else '[]'::jsonb end,
        body,
        md5(body::text),
        keys[i + 1]
      );
    else
      update "Aura_Chapters" set
        title         = rec ->> 'chapter',
        display_order = i,
        description   = case
                          when rec ? 'description' then nullif(btrim(coalesce(rec ->> 'description', '')), '')
                          else description
                        end,
        objectives    = case
                          when jsonb_typeof(rec -> 'objectives') = 'array' then rec -> 'objectives'
                          else coalesce(objectives, '[]'::jsonb)
                        end,
        prerequisites = case
                          when jsonb_typeof(rec -> 'prerequisites') = 'array' then rec -> 'prerequisites'
                          else coalesce(prerequisites, '[]'::jsonb)
                        end,
        contents      = body,
        contents_hash = md5(body::text),
        source_key    = coalesce(keys[i + 1], source_key),
        archived_at   = null,
        updated_at    = now()
      where id = ids[i + 1];
    end if;
  end loop;

  return NEW;
end;
$function$;


-- ── T3: Aura_Chapters.contents → Aura_Lessons (+ Aura_Segments) ──────────────
-- Not SECURITY DEFINER (same as today): runs as the editing teacher.
create or replace function public.sync_lessons_from_chapter_contents()
 returns trigger
 language plpgsql
as $function$
declare
  tops  jsonb;
  n     integer;
  i     integer;
  rec   jsonb;
  k     text;
  rid   uuid;
  ids   uuid[] := '{}';
  keys  text[] := '{}';
  segs  jsonb;
begin
  if NEW.contents is null or jsonb_typeof(NEW.contents -> 'topics') is distinct from 'array' then
    return null;
  end if;
  if jsonb_array_length(NEW.contents -> 'topics') = 0 then
    return null;
  end if;
  if TG_OP = 'UPDATE' and (OLD.contents -> 'topics') is not distinct from (NEW.contents -> 'topics') then
    return null;
  end if;

  -- Topics with a non-blank title, in order (blank titles are skipped, as today).
  select coalesce(jsonb_agg(t order by o), '[]'::jsonb) into tops
  from   jsonb_array_elements(NEW.contents -> 'topics') with ordinality as x(t, o)
  where  nullif(trim(t ->> 'title'), '') is not null;
  n := jsonb_array_length(tops);

  -- 1. Resolve (part titles are stored trimmed)
  for i in 0 .. n - 1 loop
    rec := tops -> i;
    k   := nullif(rec ->> 'id', '');
    rid := null;
    if k is not null then
      select id into rid from "Aura_Lessons" where chapter_id = NEW.id and source_key = k;
    end if;
    if rid is null then
      select id into rid from "Aura_Lessons"
      where  chapter_id = NEW.id and source_key is null and part_title = trim(rec ->> 'title')
        and  not (id = any (array_remove(ids, null)))
      order  by archived_at nulls first limit 1;
    end if;
    if rid = any (array_remove(ids, null)) then rid := null; k := null; end if;
    if rid is null and k is not null
       and exists (select 1 from "Aura_Lessons" where chapter_id = NEW.id and source_key = k) then
      k := null;
    end if;
    ids  := array_append(ids, rid);
    keys := array_append(keys, k);
  end loop;

  -- 2. Archive parts that left the chapter (never delete — keeps video, script, audio, segments).
  update "Aura_Lessons" set archived_at = now(), updated_at = now()
  where  chapter_id = NEW.id and archived_at is null
    and  not (id = any (array_remove(ids, null)));

  -- 3. Pass 1
  for i in 0 .. n - 1 loop
    if ids[i + 1] is not null then
      update "Aura_Lessons" set part_title = '~' || id::text
      where  id = ids[i + 1] and part_title is distinct from trim(tops -> i ->> 'title');
    end if;
  end loop;

  -- 4. Pass 2 + segments
  for i in 0 .. n - 1 loop
    rec := tops -> i;
    rid := ids[i + 1];
    if rid is null then
      insert into "Aura_Lessons" (chapter_id, part_title, source, order_index, source_key, updated_at)
      values (NEW.id, trim(rec ->> 'title'), rec -> 'data', i, keys[i + 1], now())
      returning id into rid;
    else
      update "Aura_Lessons" set
        part_title  = trim(rec ->> 'title'),
        source      = rec -> 'data',
        order_index = i,
        source_key  = coalesce(keys[i + 1], source_key),
        archived_at = null,
        updated_at  = now()
      where id = rid;
    end if;

    -- Segments: only title / source / order_index (+ archive); presentation untouched.
    segs := case when jsonb_typeof(rec -> 'segments') = 'array' then rec -> 'segments' else '[]'::jsonb end;

    insert into "Aura_Segments" (part_id, segment_key, order_index, title, source)
    select rid, d.key, d.ord, d.title, d.src
    from (
      select distinct on (s ->> 'id')
             s ->> 'id' as key,
             (o - 1)::int as ord,
             coalesce(s ->> 'title', '') as title,
             jsonb_build_object(
               'content', coalesce(s -> 'content', '""'::jsonb),
               'comment', coalesce(s -> 'comment', '""'::jsonb),
               'images',  coalesce(s -> 'images',  '{"content":[],"question":[]}'::jsonb)
             ) as src
      from   jsonb_array_elements(segs) with ordinality as x(s, o)
      where  nullif(s ->> 'id', '') is not null
      order  by s ->> 'id', o
    ) d
    on conflict (part_id, segment_key) do update set
      order_index = excluded.order_index,
      title       = excluded.title,
      source      = excluded.source,
      archived_at = null,
      updated_at  = now()
    where ("Aura_Segments".order_index, "Aura_Segments".title, "Aura_Segments".source, "Aura_Segments".archived_at)
          is distinct from (excluded.order_index, excluded.title, excluded.source, null::timestamptz);

    update "Aura_Segments" set archived_at = now(), updated_at = now()
    where  part_id = rid and archived_at is null
      and  segment_key not in (
             select s ->> 'id' from jsonb_array_elements(segs) as s
             where nullif(s ->> 'id', '') is not null);
  end loop;

  return null; -- AFTER trigger
end;
$function$;

commit;
