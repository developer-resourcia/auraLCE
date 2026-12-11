BEGIN TRANSACTION READ ONLY;

WITH source AS (
  SELECT id, title, content AS document, to_jsonb(resource) AS backup_row
  FROM public."Aura_Resources" resource
), owners AS (
  SELECT resource.id, section.name, NULL::bigint AS topic_index, section.value AS owner
  FROM source resource
  CROSS JOIN LATERAL (VALUES
    ('overview', resource.document -> 'overview'),
    ('objectives', resource.document -> 'objectives'),
    ('introduction', resource.document -> 'introduction'),
    ('key_words', resource.document -> 'key_words')
  ) section(name, value)
  WHERE jsonb_typeof(resource.document) = 'object' AND section.value IS NOT NULL
  UNION ALL
  SELECT resource.id, 'step_by_step_understanding', topic.ordinality - 1, topic.value
  FROM source resource
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(resource.document -> 'step_by_step_understanding') = 'array'
      THEN resource.document -> 'step_by_step_understanding' ELSE '[]'::jsonb END
  ) WITH ORDINALITY topic(value, ordinality)
), fields AS (
  SELECT owners.*,
    jsonb_typeof(owner) = 'object' AND owner ? 'questions' AS has_questions,
    CASE WHEN jsonb_typeof(owner -> 'questions') = 'array'
      THEN jsonb_array_length(owner -> 'questions') END AS questions_count,
    CASE WHEN jsonb_typeof(owner -> 'mcqs') = 'array'
      THEN jsonb_array_length(owner -> 'mcqs') END AS mcqs_count,
    (name = 'step_by_step_understanding' AND jsonb_typeof(owner) IS DISTINCT FROM 'object')
    OR EXISTS (
      SELECT 1 FROM jsonb_object_keys(CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ELSE '{}'::jsonb END) field(key)
      WHERE lower(field.key) IN ('questions', 'mcqs', 'question')
        AND field.key NOT IN ('questions', 'mcqs')
    ) OR EXISTS (
      SELECT 1 FROM (VALUES ('questions'), ('mcqs')) field(key)
      WHERE jsonb_typeof(owner) = 'object' AND owner ? field.key
        AND (jsonb_typeof(owner -> field.key) IS DISTINCT FROM 'array' OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(owner -> field.key) = 'array' THEN owner -> field.key ELSE '[]'::jsonb END
          ) item(value) WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
        ))
    ) AS malformed
  FROM owners
), classified AS (
  SELECT fields.*,
    COALESCE(questions_count > 0 AND mcqs_count > 0
      AND (owner -> 'questions') IS DISTINCT FROM (owner -> 'mcqs'), false) AS conflict,
    CASE WHEN mcqs_count > 0 THEN owner -> 'mcqs' ELSE owner -> 'questions' END AS selected_questions
  FROM fields
), normalized AS (
  SELECT classified.*,
    CASE WHEN has_questions AND NOT malformed AND NOT conflict
      THEN (owner - 'questions') || jsonb_build_object('mcqs', selected_questions)
      ELSE owner END AS next_owner
  FROM classified
), rebuilt AS (
  SELECT resource.*,
    CASE WHEN jsonb_typeof(document) = 'object' THEN document
      || COALESCE((SELECT jsonb_object_agg(name, next_owner) FROM normalized
        WHERE id = resource.id AND name <> 'step_by_step_understanding'), '{}'::jsonb)
      || CASE WHEN jsonb_typeof(document -> 'step_by_step_understanding') = 'array'
        THEN jsonb_build_object('step_by_step_understanding', COALESCE((
          SELECT jsonb_agg(next_owner ORDER BY topic_index) FROM normalized
          WHERE id = resource.id AND name = 'step_by_step_understanding'
        ), '[]'::jsonb)) ELSE '{}'::jsonb END
      ELSE document END AS after_document
  FROM source resource
), plan AS (
  SELECT * FROM rebuilt WHERE document IS DISTINCT FROM after_document
), identity AS (
  SELECT md5(COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'backup_row', backup_row, 'after', after_document
  ) ORDER BY id)::text, '[]')) AS fingerprint
  FROM plan
), checks AS (
  SELECT
    (SELECT fingerprint FROM identity) = 'f652badcac9d313188b5a3fb27c2eed6' AS matches_supplied_preview,
    NOT EXISTS (SELECT 1 FROM normalized WHERE malformed OR conflict) AS checkpoint_shapes_and_conflicts_clear,
    NOT EXISTS (SELECT 1 FROM source WHERE jsonb_typeof(document) IS DISTINCT FROM 'object'
      OR (document ? 'step_by_step_understanding'
        AND jsonb_typeof(document -> 'step_by_step_understanding') IS DISTINCT FROM 'array')) AS document_shapes_clear,
    NOT EXISTS (SELECT 1 FROM rebuilt WHERE
      (document - ARRAY['overview', 'objectives', 'introduction', 'key_words', 'step_by_step_understanding'])
      IS DISTINCT FROM
      (after_document - ARRAY['overview', 'objectives', 'introduction', 'key_words', 'step_by_step_understanding'])) AS other_root_fields_unchanged,
    NOT EXISTS (SELECT 1 FROM normalized WHERE jsonb_typeof(owner) = 'object'
      AND (owner - ARRAY['questions', 'mcqs']) IS DISTINCT FROM (next_owner - ARRAY['questions', 'mcqs'])) AS other_section_and_topic_fields_unchanged,
    NOT EXISTS (SELECT 1 FROM normalized WHERE jsonb_typeof(owner) IS DISTINCT FROM 'object'
      AND owner IS DISTINCT FROM next_owner) AS non_object_sections_unchanged,
    NOT EXISTS (SELECT 1 FROM normalized WHERE has_questions AND (
      next_owner ? 'questions' OR (next_owner -> 'mcqs') IS DISTINCT FROM selected_questions
    )) AS checkpoint_content_ids_indices_and_order_preserved,
    (SELECT count(*) FROM plan) = 30 AS expected_resource_count,
    (SELECT count(*) FROM normalized WHERE has_questions) = 79 AS expected_checkpoint_count,
    (SELECT COALESCE(sum(questions_count), 0) FROM normalized WHERE has_questions) = 208 AS expected_question_count
)
SELECT jsonb_build_object(
  'status', CASE WHEN matches_supplied_preview AND checkpoint_shapes_and_conflicts_clear
    AND document_shapes_clear AND other_root_fields_unchanged AND other_section_and_topic_fields_unchanged
    AND non_object_sections_unchanged AND checkpoint_content_ids_indices_and_order_preserved
    AND expected_resource_count AND expected_checkpoint_count AND expected_question_count
    THEN 'COMPACT_PREVIEW_VERIFIED' ELSE 'STOP_REVIEW_REQUIRED' END,
  'mode', 'Read-only independent reconstruction. No migration applied.',
  'supplied_preview_fingerprint', 'f652badcac9d313188b5a3fb27c2eed6',
  'reconstructed_plan_fingerprint', (SELECT fingerprint FROM identity),
  'checks', to_jsonb(checks),
  'affected_resources', (SELECT count(*) FROM plan),
  'renamed_checkpoint_lists', (SELECT count(*) FROM normalized WHERE has_questions),
  'questions_under_old_key', (SELECT COALESCE(sum(questions_count), 0) FROM normalized WHERE has_questions),
  'problems', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', id, 'section', name, 'topic_index', topic_index,
    'malformed', malformed, 'conflict', conflict
  ) ORDER BY id, name, topic_index) FROM normalized WHERE malformed OR conflict), '[]'::jsonb),
  'manifest', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', plan.id, 'title', plan.title,
    'renamed_lists', (SELECT count(*) FROM normalized WHERE id = plan.id AND has_questions),
    'before_content_hash', md5(document::text), 'after_content_hash', md5(after_document::text)
  ) ORDER BY plan.id) FROM plan), '[]'::jsonb)
) AS compact_checkpoint_preview_verification
FROM checks;

COMMIT;
