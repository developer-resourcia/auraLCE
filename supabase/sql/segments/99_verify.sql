-- ════════════════════════════════════════════════════════════════════════════
-- Segments project — 99_verify.sql   (READ-ONLY; run each block, paste results)
-- ════════════════════════════════════════════════════════════════════════════

-- V1. Rows still without a key (expect 0 everywhere after 04, except rows that
--     aren't in any outline — those are listed by V2).
select 'units' as level, count(*) filter (where source_key is null) as no_key, count(*) as total from "Aura_Units"
union all select 'chapters', count(*) filter (where source_key is null), count(*) from "Aura_Chapters"
union all select 'parts',    count(*) filter (where source_key is null), count(*) from "Aura_Lessons";

-- V2. Rows without a key, by name (expect none; anything here wasn't paired).
select 'unit' as level, id, title from "Aura_Units" where source_key is null
union all select 'chapter', id, title from "Aura_Chapters" where source_key is null
union all select 'part', id, part_title from "Aura_Lessons" where source_key is null;

-- V3. Archived rows (expect 0 right after 04 — nothing should have been archived).
select 'units' as level, count(*) from "Aura_Units" where archived_at is not null
union all select 'chapters', count(*) from "Aura_Chapters" where archived_at is not null
union all select 'parts', count(*) from "Aura_Lessons" where archived_at is not null;

-- V4. Totals — compare with the counts from your backup (nothing deleted).
select (select count(*) from "Aura_Units") as units, (select count(*) from "Aura_Chapters") as chapters,
       (select count(*) from "Aura_Lessons") as parts, (select count(*) from "Aura_Resources") as resources,
       (select count(*) from "Aura_Practice") as practice, (select count(*) from "Aura_QuizBank") as quizbank;

-- V5. Segments synced so far (after you add some in Engine → Outline).
select l.part_title, s.order_index, s.title, s.segment_key, s.archived_at
from "Aura_Segments" s join "Aura_Lessons" l on l.id = s.part_id
order by l.part_title, s.order_index;
