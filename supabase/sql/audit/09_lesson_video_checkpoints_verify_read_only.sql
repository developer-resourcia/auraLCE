BEGIN TRANSACTION READ ONLY;

SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'Aura_Lessons'
  AND column_name IN ('id', 'chapter_id', 'part_title', 'contents')
ORDER BY ordinal_position;

WITH raw AS (
  SELECT id, part_title,
    CASE WHEN pg_input_is_valid(contents::text, 'jsonb') THEN contents::text::jsonb END AS envelope
  FROM public."Aura_Lessons"
), decoded AS (
  SELECT id, part_title, jsonb_typeof(envelope) AS storage_shape,
    CASE WHEN jsonb_typeof(envelope) = 'string' THEN
      CASE WHEN pg_input_is_valid(envelope #>> '{}', 'jsonb') THEN (envelope #>> '{}')::jsonb END
      ELSE envelope END AS document
  FROM raw
), videos AS (
  SELECT lesson.id, video.ordinality::text AS slot, video.value
  FROM decoded lesson
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(document -> 'videos') = 'array' THEN document -> 'videos' ELSE '[]'::jsonb END
  ) WITH ORDINALITY video(value, ordinality)
), old_fields AS (
  SELECT lesson.id, field.key, substring(field.key FROM '^video([1-9][0-9]*)(Questions|Url|FileUrl)$') AS slot
  FROM decoded lesson
  CROSS JOIN LATERAL jsonb_object_keys(
    CASE WHEN jsonb_typeof(document) = 'object' THEN document ELSE '{}'::jsonb END
  ) field(key)
  WHERE field.key ~ '^video[1-9][0-9]*(Questions|Url|FileUrl)$'
), slots AS (
  SELECT id, slot FROM videos UNION SELECT id, slot FROM old_fields
), owners AS (
  SELECT lesson.id, lesson.part_title, slots.slot, lesson.document, video.value AS video,
    lesson.document ? ('video' || slots.slot || 'Questions') AS has_old,
    CASE WHEN jsonb_typeof(video.value) = 'object' THEN video.value ? 'questions' ELSE false END AS has_current,
    lesson.document -> ('video' || slots.slot || 'Questions') AS old_questions,
    video.value -> 'questions' AS current_questions
  FROM slots JOIN decoded lesson ON lesson.id = slots.id
  LEFT JOIN videos video ON video.id = slots.id AND video.slot = slots.slot
), fields AS (
  SELECT owners.*,
    CASE WHEN jsonb_typeof(old_questions) = 'array' THEN jsonb_array_length(old_questions) END AS old_count,
    CASE WHEN jsonb_typeof(current_questions) = 'array' THEN jsonb_array_length(current_questions) END AS current_count,
    EXISTS (
      SELECT 1 FROM (VALUES (old_questions), (current_questions)) question_list(value)
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(question_list.value) = 'array' THEN question_list.value ELSE '[]'::jsonb END
      ) item(value) WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
    ) AS malformed_items
  FROM owners
), classified AS (
  SELECT fields.*,
    CASE
      WHEN video IS NOT NULL AND jsonb_typeof(video) IS DISTINCT FROM 'object' THEN 'malformed_video'
      WHEN has_old AND old_count IS NULL THEN 'malformed_old_list'
      WHEN has_current AND current_count IS NULL THEN 'malformed_current_list'
      WHEN malformed_items THEN 'malformed_question_item'
      WHEN has_old AND has_current AND old_questions = current_questions THEN 'both_identical'
      WHEN has_old AND has_current AND old_count = 0 THEN 'empty_old_current_present'
      WHEN has_old AND has_current AND current_count = 0 THEN 'old_present_empty_current'
      WHEN has_old AND has_current THEN 'conflicting_populated_lists'
      WHEN has_old THEN 'old_only'
      WHEN has_current THEN 'current_only'
      ELSE 'no_question_list'
    END AS status
  FROM fields
), problems AS (
  SELECT id, part_title, 'invalid_or_non_object_contents' AS issue, NULL::text AS slot
  FROM decoded WHERE jsonb_typeof(document) IS DISTINCT FROM 'object'
  UNION ALL
  SELECT id, part_title, 'malformed_videos_container', NULL::text
  FROM decoded WHERE document ? 'videos' AND jsonb_typeof(document -> 'videos') IS DISTINCT FROM 'array'
  UNION ALL
  SELECT id, part_title, status, slot FROM classified
  WHERE status LIKE 'malformed_%' OR status = 'conflicting_populated_lists'
  UNION ALL
  SELECT lesson.id, lesson.part_title, 'unexpected_video_checkpoint_key:' || field.key, NULL::text
  FROM decoded lesson
  CROSS JOIN LATERAL jsonb_object_keys(
    CASE WHEN jsonb_typeof(document) = 'object' THEN document ELSE '{}'::jsonb END
  ) field(key)
  WHERE lower(field.key) ~ '^video[0-9]+questions$' AND field.key !~ '^video[1-9][0-9]*Questions$'
  UNION ALL
  SELECT lesson.id, lesson.part_title, 'unexpected_nested_checkpoint_key:' || field.key, video.slot
  FROM videos video JOIN decoded lesson ON lesson.id = video.id
  CROSS JOIN LATERAL jsonb_object_keys(
    CASE WHEN jsonb_typeof(video.value) = 'object' THEN video.value ELSE '{}'::jsonb END
  ) field(key)
  WHERE lower(field.key) IN ('questions', 'mcqs', 'question', 'practicequestions') AND field.key <> 'questions'
)
SELECT jsonb_build_object(
  'mode', 'Read-only inventory. No migration applied.',
  'scope', 'Aura_Lessons.contents video checkpoints only. Read slides, practiceQuestions, Present, Resources, personas and history are unchanged.',
  'lessons_total', (SELECT count(*) FROM decoded),
  'storage_shapes', COALESCE((SELECT jsonb_agg(to_jsonb(shape)) FROM (
    SELECT storage_shape, jsonb_typeof(document) AS decoded_shape, count(*) AS lessons
    FROM decoded GROUP BY storage_shape, jsonb_typeof(document)
  ) shape), '[]'::jsonb),
  'status_counts', COALESCE((SELECT jsonb_agg(to_jsonb(summary) ORDER BY status) FROM (
    SELECT status, count(*) AS slots, count(DISTINCT id) AS lessons,
      COALESCE(sum(old_count), 0) AS old_questions, COALESCE(sum(current_count), 0) AS current_questions
    FROM classified GROUP BY status
  ) summary), '[]'::jsonb),
  'old_field_inventory', COALESCE((SELECT jsonb_agg(to_jsonb(summary) ORDER BY key) FROM (
    SELECT key, count(*) AS lessons FROM old_fields GROUP BY key
  ) summary), '[]'::jsonb),
  'old_checkpoint_slots', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'lesson_id', id, 'title', part_title, 'slot', slot, 'status', status,
    'has_current_video', video IS NOT NULL, 'old_count', old_count, 'current_count', current_count,
    'old_questions_hash', md5(old_questions::text), 'current_questions_hash', md5(current_questions::text),
    'old_video_url', document -> ('video' || slot || 'Url'),
    'old_video_file_url', document -> ('video' || slot || 'FileUrl'),
    'current_video_id', video -> 'id', 'current_video_url', video -> 'url', 'current_video_file_url', video -> 'fileUrl'
  ) ORDER BY id, length(slot), slot) FROM classified WHERE has_old), '[]'::jsonb),
  'problems', COALESCE((SELECT jsonb_agg(to_jsonb(problems) ORDER BY id, slot, issue) FROM problems), '[]'::jsonb)
) AS lesson_video_checkpoint_verification;

COMMIT;
