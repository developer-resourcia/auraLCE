-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 07_verify_chapter_metadata.sql (READ-ONLY; safe anytime)
--
-- Step 1 of 3 for promoting chapter description, objectives, and prerequisites
-- to first-class properties of Aura_Source.final_structure (Outline).
--
-- Run this read-only verification before 08_backfill_chapter_metadata.sql
-- and again after 09_sync_chapter_metadata_trigger.sql to verify pairing and
-- metadata population across Aura_Chapters and Aura_Source.final_structure.
-- ════════════════════════════════════════════════════════════════════════════

-- V1. Summary of Aura_Chapters metadata population
select
  count(*) as total_chapters,
  count(*) filter (where archived_at is null) as live_chapters,
  count(*) filter (where nullif(btrim(coalesce(description, '')), '') is not null) as with_description,
  count(*) filter (where jsonb_typeof(objectives) = 'array' and jsonb_array_length(objectives) > 0) as with_objectives,
  count(*) filter (where jsonb_typeof(prerequisites) = 'array' and jsonb_array_length(prerequisites) > 0) as with_prerequisites
from public."Aura_Chapters";

-- V2. Inspect pairing and metadata comparison between Aura_Source.final_structure and Aura_Chapters
with outline_chapters as (
  select
    s.id as source_id,
    s.subject_id,
    u_ord - 1 as unit_idx,
    u_val ->> 'id' as unit_key,
    u_val ->> 'unit' as unit_title,
    c_ord - 1 as chapter_idx,
    c_val ->> 'id' as chapter_key,
    c_val ->> 'chapter' as chapter_title,
    c_val ->> 'description' as outline_description,
    c_val -> 'objectives' as outline_objectives,
    c_val -> 'prerequisites' as outline_prerequisites
  from public."Aura_Source" s,
       jsonb_array_elements(
         case when jsonb_typeof(s.final_structure) = 'array' then s.final_structure else '[]'::jsonb end
       ) with ordinality as u(u_val, u_ord),
       jsonb_array_elements(
         case when jsonb_typeof(u_val -> 'chapters') = 'array' then u_val -> 'chapters' else '[]'::jsonb end
       ) with ordinality as c(c_val, c_ord)
)
select
  oc.source_id,
  oc.unit_title,
  oc.chapter_title,
  oc.chapter_key,
  ch.id as db_chapter_id,
  nullif(btrim(coalesce(oc.outline_description, '')), '') is not null as outline_has_description,
  case when jsonb_typeof(oc.outline_objectives) = 'array' then jsonb_array_length(oc.outline_objectives) else 0 end as outline_objectives_count,
  case when jsonb_typeof(oc.outline_prerequisites) = 'array' then jsonb_array_length(oc.outline_prerequisites) else 0 end as outline_prerequisites_count,
  nullif(btrim(coalesce(ch.description, '')), '') is not null as db_has_description,
  case when jsonb_typeof(ch.objectives) = 'array' then jsonb_array_length(ch.objectives) else 0 end as db_objectives_count,
  case when jsonb_typeof(ch.prerequisites) = 'array' then jsonb_array_length(ch.prerequisites) else 0 end as db_prerequisites_count
from outline_chapters oc
left join public."Aura_Units" un
  on un.subject_id = oc.subject_id
 and (un.source_key = oc.unit_key or (un.source_key is null and un.title = oc.unit_title))
left join public."Aura_Chapters" ch
  on ch.unit_id = un.id
 and (ch.source_key = oc.chapter_key or (ch.source_key is null and ch.title = oc.chapter_title))
order by oc.source_id, oc.unit_idx, oc.chapter_idx;
