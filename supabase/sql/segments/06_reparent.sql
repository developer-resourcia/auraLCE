-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 06_reparent.sql      (run AFTER 03_triggers.sql)
--
-- Fix: a topic moved to another chapter (or a chapter to another unit) used to be
-- archived under the old parent and re-created EMPTY under the new one, leaving
-- contents / script / audio / segments (+ presentation) / resources behind.
--
-- Change (T2 + T3 only; T1 unchanged — units are per subject): in step 1
-- (Resolve), when a node's key is not found under the current parent, look for a
-- row with the same source_key anywhere in the SAME subject (live first, then most
-- recently archived) and re-parent it immediately, parked on the temp title
-- '~'||id. The rest of the function then treats it as a matched row: pass 2 sets
-- title / order / contents / source, archived_at = null, exactly as before.
-- Everything else is byte-for-byte the 03_triggers.sql definition (marked [06]).
--
-- Ordering vs. the old parent's archive pass:
--   • old parent synced BEFORE the new one: it archives the row (it left that
--     outline); the new parent then finds it (archived) and moves + revives it.
--   • old parent synced AFTER: the row's parent id is already the new one, so the
--     old parent's archive (filters on its own unit_id/chapter_id) never sees it.
--
-- Re-runnable (CREATE OR REPLACE only).
-- Rollback: re-run the T2/T3 sections of 03_triggers.sql (restores the previous
-- function bodies; rows already moved stay where they are, which is correct).
-- ════════════════════════════════════════════════════════════════════════════
begin;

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
    -- [06] REPARENT: key not under this unit → look for it elsewhere in the SAME
    -- subject (prefer live, then most recently archived) and move it here, parked
    -- on a temp title (live-title index safe; pass 2 sets the real title/revives).
    -- (unit_id, source_key) is safe: we just checked no row here has key k.
    if rid is null and k is not null then
      select c.id into rid
      from   "Aura_Chapters" c join "Aura_Units" u on u.id = c.unit_id
      where  u.subject_id = NEW.subject_id and c.unit_id <> NEW.id and c.source_key = k
      order  by c.archived_at is not null, c.archived_at desc limit 1;
      if rid is not null then
        update "Aura_Chapters" set unit_id = NEW.id, title = '~' || id::text, updated_at = now()
        where  id = rid;
      end if;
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
    -- [06] REPARENT: key not under this chapter → look for it elsewhere in the SAME
    -- subject (prefer live, then most recently archived) and move it here, parked
    -- on a temp title (live-title index safe; pass 2 sets the real title/revives).
    -- Segments follow automatically (FK is part_id). (chapter_id, source_key) is
    -- safe: we just checked no row here has key k.
    if rid is null and k is not null then
      select l.id into rid
      from   "Aura_Lessons" l
      join   "Aura_Chapters" c on c.id = l.chapter_id
      join   "Aura_Units"    u on u.id = c.unit_id
      where  u.subject_id = (select subject_id from "Aura_Units" where id = NEW.unit_id)
        and  l.chapter_id <> NEW.id and l.source_key = k
      order  by l.archived_at is not null, l.archived_at desc limit 1;
      if rid is not null then
        update "Aura_Lessons" set chapter_id = NEW.id, part_title = '~' || id::text, updated_at = now()
        where  id = rid;
      end if;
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
