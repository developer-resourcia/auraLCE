BEGIN TRANSACTION READ ONLY;

WITH source AS (
  SELECT id, part_title, contents FROM public."Aura_Lessons"
), targets AS (
  SELECT id, part_title, contents,
    contents = '{"videos":[],"read":[],"embed":[],"practiceQuestions":[]}'::jsonb AS matches_blank
  FROM source WHERE id::text IN (
    '82d95046-91b1-42ca-8c1e-b1b5b1d6136c',
    'bba09e73-febe-456d-87f0-807ba9533829'
  )
), old_fields AS (
  SELECT lesson.id, lesson.part_title, field.key
  FROM source lesson
  CROSS JOIN LATERAL jsonb_object_keys(
    CASE WHEN jsonb_typeof(contents) = 'object' THEN contents ELSE '{}'::jsonb END
  ) field(key)
  WHERE lower(field.key) ~ '^video[0-9]+questions$'
), checks AS (
  SELECT
    (SELECT count(*) FROM source) = 281 AS expected_lesson_count,
    (SELECT count(*) FROM targets) = 2 AND NOT EXISTS (
      SELECT 1 FROM targets WHERE matches_blank IS DISTINCT FROM true
    ) AS both_target_contents_are_schema_blank,
    EXISTS (SELECT 1 FROM source WHERE id::text = '878fc09c-485d-4276-ab5e-798f62bfad0a'
      AND md5(contents::text) = 'aef217472c43d9cede014ce799ee7378') AS demo_contents_hash_unchanged,
    (SELECT count(*) FROM source WHERE contents = '[]'::jsonb) = 278 AS expected_empty_array_count,
    NOT EXISTS (SELECT 1 FROM old_fields) AS old_video_checkpoint_keys_absent
)
SELECT jsonb_build_object(
  'mode', 'Read-only stored-result verification. No data changed.',
  'status', CASE WHEN expected_lesson_count AND both_target_contents_are_schema_blank
    AND demo_contents_hash_unchanged AND expected_empty_array_count AND old_video_checkpoint_keys_absent
    THEN 'POST_APPLY_VERIFIED' ELSE 'STOP_REVIEW_REQUIRED' END,
  'checks', to_jsonb(checks),
  'lessons_total', (SELECT count(*) FROM source),
  'empty_array_lessons', (SELECT count(*) FROM source WHERE contents = '[]'::jsonb),
  'old_video_checkpoint_fields', COALESCE((SELECT jsonb_agg(to_jsonb(old_fields) ORDER BY id, key) FROM old_fields), '[]'::jsonb),
  'scope', 'Verifies the two cleared contents, demo content hash, Lesson/placeholder counts and absence of numbered legacy video checkpoint keys. Other Lesson fields were checked during SQL12 application, not independently compared here. Present, personas, history and generation functions are not audited by this query.'
) AS unfinished_lesson_clear_post_apply_verification
FROM checks;

COMMIT;
