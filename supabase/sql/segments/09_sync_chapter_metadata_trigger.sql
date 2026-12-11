-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 09_sync_chapter_metadata_trigger.sql
--
-- Step 3 of 3: Update Trigger 2 (sync_unit_contents_to_chapters:
-- Aura_Units.contents → Aura_Chapters) to sync description, objectives, and
-- prerequisites alongside title, display_order, and contents.
--
-- Run ONLY AFTER 08_backfill_chapter_metadata.sql has completed (and been
-- verified via 07_verify_chapter_metadata.sql).
-- Re-runnable (CREATE OR REPLACE FUNCTION).
-- ════════════════════════════════════════════════════════════════════════════
begin;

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

commit;
