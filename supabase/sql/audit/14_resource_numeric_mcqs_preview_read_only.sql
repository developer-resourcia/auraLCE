BEGIN TRANSACTION READ ONLY;

SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'Aura_Resources' AND column_name IN ('id', 'content');

WITH RECURSIVE raw AS (
  SELECT id, title,
    CASE WHEN pg_input_is_valid(content::text, 'jsonb') THEN content::text::jsonb END AS envelope
  FROM public."Aura_Resources"
), decoded AS (
  SELECT *, CASE WHEN jsonb_typeof(envelope) = 'string' THEN
    CASE WHEN pg_input_is_valid(envelope #>> '{}', 'jsonb') THEN (envelope #>> '{}')::jsonb END
    ELSE envelope END AS document
  FROM raw
), walk AS (
  SELECT id, title, ARRAY[]::text[] AS path, document AS node FROM decoded
  UNION ALL
  SELECT parent.id, parent.title, parent.path || child.key, child.value
  FROM walk parent
  CROSS JOIN LATERAL (
    SELECT key, value FROM jsonb_each(CASE WHEN jsonb_typeof(parent.node) = 'object' THEN parent.node ELSE '{}'::jsonb END)
    UNION ALL
    SELECT (ordinality - 1)::text, value
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(parent.node) = 'array' THEN parent.node ELSE '[]'::jsonb END)
      WITH ORDINALITY
  ) child
), candidates AS (
  SELECT * FROM walk
  WHERE jsonb_typeof(node) = 'object'
    AND (path[cardinality(path)] = 'user_interaction'
      OR path[cardinality(path) - 1] IN ('mcqs', 'multiple_choice', 'check_your_understanding')
      OR (path[cardinality(path) - 1] = 'questions' AND NOT ('fill_in_the_blank' = ANY(path))))
), inspected AS (
  SELECT candidate.*, options.keys_count, options.folded_count, options.valid_keys, options.valid_values,
    options.ordered_options, options.answer_position,
    CASE
      WHEN jsonb_typeof(node -> 'options') = 'object' THEN
        CASE
          WHEN NOT options.valid_keys OR NOT options.valid_values THEN 'unsupported_option_keys_or_values'
          WHEN options.keys_count <> options.folded_count THEN 'conflicting_option_key_casing'
          WHEN options.keys_count NOT BETWEEN 2 AND 4 THEN 'unsupported_option_count'
          WHEN options.keys_count <> options.last_position + 1 THEN 'missing_option_letter'
          WHEN jsonb_typeof(node -> 'answer') <> 'string' OR options.answer_position IS NULL THEN 'missing_or_unmatched_answer'
          WHEN node ? 'correctAnswer' AND node -> 'correctAnswer' IS DISTINCT FROM to_jsonb(options.answer_position) THEN 'conflicting_answer_fields'
          ELSE 'convert'
        END
      WHEN jsonb_typeof(node -> 'options') = 'array' THEN
        CASE WHEN NOT (node ? 'answer') AND jsonb_typeof(node -> 'correctAnswer') = 'number'
          AND (node ->> 'correctAnswer') ~ '^[0-9]+$'
          AND (node ->> 'correctAnswer')::numeric < jsonb_array_length(node -> 'options')
          AND jsonb_array_length(node -> 'options') BETWEEN 2 AND 4
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(node -> 'options') value WHERE jsonb_typeof(value) <> 'string')
          THEN 'already_numeric' ELSE 'unsupported_array_answer_shape' END
      ELSE 'missing_or_invalid_options'
    END AS status
  FROM candidates candidate
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS keys_count, count(DISTINCT lower(key))::int AS folded_count,
      COALESCE(bool_and(key ~ '^[a-dA-D]$'), false) AS valid_keys,
      COALESCE(bool_and(jsonb_typeof(value) = 'string'), false) AS valid_values,
      jsonb_agg(value ORDER BY lower(key), key) AS ordered_options,
      max(ascii(lower(key)) - ascii('a')) AS last_position,
      min(ascii(lower(key)) - ascii('a')) FILTER (WHERE lower(key) = lower(node ->> 'answer')) AS answer_position
    FROM jsonb_each(CASE WHEN jsonb_typeof(candidate.node -> 'options') = 'object' THEN candidate.node -> 'options' ELSE '{}'::jsonb END)
  ) options
), changes AS (
  SELECT *, (node - 'answer' - 'correctAnswer') || jsonb_build_object('options', ordered_options, 'correctAnswer', answer_position) AS replacement,
    row_number() OVER (PARTITION BY id ORDER BY path)::int AS sequence
  FROM inspected WHERE status = 'convert'
), rebuilt AS (
  SELECT id, document, 0 AS sequence FROM decoded
  UNION ALL
  SELECT rebuilt.id, jsonb_set(rebuilt.document, changes.path, changes.replacement, false), changes.sequence
  FROM rebuilt JOIN changes ON changes.id = rebuilt.id AND changes.sequence = rebuilt.sequence + 1
), final_documents AS (
  SELECT DISTINCT ON (id) id, document FROM rebuilt ORDER BY id, sequence DESC
)
SELECT jsonb_build_object(
  'mode', 'READ_ONLY_PREVIEW. No stored data changed.',
  'scope', 'Resource MCQ owners only: mcqs, multiple_choice, check_your_understanding, user_interaction and non-fill-in-the-blank questions. Personas, generation functions and all other tables unchanged.',
  'rule', 'A/a -> 0, B/b -> 1, C/c -> 2, D/d -> 3; options ordered A through D. Remove MCQ answer and write correctAnswer. Preserve all other fields and identities.',
  'status', CASE WHEN EXISTS (SELECT 1 FROM decoded WHERE jsonb_typeof(document) IS DISTINCT FROM 'object')
    OR EXISTS (SELECT 1 FROM inspected WHERE status NOT IN ('convert', 'already_numeric')) THEN 'BLOCKED_REVIEW_PROBLEMS' ELSE 'PREVIEW_READY_NOT_APPLIED' END,
  'resources_total', (SELECT count(*) FROM decoded),
  'affected_resources', (SELECT count(DISTINCT id) FROM changes),
  'converted_mcqs', (SELECT count(*) FROM changes),
  'already_numeric_mcqs', (SELECT count(*) FROM inspected WHERE status = 'already_numeric'),
  'problems', COALESCE((SELECT jsonb_agg(jsonb_build_object('resource_id', id, 'title', title, 'path', path, 'issue', status)) FROM inspected WHERE status NOT IN ('convert', 'already_numeric')), '[]'::jsonb),
  'document_problems', COALESCE((SELECT jsonb_agg(jsonb_build_object('resource_id', id, 'title', title, 'storage_shape', jsonb_typeof(envelope), 'decoded_shape', jsonb_typeof(document))) FROM decoded WHERE jsonb_typeof(document) IS DISTINCT FROM 'object'), '[]'::jsonb),
  'manifest', COALESCE((SELECT jsonb_agg(jsonb_build_object('resource_id', original.id, 'title', original.title,
    'converted_mcqs', (SELECT count(*) FROM changes WHERE changes.id = original.id),
    'storage_shape', jsonb_typeof(original.envelope), 'before_hash', md5(original.document::text), 'after_hash', md5(final.document::text)) ORDER BY original.id)
    FROM decoded original JOIN final_documents final ON final.id = original.id WHERE EXISTS (SELECT 1 FROM changes WHERE changes.id = original.id)), '[]'::jsonb),
  'samples', COALESCE((SELECT jsonb_agg(jsonb_build_object('resource_id', sample.id, 'path', sample.path, 'before', sample.node, 'after', sample.replacement)) FROM (SELECT * FROM changes ORDER BY id, path LIMIT 5) sample), '[]'::jsonb)
) AS resource_numeric_mcqs_preview;

ROLLBACK;
