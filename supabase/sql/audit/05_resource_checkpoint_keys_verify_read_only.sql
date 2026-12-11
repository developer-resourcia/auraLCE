BEGIN TRANSACTION READ ONLY;

SELECT table_schema, table_name, column_name, data_type, udt_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('Aura_Resources', 'Aura_Personas')
ORDER BY table_name, ordinal_position;

WITH raw AS (
  SELECT 'resources'::text AS corpus, id::text AS document_id, title AS label,
    CASE WHEN pg_input_is_valid(content::text, 'jsonb') THEN content::text::jsonb END AS envelope
  FROM public."Aura_Resources"
  UNION ALL
  SELECT 'persona_answer_structures', to_jsonb(persona) ->> 'id', persona.persona,
    CASE WHEN pg_input_is_valid(persona.answer_structure::text, 'jsonb')
      THEN persona.answer_structure::text::jsonb END
  FROM public."Aura_Personas" persona
), decoded AS (
  SELECT corpus, document_id, label, jsonb_typeof(envelope) AS storage_shape,
    CASE WHEN jsonb_typeof(envelope) = 'string' THEN
      CASE WHEN pg_input_is_valid(envelope #>> '{}', 'jsonb')
        THEN (envelope #>> '{}')::jsonb END
      ELSE envelope END AS document
  FROM raw
), sections AS (
  SELECT resource.corpus, resource.document_id, resource.label,
    ARRAY[section.name]::text[] AS path, section.name AS section_name,
    section.value AS owner
  FROM decoded resource
  CROSS JOIN LATERAL (VALUES
    ('overview', resource.document -> 'overview'),
    ('objectives', resource.document -> 'objectives'),
    ('introduction', resource.document -> 'introduction'),
    ('key_words', resource.document -> 'key_words')
  ) section(name, value)
  WHERE jsonb_typeof(resource.document) = 'object' AND section.value IS NOT NULL
  UNION ALL
  SELECT resource.corpus, resource.document_id, resource.label,
    ARRAY['step_by_step_understanding', (topic.ordinality - 1)::text],
    'step_by_step_understanding', topic.value
  FROM decoded resource
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(resource.document -> 'step_by_step_understanding') = 'array'
      THEN resource.document -> 'step_by_step_understanding' ELSE '[]'::jsonb END
  ) WITH ORDINALITY topic(value, ordinality)
), fields AS (
  SELECT section.*,
    CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ? 'questions' ELSE false END AS has_questions,
    CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ? 'mcqs' ELSE false END AS has_mcqs,
    CASE WHEN jsonb_typeof(owner -> 'questions') = 'array'
      THEN jsonb_array_length(owner -> 'questions') END AS questions_count,
    CASE WHEN jsonb_typeof(owner -> 'mcqs') = 'array'
      THEN jsonb_array_length(owner -> 'mcqs') END AS mcqs_count,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('key', key.name, 'value', owner -> key.name) ORDER BY key.name)
      FROM jsonb_object_keys(CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ELSE '{}'::jsonb END) key(name)
      WHERE lower(key.name) IN ('questions', 'mcqs', 'question')
        AND key.name NOT IN ('questions', 'mcqs')), '[]'::jsonb) AS unexpected_keys
  FROM sections section
), classified AS (
  SELECT fields.*,
    CASE
      WHEN (has_questions AND questions_count IS NULL) OR (has_mcqs AND mcqs_count IS NULL)
        THEN 'malformed_checkpoint_list'
      WHEN has_questions AND has_mcqs AND owner -> 'questions' = owner -> 'mcqs'
        THEN 'both_identical'
      WHEN has_questions AND has_mcqs AND mcqs_count = 0 AND questions_count > 0
        THEN 'empty_mcqs_populated_questions'
      WHEN has_questions AND has_mcqs AND questions_count = 0 AND mcqs_count > 0
        THEN 'populated_mcqs_empty_questions'
      WHEN has_questions AND has_mcqs THEN 'different_populated_lists_review_required'
      WHEN has_questions THEN 'questions_only'
      WHEN has_mcqs THEN 'mcqs_only'
      ELSE 'no_checkpoint_list'
    END AS status
  FROM fields
), inventory AS (
  SELECT corpus, document_id, label, path, section_name, status,
    has_questions, has_mcqs, questions_count, mcqs_count, unexpected_keys,
    owner -> 'questions' AS questions, owner -> 'mcqs' AS mcqs
  FROM classified
), malformed_items AS (
  SELECT section.corpus, section.document_id, section.label, section.path,
    field.name AS list_key, item.ordinality AS item_number,
    jsonb_typeof(item.value) AS item_shape, item.value
  FROM sections section
  CROSS JOIN (VALUES ('questions'), ('mcqs')) field(name)
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(section.owner -> field.name) = 'array'
      THEN section.owner -> field.name ELSE '[]'::jsonb END
  ) WITH ORDINALITY item(value, ordinality)
  WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
)
SELECT jsonb_build_object(
  'scope', 'Resource section checkpoints only: overview, objectives, introduction, key_words and direct step_by_step_understanding topics. Persona answer structures are a separate inventory, not approval to migrate personas.',
  'excluded', jsonb_build_array('exercise', 'assignment', 'worked-example internals', 'guided_practice', 'other stages', 'history'),
  'path_indices', 'Topic path indices are zero-based JSON array positions; malformed item numbers are one-based.',
  'document_counts', COALESCE((SELECT jsonb_agg(counts ORDER BY corpus) FROM (
    SELECT corpus, count(*) AS documents FROM decoded GROUP BY corpus
  ) counts), '[]'::jsonb),
  'storage_shapes', COALESCE((SELECT jsonb_agg(shapes ORDER BY corpus, storage_shape, decoded_shape) FROM (
    SELECT corpus, storage_shape, jsonb_typeof(document) AS decoded_shape, count(*) AS documents
    FROM decoded GROUP BY corpus, storage_shape, jsonb_typeof(document)
  ) shapes), '[]'::jsonb),
  'invalid_or_non_object_documents', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'corpus', corpus, 'document_id', document_id, 'label', label,
    'storage_shape', storage_shape, 'decoded_shape', jsonb_typeof(document)
  ) ORDER BY corpus, document_id) FROM decoded WHERE jsonb_typeof(document) IS DISTINCT FROM 'object'), '[]'::jsonb),
  'malformed_topic_containers', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'corpus', corpus, 'document_id', document_id, 'label', label,
    'shape', jsonb_typeof(document -> 'step_by_step_understanding')
  ) ORDER BY corpus, document_id) FROM decoded
    WHERE jsonb_typeof(document) = 'object' AND document ? 'step_by_step_understanding'
      AND jsonb_typeof(document -> 'step_by_step_understanding') IS DISTINCT FROM 'array'), '[]'::jsonb),
  'non_object_sections', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'corpus', corpus, 'document_id', document_id, 'label', label, 'path', path,
    'shape', jsonb_typeof(owner)
  ) ORDER BY corpus, document_id, path) FROM sections WHERE jsonb_typeof(owner) IS DISTINCT FROM 'object'), '[]'::jsonb),
  'section_counts', COALESCE((SELECT jsonb_agg(counts ORDER BY corpus, section_name, status) FROM (
    SELECT corpus, section_name, status, count(*) AS sections
    FROM classified GROUP BY corpus, section_name, status
  ) counts), '[]'::jsonb),
  'checkpoint_key_inventory', COALESCE((SELECT jsonb_agg(entry ORDER BY corpus, document_id, path)
    FROM inventory entry WHERE has_questions OR has_mcqs OR unexpected_keys <> '[]'::jsonb), '[]'::jsonb),
  'requires_review', COALESCE((SELECT jsonb_agg(entry ORDER BY corpus, document_id, path)
    FROM inventory entry WHERE status IN ('malformed_checkpoint_list', 'different_populated_lists_review_required')
      OR unexpected_keys <> '[]'::jsonb), '[]'::jsonb),
  'malformed_checkpoint_items', COALESCE((SELECT jsonb_agg(item ORDER BY corpus, document_id, path, list_key, item_number)
    FROM malformed_items item), '[]'::jsonb),
  'persona_instruction_inventory', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'persona_id', to_jsonb(persona) ->> 'id', 'persona', persona.persona,
    'instruction_storage_shape', jsonb_typeof(persona.instruction_payload),
    'mentions_questions', persona.instruction_payload::text ~* 'questions',
    'mentions_mcqs', persona.instruction_payload::text ~* 'mcqs'
  ) ORDER BY persona.persona, to_jsonb(persona) ->> 'id') FROM public."Aura_Personas" persona), '[]'::jsonb)
) AS resource_checkpoint_key_verification;

COMMIT;
