BEGIN TRANSACTION READ ONLY;

SELECT table_schema, table_name, column_name, data_type, udt_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('Aura_Resources', 'Aura_Versions')
ORDER BY table_name, ordinal_position;

WITH raw AS (
  SELECT id, title,
    CASE WHEN pg_input_is_valid(content::text, 'jsonb') THEN content::text::jsonb END AS envelope
  FROM public."Aura_Resources"
), decoded AS (
  SELECT id, title, jsonb_typeof(envelope) AS storage_shape,
    CASE WHEN jsonb_typeof(envelope) = 'string' THEN
      CASE WHEN pg_input_is_valid(envelope #>> '{}', 'jsonb') THEN (envelope #>> '{}')::jsonb END
      ELSE envelope END AS document
  FROM raw
), topics AS (
  SELECT resource.id, resource.title, resource.storage_shape,
    topic.value AS topic, topic.ordinality AS topic_number
  FROM decoded resource
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(resource.document -> 'step_by_step_understanding') = 'array'
      THEN resource.document -> 'step_by_step_understanding' ELSE '[]'::jsonb END
  ) WITH ORDINALITY topic(value, ordinality)
), examples AS (
  SELECT topic.*, example.value AS example, example.ordinality AS example_number,
    jsonb_typeof(topic.topic -> 'example') AS example_shape
  FROM topics topic
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE jsonb_typeof(topic.topic -> 'example')
      WHEN 'array' THEN topic.topic -> 'example'
      WHEN 'object' THEN jsonb_build_array(topic.topic -> 'example')
      ELSE '[]'::jsonb END
  ) WITH ORDINALITY example(value, ordinality)
), steps AS (
  SELECT example.*, step.value AS step, step.ordinality AS step_number
  FROM examples example
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(example.example -> 'steps') = 'array'
      THEN example.example -> 'steps' ELSE '[]'::jsonb END
  ) WITH ORDINALITY step(value, ordinality)
), fields AS (
  SELECT step.*, mapping.old_key, mapping.new_key,
    step.step ? mapping.old_key AS has_old,
    step.step ? mapping.new_key AS has_new,
    step.step ? mapping.old_key AND step.step ? mapping.new_key
      AND (step.step -> mapping.old_key) IS DISTINCT FROM (step.step -> mapping.new_key) AS conflict
  FROM steps step
  CROSS JOIN (VALUES
    ('description', 'understand_this'), ('explanation', 'follow_this'),
    ('emphasis', 'know_this'), ('warning', 'remember_this')
  ) mapping(old_key, new_key)
)
SELECT jsonb_build_object(
  'resources_total', (SELECT count(*) FROM decoded),
  'storage_shapes', (SELECT jsonb_agg(shape) FROM (
    SELECT storage_shape, jsonb_typeof(document) AS decoded_shape, count(*) AS resources
    FROM decoded GROUP BY storage_shape, jsonb_typeof(document)
  ) shape),
  'worked_steps', (SELECT count(*) FROM steps),
  'example_shapes', (SELECT jsonb_agg(shape) FROM (
    SELECT example_shape, count(*) AS examples FROM examples GROUP BY example_shape
  ) shape),
  'field_counts', (SELECT jsonb_agg(counts) FROM (
    SELECT old_key, new_key, count(*) FILTER (WHERE has_old) AS old_fields,
      count(*) FILTER (WHERE has_new) AS new_fields,
      count(*) FILTER (WHERE conflict) AS conflicts
    FROM fields GROUP BY old_key, new_key ORDER BY old_key
  ) counts),
  'conflicts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', id, 'title', title, 'topic', topic_number,
    'example', example_number, 'step', step_number,
    'old_key', old_key, 'new_key', new_key,
    'old_value', step -> old_key, 'new_value', step -> new_key
  )) FROM fields WHERE conflict), '[]'::jsonb),
  'sample_steps', COALESCE((SELECT jsonb_agg(sample) FROM (
    SELECT id AS resource_id, title, storage_shape, topic_number, example_number,
      example_shape, step_number, step FROM steps LIMIT 10
  ) sample), '[]'::jsonb),
  'malformed_example_steps', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', id, 'topic', topic_number, 'example', example_number,
    'steps_shape', jsonb_typeof(example -> 'steps')
  )) FROM examples WHERE example ? 'steps' AND jsonb_typeof(example -> 'steps') IS DISTINCT FROM 'array'), '[]'::jsonb)
) AS stepwise_key_rename_verification;

SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (column_name ILIKE '%persona%' OR column_name ILIKE '%answer_structure%' OR column_name ILIKE '%instruction%')
ORDER BY table_name, ordinal_position;

COMMIT;
