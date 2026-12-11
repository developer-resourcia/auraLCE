BEGIN TRANSACTION READ ONLY;

SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'Aura_Lessons'
  AND column_name IN ('id', 'part_title', 'contents')
ORDER BY ordinal_position;

WITH targets(lesson_id, expected_title) AS (
  VALUES
    ('82d95046-91b1-42ca-8c1e-b1b5b1d6136c', 'Declarative and Interrogative Sentences'),
    ('bba09e73-febe-456d-87f0-807ba9533829', 'Meaning of History and Historic Events')
), plan AS (
  SELECT lesson.id, lesson.part_title, lesson.contents AS before_contents,
    '{"videos":[],"read":[],"embed":[],"practiceQuestions":[]}'::jsonb AS after_contents,
    to_jsonb(lesson) AS backup_row,
    lesson.part_title = targets.expected_title AS title_matches
  FROM public."Aura_Lessons" lesson JOIN targets ON lesson.id::text = targets.lesson_id
), demo AS (
  SELECT id, part_title, md5(contents::text) AS content_hash
  FROM public."Aura_Lessons"
  WHERE id::text = '878fc09c-485d-4276-ab5e-798f62bfad0a'
), checks AS (
  SELECT
    (SELECT count(*) FROM plan) = 2 AS both_target_lessons_found,
    NOT EXISTS (SELECT 1 FROM plan WHERE title_matches IS DISTINCT FROM true) AS target_titles_match,
    (SELECT count(*) FROM demo) = 1 AS demo_found,
    NOT EXISTS (SELECT 1 FROM plan WHERE id::text = '878fc09c-485d-4276-ab5e-798f62bfad0a') AS demo_excluded,
    EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'Aura_Lessons'
        AND column_name = 'contents' AND udt_name = 'jsonb') AS contents_column_is_jsonb
)
SELECT jsonb_build_object(
  'status', CASE WHEN both_target_lessons_found AND target_titles_match AND demo_found
    AND demo_excluded AND contents_column_is_jsonb THEN 'PREVIEW_ONLY' ELSE 'STOP_REVIEW_REQUIRED' END,
  'mode', 'Read-only proposal. No content cleared.',
  'scope', 'Clear contents only for the two listed unfinished Lessons. Keep both Lesson rows and all other columns. Demo Lesson, the 278 empty-array Lessons, Present/Segments, Resources, personas and history are not modified. Any later UPDATE may invoke existing database triggers.',
  'checks', to_jsonb(checks),
  'affected_lessons', (SELECT count(*) FROM plan),
  'plan_fingerprint', (SELECT md5(COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'backup_row', backup_row, 'after', after_contents
  ) ORDER BY id)::text, '[]')) FROM plan),
  'demo_snapshot', COALESCE((SELECT jsonb_agg(to_jsonb(demo)) FROM demo), '[]'::jsonb),
  'backup_rows', COALESCE((SELECT jsonb_agg(backup_row ORDER BY id) FROM plan), '[]'::jsonb),
  'changes', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'lesson_id', id, 'title', part_title, 'before', before_contents, 'after', after_contents
  ) ORDER BY id) FROM plan), '[]'::jsonb)
) AS unfinished_lesson_clear_preview
FROM checks;

COMMIT;
