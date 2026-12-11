-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 08_backfill_chapter_metadata.sql
--
-- Step 2 of 3: Backfill existing description, objectives, and prerequisites
-- from Aura_Chapters into Aura_Source.final_structure BEFORE Trigger 2 starts
-- syncing those fields down, ensuring existing chapter metadata is preserved
-- on the Outline and never overwritten by empty Outline nodes.
--
-- Run AFTER reviewing 07_verify_chapter_metadata.sql and BEFORE
-- 09_sync_chapter_metadata_trigger.sql. Re-runnable and idempotent.
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $$
declare
  s        record;
  fs       jsonb;
  u_idx    integer;
  c_idx    integer;
  u        jsonb;
  c        jsonb;
  u_id     uuid;
  c_row    record;
  desc_val text;
  obj_val  jsonb;
  pre_val  jsonb;
  changed  boolean;
begin
  for s in
    select id, subject_id, final_structure
    from public."Aura_Source"
    where final_structure is not null
      and jsonb_typeof(final_structure) = 'array'
      and jsonb_array_length(final_structure) > 0
  loop
    fs := s.final_structure;
    changed := false;

    for u_idx in 0 .. jsonb_array_length(fs) - 1 loop
      u := fs -> u_idx;

      select id into u_id
      from public."Aura_Units"
      where subject_id = s.subject_id
        and (
          (nullif(u ->> 'id', '') is not null and source_key = (u ->> 'id'))
          or (source_key is null and title = (u ->> 'unit'))
        )
      order by archived_at nulls first
      limit 1;

      if jsonb_typeof(u -> 'chapters') = 'array' then
        for c_idx in 0 .. jsonb_array_length(u -> 'chapters') - 1 loop
          c := (u -> 'chapters') -> c_idx;
          c_row := null;

          if u_id is not null then
            select id, description, objectives, prerequisites
            into c_row
            from public."Aura_Chapters"
            where unit_id = u_id
              and (
                (nullif(c ->> 'id', '') is not null and source_key = (c ->> 'id'))
                or (source_key is null and title = (c ->> 'chapter'))
              )
            order by archived_at nulls first
            limit 1;
          end if;

          -- Prefer non-empty Outline value if already present; otherwise backfill from Aura_Chapters; default to '' / [].
          desc_val := coalesce(
            nullif(btrim(coalesce(c ->> 'description', '')), ''),
            nullif(btrim(coalesce(c_row.description, '')), ''),
            ''
          );

          if jsonb_typeof(c -> 'objectives') = 'array' and jsonb_array_length(c -> 'objectives') > 0 then
            obj_val := c -> 'objectives';
          elsif c_row.id is not null and jsonb_typeof(c_row.objectives) = 'array' then
            obj_val := c_row.objectives;
          else
            obj_val := '[]'::jsonb;
          end if;

          if jsonb_typeof(c -> 'prerequisites') = 'array' and jsonb_array_length(c -> 'prerequisites') > 0 then
            pre_val := c -> 'prerequisites';
          elsif c_row.id is not null and jsonb_typeof(c_row.prerequisites) = 'array' then
            pre_val := c_row.prerequisites;
          else
            pre_val := '[]'::jsonb;
          end if;

          if (c ->> 'description') is distinct from desc_val
             or (c -> 'objectives') is distinct from obj_val
             or (c -> 'prerequisites') is distinct from pre_val then
            c := c || jsonb_build_object(
              'description', desc_val,
              'objectives', obj_val,
              'prerequisites', pre_val
            );
            fs := jsonb_set(fs, array[u_idx::text, 'chapters', c_idx::text], c);
            changed := true;
          end if;
        end loop;
      end if;
    end loop;

    if changed then
      update public."Aura_Source"
      set final_structure = fs,
          updated_at = now()
      where id = s.id;
    end if;
  end loop;
end $$;

commit;
