BEGIN TRANSACTION READ ONLY;

WITH expected(resource_id, content_hash) AS (
  VALUES
    ('113c6752-994f-4a2e-a33c-26df12b437e9', 'e935073ab5660ae110af552e66b90961'),
    ('122f4a13-ae6e-4d38-b5dc-f256c4bfb09e', 'f0b2599e5d8934b48015f7e766b2e800'),
    ('1b72711b-4065-4cb7-8ea8-0fbd3d6a9b53', '54871c3ec0596e13555098c9f8cdea69'),
    ('1ea72db6-d8e0-488a-9626-a9c90108a8eb', '5460e917d40e0911e62a64d1dda85fe1'),
    ('2b1b3e41-1ffc-41e8-9c85-01e7860a2782', '8e2fa496433e2e9b7f8456a875475f0c'),
    ('30a5b518-a932-479e-bdc2-fe743dfd119f', '3837a27124e973ac63120f7c7b37b35f'),
    ('39c6dc4a-d73c-483f-ac64-34e7e3c75bd6', '8a63b5fa202767fe4bc3fedaeb6827dc'),
    ('479459c7-2c3d-4098-8510-5ebc3f1a859a', 'b915abfdb8566e1c1ec78501a3d686bc'),
    ('541315fa-56fc-4e08-a374-b76077639755', 'fda7d80376868734235d02df77584de7'),
    ('5741c973-08f1-4aa1-b3e9-b5de5a95d3d9', '98df3c93cce6faa689ca160829ee4c26'),
    ('5ef61369-b4d6-45b1-8716-c475588c61b3', 'aedf65ea9f13ad0987673ba17151623a'),
    ('60c6ec81-549e-4c09-a939-d3777f160e64', 'ea06ccb47041324face136145c14aefc'),
    ('673f4686-ba8b-4665-9442-b841db62a807', '5bd5e7c5e509af8c36c53078a60cb484'),
    ('72c3a697-fe66-4955-987e-f562f56a30ba', '6d3baf636c8acfc619d9bba906edb027'),
    ('748dac26-221e-4a0a-8926-8c9d2fcfd853', '71704a46a7860f8efbe49ef67e55a9a0'),
    ('751cb96a-ed52-4045-abd8-92eb9f70c598', '3e933d62beb0d43330a207bf9cb643d8'),
    ('76874a15-bb73-451d-8f4e-abb0687511a6', 'f6a3da21ebe2f53211ee7add85a45664'),
    ('8126cf07-d78a-4430-841b-067c82de0c1d', 'f45955cd84ca0ce4ff87827cf86e7970'),
    ('8cf41504-b925-4816-85b8-2f4bd0d1f359', '5d78c4ff793bbbfa3c23d830c87952ac'),
    ('9a8d84f4-b42a-44dd-8d50-28691f185177', '03ec86d053ee3c1d2706197e775c6dbe'),
    ('9f83aa94-0fd2-4664-b4fd-cb1b7f7a02ae', 'ba3d34c967d7ef8c348d4ef50c569c3b'),
    ('aa60ca78-4ed8-437a-a807-91c71ad7f993', 'e6fb069bf0017d2344f30c9dd60e7183'),
    ('aa8fe5cf-7624-4c9f-bc95-a4c422752bc0', 'b68f767207fec6ebf5082749b6e05464'),
    ('b1a1d9a7-105d-4686-957d-a47cc95bebf8', '6f7c35deb906b04743accc813033b3af'),
    ('b3f91929-cb3d-41bc-873e-e980ff2b644d', 'ca53ce5761343ad4057feec833d5a50c'),
    ('d2357331-3638-4b7e-8b96-efc2f578d691', 'f639c05b2160efc674b6d3a66e416c27'),
    ('d553f60d-5569-46fd-aaac-ae35a937abd0', 'd171ff3572b9e26f2c32d5a0e665bcc4'),
    ('e3f2c9f9-d479-440a-8d46-da52ed112b67', '032d9359af61f0c4ffd95debb62022ac'),
    ('e501625e-c57f-4a25-9294-8a50719b7a3f', '5a6d63cbc10b66cda4a4e13049743fda'),
    ('eb86caa4-6d81-4096-8040-9f9ffcdbc24f', '27a062526bceb97b936d5409f74a6cff')
), source AS (
  SELECT id, title, content AS document FROM public."Aura_Resources"
), owners AS (
  SELECT resource.id, section.name AS section_name, section.value AS owner
  FROM source resource
  CROSS JOIN LATERAL (VALUES
    ('overview', resource.document -> 'overview'),
    ('objectives', resource.document -> 'objectives'),
    ('introduction', resource.document -> 'introduction'),
    ('key_words', resource.document -> 'key_words')
  ) section(name, value)
  WHERE jsonb_typeof(resource.document) = 'object' AND section.value IS NOT NULL
  UNION ALL
  SELECT resource.id, 'step_by_step_understanding', topic.value
  FROM source resource
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(resource.document -> 'step_by_step_understanding') = 'array'
      THEN resource.document -> 'step_by_step_understanding' ELSE '[]'::jsonb END
  ) topic(value)
), fields AS (
  SELECT owners.*,
    CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ? 'questions' ELSE false END AS has_old_key,
    CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ? 'mcqs' ELSE false END AS has_mcqs,
    CASE WHEN jsonb_typeof(owner -> 'mcqs') = 'array'
      THEN jsonb_array_length(owner -> 'mcqs') ELSE 0 END AS question_count,
    (section_name = 'step_by_step_understanding' AND jsonb_typeof(owner) IS DISTINCT FROM 'object')
    OR EXISTS (
      SELECT 1 FROM jsonb_object_keys(CASE WHEN jsonb_typeof(owner) = 'object' THEN owner ELSE '{}'::jsonb END) field(key)
      WHERE lower(field.key) IN ('questions', 'mcqs', 'question') AND field.key <> 'mcqs'
    ) OR (jsonb_typeof(owner) = 'object' AND owner ? 'mcqs'
      AND (jsonb_typeof(owner -> 'mcqs') IS DISTINCT FROM 'array' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(owner -> 'mcqs') = 'array' THEN owner -> 'mcqs' ELSE '[]'::jsonb END
        ) item(value) WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
      ))) AS malformed
  FROM owners
), hashes AS (
  SELECT expected.resource_id, source.title, expected.content_hash AS expected_hash,
    md5(source.document::text) AS actual_hash,
    source.id IS NOT NULL AND md5(source.document::text) = expected.content_hash AS matches
  FROM expected LEFT JOIN source ON source.id::text = expected.resource_id
), checks AS (
  SELECT
    (SELECT count(*) FROM source) = 31 AS expected_resource_count,
    NOT EXISTS (SELECT 1 FROM source WHERE jsonb_typeof(document) IS DISTINCT FROM 'object'
      OR (document ? 'step_by_step_understanding'
        AND jsonb_typeof(document -> 'step_by_step_understanding') IS DISTINCT FROM 'array')) AS document_shapes_clear,
    NOT EXISTS (SELECT 1 FROM fields WHERE has_old_key) AS old_checkpoint_keys_absent,
    NOT EXISTS (SELECT 1 FROM fields WHERE malformed) AS checkpoint_shapes_and_casing_clear,
    (SELECT count(*) FROM fields WHERE has_mcqs) = 147 AS expected_checkpoint_list_count,
    (SELECT sum(question_count) FROM fields) = 411 AS expected_checkpoint_question_count,
    NOT EXISTS (SELECT 1 FROM hashes WHERE NOT matches) AS all_30_documents_match_reviewed_after_hashes
)
SELECT jsonb_build_object(
  'mode', 'Read-only post-application verification. No data changed.',
  'status', CASE WHEN expected_resource_count AND document_shapes_clear AND old_checkpoint_keys_absent
    AND checkpoint_shapes_and_casing_clear AND expected_checkpoint_list_count
    AND expected_checkpoint_question_count AND all_30_documents_match_reviewed_after_hashes
    THEN 'POST_APPLY_VERIFIED' ELSE 'STOP_REVIEW_REQUIRED' END,
  'checks', to_jsonb(checks),
  'resources_total', (SELECT count(*) FROM source),
  'old_checkpoint_lists', (SELECT count(*) FROM fields WHERE has_old_key),
  'mcqs_checkpoint_lists', (SELECT count(*) FROM fields WHERE has_mcqs),
  'checkpoint_questions', (SELECT sum(question_count) FROM fields),
  'matching_reviewed_documents', (SELECT count(*) FROM hashes WHERE matches),
  'hash_mismatches', COALESCE((SELECT jsonb_agg(to_jsonb(hashes) ORDER BY resource_id) FROM hashes WHERE NOT matches), '[]'::jsonb),
  'scope', 'Only direct Resource checkpoint owners are inventoried. Full content hashes validate all fields within the 30 migrated documents against the reviewed preview. Personas, history and the remaining Resource are not hash-verified.'
) AS checkpoint_post_apply_verification
FROM checks;

COMMIT;
