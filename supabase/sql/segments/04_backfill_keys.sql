-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 04_backfill_keys.sql     (run AFTER 03; one time)
--
-- For every Aura_Source.final_structure:
--   1. gives every unit / chapter / topic node a permanent "id" if it has none
--      (topics already have one — P11/P12);
--   2. pairs existing rows with those nodes BY TITLE (safe: P13 = topics↔parts 1:1,
--      P14 = no duplicate titles) and stores the id in source_key
--      (units/chapters: exact title; parts: trimmed title, as trigger 3 stores them);
--   3. writes the outline back. The new triggers then match on keys → no rows are
--      created, renamed, archived or deleted; only contents gain the ids.
-- Re-runnable: nodes/rows that already have keys are left alone.
--
-- Before running, check this returns no rows (two outlines for one subject would
-- fight over the same units — tell the agent if it returns anything):
--   select subject_id, count(*) from "Aura_Source" group by 1 having count(*) > 1;
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $$
declare
  src  record;
  fs   jsonb;
  ui   integer;
  ci   integer;
  ti   integer;
  k    text;
  u_id uuid;
  c_id uuid;
begin
  for src in
    select id, subject_id, final_structure from "Aura_Source"
    where  jsonb_typeof(final_structure) = 'array'
  loop
    fs := src.final_structure;

    for ui in 0 .. jsonb_array_length(fs) - 1 loop
      if nullif(fs -> ui ->> 'id', '') is null then
        fs := jsonb_set(fs, array[ui::text, 'id'], to_jsonb(substr(md5(random()::text || clock_timestamp()::text), 1, 7)));
      end if;
      k := fs -> ui ->> 'id';

      select id into u_id from "Aura_Units"
      where  subject_id = src.subject_id and title = fs -> ui ->> 'unit'
      order  by archived_at nulls first limit 1;
      if u_id is not null then
        update "Aura_Units" set source_key = k
        where  id = u_id and source_key is null
          and  not exists (select 1 from "Aura_Units" o where o.subject_id = src.subject_id and o.source_key = k);
      end if;

      if jsonb_typeof(fs -> ui -> 'chapters') <> 'array' then continue; end if;
      for ci in 0 .. jsonb_array_length(fs -> ui -> 'chapters') - 1 loop
        if nullif(fs -> ui -> 'chapters' -> ci ->> 'id', '') is null then
          fs := jsonb_set(fs, array[ui::text, 'chapters', ci::text, 'id'], to_jsonb(substr(md5(random()::text || clock_timestamp()::text), 1, 7)));
        end if;
        k := fs -> ui -> 'chapters' -> ci ->> 'id';

        c_id := null;
        if u_id is not null then
          select id into c_id from "Aura_Chapters"
          where  unit_id = u_id and title = fs -> ui -> 'chapters' -> ci ->> 'chapter'
          order  by archived_at nulls first limit 1;
        end if;
        if c_id is not null then
          update "Aura_Chapters" set source_key = k
          where  id = c_id and source_key is null
            and  not exists (select 1 from "Aura_Chapters" o where o.unit_id = u_id and o.source_key = k);
        end if;

        if jsonb_typeof(fs -> ui -> 'chapters' -> ci -> 'topics') <> 'array' then continue; end if;
        for ti in 0 .. jsonb_array_length(fs -> ui -> 'chapters' -> ci -> 'topics') - 1 loop
          if nullif(fs -> ui -> 'chapters' -> ci -> 'topics' -> ti ->> 'id', '') is null then
            fs := jsonb_set(fs, array[ui::text, 'chapters', ci::text, 'topics', ti::text, 'id'], to_jsonb(substr(md5(random()::text || clock_timestamp()::text), 1, 7)));
          end if;
          k := fs -> ui -> 'chapters' -> ci -> 'topics' -> ti ->> 'id';

          if c_id is not null then
            update "Aura_Lessons" set source_key = k
            where  id = (select id from "Aura_Lessons"
                         where  chapter_id = c_id
                           and  part_title = trim(fs -> ui -> 'chapters' -> ci -> 'topics' -> ti ->> 'title')
                         order  by archived_at nulls first limit 1)
              and  source_key is null
              and  not exists (select 1 from "Aura_Lessons" o where o.chapter_id = c_id and o.source_key = k);
          end if;
        end loop;
      end loop;
    end loop;

    if fs is distinct from src.final_structure then
      update "Aura_Source" set final_structure = fs, updated_at = now() where id = src.id;
    end if;
  end loop;
end $$;

commit;

-- Then run 99_verify.sql.
