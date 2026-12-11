BEGIN;
LOCK TABLE public."Aura_Resources" IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE numeric_mcq_config ON COMMIT DROP AS SELECT true AS apply_changes;
CREATE TEMP TABLE numeric_mcq_expected (id text PRIMARY KEY, before_hash text, after_hash text, converted_mcqs integer) ON COMMIT DROP;
INSERT INTO numeric_mcq_expected VALUES
('113c6752-994f-4a2e-a33c-26df12b437e9', 'e935073ab5660ae110af552e66b90961', 'b0c1672d4ed968b94be911dc2506dff5', 18),
('122f4a13-ae6e-4d38-b5dc-f256c4bfb09e', 'f0b2599e5d8934b48015f7e766b2e800', 'db015ecd19b5c388a5dd75ec6488a2fd', 19),
('1b72711b-4065-4cb7-8ea8-0fbd3d6a9b53', '54871c3ec0596e13555098c9f8cdea69', '66096c7732fc3225ad434356ab15536e', 28),
('1c60f716-a4d5-485b-b5f7-b9db5cdfd106', '43661595135c4b86d11767f60605f3d1', '4b074b43b368ad0cc3511c7159f06e06', 24),
('1ea72db6-d8e0-488a-9626-a9c90108a8eb', '5460e917d40e0911e62a64d1dda85fe1', '0eae11b7a2ee45d67d4960b24534d910', 21),
('2b1b3e41-1ffc-41e8-9c85-01e7860a2782', '390426b1c1416cd3ab5ffdde959b5b02', '33d33641b8b35a34b7e1493894f73cd8', 35),
('30a5b518-a932-479e-bdc2-fe743dfd119f', 'e7f2be3e6091259a3e5871cbcff851d5', '1903c66c36ae079a32671f18e5e708f7', 31),
('39c6dc4a-d73c-483f-ac64-34e7e3c75bd6', '8a63b5fa202767fe4bc3fedaeb6827dc', 'be668202ab724d80804113b550a150d0', 18),
('479459c7-2c3d-4098-8510-5ebc3f1a859a', '9ef5714276dbcb6039ed25535fcbe30f', 'ec825e704b49c066ffc5a9bce5557f96', 21),
('541315fa-56fc-4e08-a374-b76077639755', 'fda7d80376868734235d02df77584de7', '248f26c6a126b3a2084637d4841438c0', 34),
('5741c973-08f1-4aa1-b3e9-b5de5a95d3d9', '98df3c93cce6faa689ca160829ee4c26', 'e8a53665e850ef8a251e1136bdff2375', 19),
('5ef61369-b4d6-45b1-8716-c475588c61b3', 'aedf65ea9f13ad0987673ba17151623a', '02e5c947542ef24f1205bd7da3a7c968', 29),
('60c6ec81-549e-4c09-a939-d3777f160e64', 'ea06ccb47041324face136145c14aefc', 'cb5714be7632be3e74a0de2dfdac1607', 28),
('673f4686-ba8b-4665-9442-b841db62a807', '5bd5e7c5e509af8c36c53078a60cb484', 'acbe93927fda9a000d472d5584f0ee52', 30),
('72c3a697-fe66-4955-987e-f562f56a30ba', '6d3baf636c8acfc619d9bba906edb027', 'eec1a23663cb2cd146c2ab6a249520e8', 31),
('748dac26-221e-4a0a-8926-8c9d2fcfd853', '71704a46a7860f8efbe49ef67e55a9a0', '09f002e1268755912d8d2339831b6e1d', 28),
('751cb96a-ed52-4045-abd8-92eb9f70c598', '3e933d62beb0d43330a207bf9cb643d8', 'f89a3cb1a8b2b1f26bf448d3f6557531', 28),
('76874a15-bb73-451d-8f4e-abb0687511a6', 'f6a3da21ebe2f53211ee7add85a45664', '3740f2e0ecb64222cc8820bed9cf41da', 36),
('8126cf07-d78a-4430-841b-067c82de0c1d', 'f45955cd84ca0ce4ff87827cf86e7970', '10e90a598a748157bd8e11f027eed42b', 28),
('8cf41504-b925-4816-85b8-2f4bd0d1f359', '5d78c4ff793bbbfa3c23d830c87952ac', '85d7a09f94cb6049d0bbefd120791420', 16),
('9a8d84f4-b42a-44dd-8d50-28691f185177', '03ec86d053ee3c1d2706197e775c6dbe', 'c351a0425b7bc66d9301327c6b3cee38', 41),
('9f83aa94-0fd2-4664-b4fd-cb1b7f7a02ae', 'ba3d34c967d7ef8c348d4ef50c569c3b', '6c50b698580a05c3717843b905721cb7', 34),
('aa60ca78-4ed8-437a-a807-91c71ad7f993', 'e6fb069bf0017d2344f30c9dd60e7183', '1e314ed81f6ace7d51a46d2bd2dab14e', 20),
('aa8fe5cf-7624-4c9f-bc95-a4c422752bc0', 'b68f767207fec6ebf5082749b6e05464', '6b4318de3188153121af689c17a14f4e', 19),
('b1a1d9a7-105d-4686-957d-a47cc95bebf8', '6f7c35deb906b04743accc813033b3af', '05ffea27f39fc0635610a32772ff079d', 19),
('b3f91929-cb3d-41bc-873e-e980ff2b644d', 'ca53ce5761343ad4057feec833d5a50c', 'c2111eb05128c0e7a832411fa5bdc171', 36),
('d2357331-3638-4b7e-8b96-efc2f578d691', 'f639c05b2160efc674b6d3a66e416c27', '7bc1bb0e78bb6d69719539d0dbfc2f7b', 17),
('d553f60d-5569-46fd-aaac-ae35a937abd0', 'd171ff3572b9e26f2c32d5a0e665bcc4', '202880da77ae1306661c9fed4531a95b', 30),
('e3f2c9f9-d479-440a-8d46-da52ed112b67', '032d9359af61f0c4ffd95debb62022ac', '2ce55a2d9de642bec021de91a6b136d7', 41),
('e501625e-c57f-4a25-9294-8a50719b7a3f', '5a6d63cbc10b66cda4a4e13049743fda', '737fe4a68693c5a5896e1fbc4fbc0206', 19),
('eb86caa4-6d81-4096-8040-9f9ffcdbc24f', '27a062526bceb97b936d5409f74a6cff', '5ce004ca38c080ac807465a9c69d79e1', 20);
CREATE TEMP TABLE numeric_mcq_backup ON COMMIT DROP AS SELECT id::text AS id, to_jsonb(resource) AS row_snapshot FROM public."Aura_Resources" resource;
CREATE TEMP TABLE numeric_mcq_plan ON COMMIT DROP AS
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
SELECT original.id::text AS id, original.title, original.envelope AS before_content, final.document AS after_content,
  md5(original.document::text) AS before_hash, md5(final.document::text) AS after_hash,
  (SELECT count(*) FROM changes WHERE changes.id = original.id) AS converted_mcqs,
  (SELECT count(*) FROM inspected WHERE status NOT IN ('convert', 'already_numeric')) AS problems,
  jsonb_typeof(original.envelope) AS storage_shape
