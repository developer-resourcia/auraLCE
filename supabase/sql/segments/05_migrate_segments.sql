-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 05_migrate_segments.sql   (run once; safe to re-run)
-- Moves the old per-part objective data into the new model:
--   1. Aura_Lessons."Objectives_SourceData" → segments in the Outline (Aura_Source.final_structure),
--      on the topic whose id = the part's source_key. Matched by position. Only EMPTY fields of an
--      existing outline segment are filled (titles/edits you made are kept); extra old ones are
--      appended with a new id. The triggers then copy them into Aura_Segments.
--   2. Aura_Lessons."Objective_Contents".objectives[n].contents → Aura_Segments.presentation of the
--      segment at the same position — only where that presentation is still empty.
-- The old columns are NOT changed or dropped.
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $$
declare
  l        record;
  loc      record;
  existing jsonb;
  osd      jsonb;
  newsegs  jsonb;
  e        jsonb;
  o        jsonb;
  n        int;
  i        int;
  empty_imgs constant jsonb := '{"content": [], "question": []}';
begin
  for l in
    select id, source_key, "Objectives_SourceData" as osd
    from "Aura_Lessons"
    where archived_at is null and source_key is not null
      and jsonb_typeof("Objectives_SourceData") = 'array' and jsonb_array_length("Objectives_SourceData") > 0
  loop
    osd := l.osd;
    -- Topic node for this part (topic id = part source_key).
    for loc in
      select s.id as source_id, (u.n - 1) as ui, (c.n - 1) as ci, (t.n - 1) as ti, t.v as topic
      from "Aura_Source" s,
           jsonb_array_elements(s.final_structure) with ordinality u(v, n),
           jsonb_array_elements(u.v->'chapters')   with ordinality c(v, n),
           jsonb_array_elements(c.v->'topics')     with ordinality t(v, n)
      where t.v->>'id' = l.source_key
    loop
      existing := case when jsonb_typeof(loc.topic->'segments') = 'array' then loc.topic->'segments' else '[]'::jsonb end;
      n := greatest(jsonb_array_length(existing), jsonb_array_length(osd));
      newsegs := '[]'::jsonb;
      for i in 0 .. n - 1 loop
        e := existing->i;
        o := osd->i;
        if e is null then
          e := jsonb_build_object('id', substr(md5(random()::text || clock_timestamp()::text), 1, 7),
                                  'title', '', 'content', '', 'comment', '', 'images', empty_imgs);
        end if;
        if o is not null then
          if coalesce(trim(e->>'title'), '')   = '' then e := e || jsonb_build_object('title',   coalesce(o->>'title', '')); end if;
          if coalesce(trim(e->>'content'), '') = '' then e := e || jsonb_build_object('content', coalesce(o->>'content', '')); end if;
          if coalesce(trim(e->>'comment'), '') = '' then e := e || jsonb_build_object('comment', coalesce(o->>'comment', '')); end if;
          if coalesce(jsonb_array_length(e->'images'->'content'), 0) + coalesce(jsonb_array_length(e->'images'->'question'), 0) = 0 then
            e := e || jsonb_build_object('images', case when jsonb_typeof(o->'images') = 'object' then o->'images' else empty_imgs end);
          end if;
        end if;
        newsegs := newsegs || jsonb_build_array(e);
      end loop;

      if newsegs is distinct from existing then
        update "Aura_Source"
        set final_structure = jsonb_set(final_structure,
              array[loc.ui::text, 'chapters', loc.ci::text, 'topics', loc.ti::text, 'segments'], newsegs, true),
            updated_at = now()
        where id = loc.source_id;   -- triggers carry the segments down to Aura_Segments
      end if;
    end loop;
  end loop;
end $$;

-- Step 2: presentation, by position, only into empty presentations.
update "Aura_Segments" seg
set presentation = ob.val->'contents', updated_at = now()
from "Aura_Lessons" l,
     jsonb_array_elements(case when jsonb_typeof(l."Objective_Contents"->'objectives') = 'array'
                               then l."Objective_Contents"->'objectives' else '[]'::jsonb end) with ordinality ob(val, n)
where seg.part_id = l.id
  and seg.archived_at is null
  and seg.order_index = ob.n - 1
  and jsonb_typeof(ob.val->'contents') = 'object'
  and not exists (
    select 1 from jsonb_each(coalesce(seg.presentation, '{}'::jsonb)) p
    where jsonb_typeof(p.value) = 'array' and jsonb_array_length(p.value) > 0);

commit;

-- Check (read-only):
-- select l.part_title, seg.order_index, seg.title,
--        length(seg.source->>'content') as content_len, left(seg.source->>'comment', 50) as comment,
--        jsonb_array_length(coalesce(seg.presentation->'notes', '[]')) as notes
-- from "Aura_Segments" seg join "Aura_Lessons" l on l.id = seg.part_id
-- where seg.archived_at is null order by l.part_title, seg.order_index;
