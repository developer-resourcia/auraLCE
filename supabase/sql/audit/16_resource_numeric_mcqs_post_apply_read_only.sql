BEGIN TRANSACTION READ ONLY;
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
), expected (id, after_hash) AS (VALUES
('113c6752-994f-4a2e-a33c-26df12b437e9', 'b0c1672d4ed968b94be911dc2506dff5'),
('122f4a13-ae6e-4d38-b5dc-f256c4bfb09e', 'db015ecd19b5c388a5dd75ec6488a2fd'),
('1b72711b-4065-4cb7-8ea8-0fbd3d6a9b53', '66096c7732fc3225ad434356ab15536e'),
('1c60f716-a4d5-485b-b5f7-b9db5cdfd106', '4b074b43b368ad0cc3511c7159f06e06'),
('1ea72db6-d8e0-488a-9626-a9c90108a8eb', '0eae11b7a2ee45d67d4960b24534d910'),
('2b1b3e41-1ffc-41e8-9c85-01e7860a2782', '33d33641b8b35a34b7e1493894f73cd8'),
('30a5b518-a932-479e-bdc2-fe743dfd119f', '1903c66c36ae079a32671f18e5e708f7'),
('39c6dc4a-d73c-483f-ac64-34e7e3c75bd6', 'be668202ab724d80804113b550a150d0'),
('479459c7-2c3d-4098-8510-5ebc3f1a859a', 'ec825e704b49c066ffc5a9bce5557f96'),
('541315fa-56fc-4e08-a374-b76077639755', '248f26c6a126b3a2084637d4841438c0'),
('5741c973-08f1-4aa1-b3e9-b5de5a95d3d9', 'e8a53665e850ef8a251e1136bdff2375'),
('5ef61369-b4d6-45b1-8716-c475588c61b3', '02e5c947542ef24f1205bd7da3a7c968'),
('60c6ec81-549e-4c09-a939-d3777f160e64', 'cb5714be7632be3e74a0de2dfdac1607'),
('673f4686-ba8b-4665-9442-b841db62a807', 'acbe93927fda9a000d472d5584f0ee52'),
('72c3a697-fe66-4955-987e-f562f56a30ba', 'eec1a23663cb2cd146c2ab6a249520e8'),
('748dac26-221e-4a0a-8926-8c9d2fcfd853', '09f002e1268755912d8d2339831b6e1d'),
('751cb96a-ed52-4045-abd8-92eb9f70c598', 'f89a3cb1a8b2b1f26bf448d3f6557531'),
('76874a15-bb73-451d-8f4e-abb0687511a6', '3740f2e0ecb64222cc8820bed9cf41da'),
('8126cf07-d78a-4430-841b-067c82de0c1d', '10e90a598a748157bd8e11f027eed42b'),
('8cf41504-b925-4816-85b8-2f4bd0d1f359', '85d7a09f94cb6049d0bbefd120791420'),
('9a8d84f4-b42a-44dd-8d50-28691f185177', 'c351a0425b7bc66d9301327c6b3cee38'),
('9f83aa94-0fd2-4664-b4fd-cb1b7f7a02ae', '6c50b698580a05c3717843b905721cb7'),
('aa60ca78-4ed8-437a-a807-91c71ad7f993', '1e314ed81f6ace7d51a46d2bd2dab14e'),
('aa8fe5cf-7624-4c9f-bc95-a4c422752bc0', '6b4318de3188153121af689c17a14f4e'),
('b1a1d9a7-105d-4686-957d-a47cc95bebf8', '05ffea27f39fc0635610a32772ff079d'),
('b3f91929-cb3d-41bc-873e-e980ff2b644d', 'c2111eb05128c0e7a832411fa5bdc171'),
('d2357331-3638-4b7e-8b96-efc2f578d691', '7bc1bb0e78bb6d69719539d0dbfc2f7b'),
('d553f60d-5569-46fd-aaac-ae35a937abd0', '202880da77ae1306661c9fed4531a95b'),
('e3f2c9f9-d479-440a-8d46-da52ed112b67', '2ce55a2d9de642bec021de91a6b136d7'),
('e501625e-c57f-4a25-9294-8a50719b7a3f', '737fe4a68693c5a5896e1fbc4fbc0206'),
('eb86caa4-6d81-4096-8040-9f9ffcdbc24f', '5ce004ca38c080ac807465a9c69d79e1')
)
SELECT jsonb_build_object(
  'mode', 'Read-only post-application verification. No data changed.',
  'status', CASE WHEN (SELECT count(*) FROM decoded) = 31
    AND (SELECT count(*) FROM inspected) = 818
    AND NOT EXISTS (SELECT 1 FROM decoded WHERE jsonb_typeof(envelope) IS DISTINCT FROM 'object')
    AND NOT EXISTS (SELECT 1 FROM inspected WHERE status <> 'already_numeric')
    AND NOT EXISTS (SELECT 1 FROM expected FULL JOIN decoded ON decoded.id::text = expected.id
      WHERE expected.id IS NULL OR decoded.id IS NULL OR md5(decoded.document::text) IS DISTINCT FROM expected.after_hash)
    THEN 'POST_APPLY_VERIFIED' ELSE 'VERIFICATION_FAILED' END,
  'resources_total', (SELECT count(*) FROM decoded),
  'numeric_mcqs', (SELECT count(*) FROM inspected WHERE status = 'already_numeric'),
  'remaining_legacy_mcqs', (SELECT count(*) FROM inspected WHERE status = 'convert'),
  'problems', COALESCE((SELECT jsonb_agg(jsonb_build_object('resource_id', id, 'path', path, 'issue', status)) FROM inspected WHERE status NOT IN ('convert', 'already_numeric')), '[]'::jsonb),
  'hash_mismatches', COALESCE((SELECT jsonb_agg(expected.id) FROM expected LEFT JOIN decoded ON decoded.id::text = expected.id WHERE md5(decoded.document::text) IS DISTINCT FROM expected.after_hash), '[]'::jsonb),
  'scope', 'Resource contents and reviewed document hashes only. Personas, history, other tables and generation functions are not verified.'
) AS resource_numeric_mcqs_post_apply_verification;
ROLLBACK;