FROM decoded original JOIN final_documents final ON final.id = original.id;

DO $review$
DECLARE written integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Aura_Resources' AND column_name = 'content' AND data_type = 'jsonb') THEN
    RAISE EXCEPTION 'Expected verified Aura_Resources.content jsonb column';
  END IF;
  IF (SELECT count(*) FROM numeric_mcq_plan) <> 31 OR (SELECT sum(converted_mcqs) FROM numeric_mcq_plan) <> 818
    OR EXISTS (SELECT 1 FROM numeric_mcq_plan WHERE problems <> 0 OR storage_shape IS DISTINCT FROM 'object')
    OR EXISTS (SELECT 1 FROM numeric_mcq_expected expected FULL JOIN numeric_mcq_plan plan USING (id)
      WHERE expected.id IS NULL OR plan.id IS NULL OR expected.before_hash IS DISTINCT FROM plan.before_hash
        OR expected.after_hash IS DISTINCT FROM plan.after_hash OR expected.converted_mcqs IS DISTINCT FROM plan.converted_mcqs) THEN
    RAISE EXCEPTION 'Stored data no longer matches the reviewed 31-resource/818-MCQ manifest. Run SQL14 again; do not bypass this guard.';
  END IF;
  IF NOT (SELECT apply_changes FROM numeric_mcq_config) THEN RETURN; END IF;
  UPDATE public."Aura_Resources" resource SET content = plan.after_content
  FROM numeric_mcq_plan plan WHERE resource.id::text = plan.id AND resource.content = plan.before_content;
  GET DIAGNOSTICS written = ROW_COUNT;
  IF written <> 31 OR (SELECT count(*) FROM public."Aura_Resources") <> 31
    OR EXISTS (SELECT 1 FROM numeric_mcq_plan plan LEFT JOIN public."Aura_Resources" resource ON resource.id::text = plan.id
      WHERE resource.id IS NULL OR resource.content IS DISTINCT FROM plan.after_content)
    OR EXISTS (SELECT 1 FROM numeric_mcq_backup backup LEFT JOIN public."Aura_Resources" resource ON resource.id::text = backup.id
      WHERE (to_jsonb(resource) - 'content' - 'updated_at') IS DISTINCT FROM (backup.row_snapshot - 'content' - 'updated_at')) THEN
    RAISE EXCEPTION 'Post-update preservation check failed; transaction rolled back';
  END IF;
END;
$review$;

SELECT jsonb_build_object(
  'status', CASE WHEN apply_changes THEN 'APPLIED' ELSE 'PREVIEW_ONLY' END,
  'scope', 'Only reviewed Resource MCQs converted. Personas, generation functions and other tables are not written by this SQL. Existing triggers may have side effects; updated_at changes are allowed.',
  'affected_resources', 31, 'converted_mcqs', 818,
  'application_requires', 'Deploy compatible frontend, export durable backup_rows, and obtain explicit application approval before changing apply_changes from false to true.',
  'backup_rows', (SELECT jsonb_agg(row_snapshot ORDER BY id) FROM numeric_mcq_backup),
  'manifest', (SELECT jsonb_agg(jsonb_build_object('resource_id', id, 'before_hash', before_hash, 'after_hash', after_hash, 'converted_mcqs', converted_mcqs) ORDER BY id) FROM numeric_mcq_plan)
) AS resource_numeric_mcqs_application_review FROM numeric_mcq_config;
COMMIT;
