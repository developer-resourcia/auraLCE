BEGIN TRANSACTION READ ONLY;

SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'Aura_Lessons'
  AND column_name IN ('id', 'part_title', 'contents')
ORDER BY ordinal_position;

WITH raw AS (
  SELECT id, part_title,
    CASE WHEN pg_input_is_valid(contents::text, 'jsonb') THEN contents::text::jsonb END AS envelope
  FROM public."Aura_Lessons"
), decoded AS (
  SELECT id, part_title,
    CASE WHEN jsonb_typeof(envelope) = 'string' THEN
      CASE WHEN pg_input_is_valid(envelope #>> '{}', 'jsonb') THEN (envelope #>> '{}')::jsonb END
      ELSE envelope END AS document
  FROM raw
), arrays AS (
  SELECT *, jsonb_array_length(document) AS item_count
  FROM decoded WHERE jsonb_typeof(document) = 'array'
), array_items AS (
  SELECT lesson.id, lesson.part_title, item.ordinality AS position, item.value,
    jsonb_typeof(item.value) AS item_shape
  FROM arrays lesson
  CROSS JOIN LATERAL jsonb_array_elements(lesson.document) WITH ORDINALITY item(value, ordinality)
)
SELECT jsonb_build_object(
  'mode', 'Read-only shape clarification. No migration applied.',
  'empty_array_lessons', (SELECT count(*) FROM arrays WHERE item_count = 0),
  'populated_array_lessons', (SELECT count(*) FROM arrays WHERE item_count > 0),
  'array_item_shapes', COALESCE((SELECT jsonb_agg(to_jsonb(summary)) FROM (
    SELECT item_shape, count(*) AS items, count(DISTINCT id) AS lessons FROM array_items GROUP BY item_shape
  ) summary), '[]'::jsonb),
  'array_object_key_counts', COALESCE((SELECT jsonb_agg(to_jsonb(summary) ORDER BY key) FROM (
    SELECT field.key, count(*) AS occurrences
    FROM array_items item
    CROSS JOIN LATERAL jsonb_object_keys(CASE WHEN item.item_shape = 'object' THEN item.value ELSE '{}'::jsonb END) field(key)
    GROUP BY field.key
  ) summary), '[]'::jsonb),
  'populated_array_samples', COALESCE((SELECT jsonb_agg(to_jsonb(sample) ORDER BY id, position) FROM (
    SELECT id, part_title, position, item_shape, value FROM array_items ORDER BY id, position LIMIT 5
  ) sample), '[]'::jsonb),
  'object_lessons', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'lesson_id', id, 'title', part_title, 'contents', document
  ) ORDER BY id) FROM decoded WHERE jsonb_typeof(document) = 'object'), '[]'::jsonb)
) AS lesson_contents_shape_verification;

COMMIT;
