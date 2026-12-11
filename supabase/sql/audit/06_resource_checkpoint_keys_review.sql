BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TEMP TABLE aura_checkpoint_approval (
  apply_changes boolean NOT NULL,
  reviewed_plan_fingerprint text
) ON COMMIT DROP;
INSERT INTO aura_checkpoint_approval VALUES (true, 'f652badcac9d313188b5a3fb27c2eed6');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Aura_Resources'
      AND column_name = 'content' AND udt_name = 'jsonb'
  ) THEN
    RAISE EXCEPTION 'Expected public.Aura_Resources.content to be jsonb. Share column details before proceeding.';
  END IF;
END;
$$;

LOCK TABLE public."Aura_Resources" IN SHARE ROW EXCLUSIVE MODE;

CREATE FUNCTION pg_temp.aura_checkpoint_owner(owner jsonb, resource_id text, owner_path text[])
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  field_name text;
  selected_questions jsonb;
BEGIN
  IF jsonb_typeof(owner) IS DISTINCT FROM 'object' THEN
    RETURN owner;
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(owner) field(name)
    WHERE lower(field.name) IN ('questions', 'mcqs', 'question')
      AND field.name NOT IN ('questions', 'mcqs')
  ) THEN
    RAISE EXCEPTION 'Resource %, path %: unexpected checkpoint key. Review it first.', resource_id, owner_path;
  END IF;
  FOREACH field_name IN ARRAY ARRAY['questions', 'mcqs'] LOOP
    IF owner ? field_name THEN
      IF jsonb_typeof(owner -> field_name) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Resource %, path %: % must be a list.', resource_id, owner_path, field_name;
      END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(owner -> field_name) item(value)
        WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
      ) THEN
        RAISE EXCEPTION 'Resource %, path %: % contains a non-object question.', resource_id, owner_path, field_name;
      END IF;
    END IF;
  END LOOP;
  IF NOT (owner ? 'questions') THEN
    RETURN owner;
  END IF;
  selected_questions := owner -> 'questions';
  IF owner ? 'mcqs' THEN
    IF jsonb_array_length(owner -> 'mcqs') > 0
      AND jsonb_array_length(selected_questions) > 0
      AND (owner -> 'mcqs') IS DISTINCT FROM selected_questions THEN
      RAISE EXCEPTION 'Resource %, path %: different populated questions/mcqs lists. No changes committed.', resource_id, owner_path;
    END IF;
    IF jsonb_array_length(owner -> 'mcqs') > 0 THEN
      selected_questions := owner -> 'mcqs';
    END IF;
  END IF;
  RETURN (owner - 'questions') || jsonb_build_object('mcqs', selected_questions);
END;
$$;

CREATE FUNCTION pg_temp.aura_checkpoint_document(document jsonb, resource_id text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  output_document jsonb := document;
  section_name text;
  topic record;
BEGIN
  IF jsonb_typeof(document) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Resource % has non-object content. Reverify storage before proceeding.', resource_id;
  END IF;
  FOREACH section_name IN ARRAY ARRAY['overview', 'objectives', 'introduction', 'key_words'] LOOP
    IF document ? section_name THEN
      output_document := jsonb_set(output_document, ARRAY[section_name],
        pg_temp.aura_checkpoint_owner(document -> section_name, resource_id, ARRAY[section_name]), false);
    END IF;
  END LOOP;
  IF document ? 'step_by_step_understanding' THEN
    IF jsonb_typeof(document -> 'step_by_step_understanding') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Resource %: step_by_step_understanding must be a list.', resource_id;
    END IF;
    FOR topic IN SELECT value, ordinality
      FROM jsonb_array_elements(document -> 'step_by_step_understanding') WITH ORDINALITY
    LOOP
      IF jsonb_typeof(topic.value) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Resource %, topic %: expected an object.', resource_id, topic.ordinality;
      END IF;
      output_document := jsonb_set(output_document,
        ARRAY['step_by_step_understanding', (topic.ordinality - 1)::text],
        pg_temp.aura_checkpoint_owner(topic.value, resource_id,
          ARRAY['step_by_step_understanding', (topic.ordinality - 1)::text]), false);
    END LOOP;
  END IF;
  RETURN output_document;
END;
$$;

CREATE TEMP TABLE aura_checkpoint_plan ON COMMIT DROP AS
SELECT resource.id, resource.title, resource.content AS before_content,
  pg_temp.aura_checkpoint_document(resource.content, resource.id::text) AS after_content,
  to_jsonb(resource) AS backup_row
FROM public."Aura_Resources" resource;

DELETE FROM aura_checkpoint_plan WHERE before_content IS NOT DISTINCT FROM after_content;

CREATE TEMP TABLE aura_checkpoint_plan_identity ON COMMIT DROP AS
SELECT md5(COALESCE(jsonb_agg(jsonb_build_object(
  'id', id, 'backup_row', backup_row, 'after', after_content
) ORDER BY id)::text, '[]')) AS plan_fingerprint
FROM aura_checkpoint_plan;

DO $$
DECLARE
  updated_rows bigint;
  fingerprint text;
BEGIN
  IF NOT (SELECT apply_changes FROM aura_checkpoint_approval) THEN
    RAISE NOTICE 'PREVIEW ONLY: no Resource rows updated. Export a durable backup and review complete before/after documents. Application requires separate approval and the reviewed plan fingerprint.';
    RETURN;
  END IF;
  SELECT plan_fingerprint INTO fingerprint FROM aura_checkpoint_plan_identity;
  IF (SELECT reviewed_plan_fingerprint FROM aura_checkpoint_approval) IS DISTINCT FROM fingerprint THEN
    RAISE EXCEPTION 'Plan fingerprint missing or different from the reviewed preview. Re-preview; no changes committed.';
  END IF;
  UPDATE public."Aura_Resources" resource
  SET content = plan.after_content
  FROM aura_checkpoint_plan plan
  WHERE resource.id = plan.id AND resource.content IS NOT DISTINCT FROM plan.before_content;
  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  IF updated_rows <> (SELECT count(*) FROM aura_checkpoint_plan) THEN
    RAISE EXCEPTION 'Updated row count differs from the plan. Transaction must be rolled back.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM aura_checkpoint_plan plan
    LEFT JOIN public."Aura_Resources" resource ON resource.id = plan.id
    WHERE resource.id IS NULL OR resource.content IS DISTINCT FROM plan.after_content
  ) THEN
    RAISE EXCEPTION 'Saved content differs from the scoped transformation. Transaction must be rolled back.';
  END IF;
END;
$$;

SELECT CASE WHEN approval.apply_changes THEN 'APPLIED' ELSE 'PREVIEW_ONLY' END AS status,
  'Only direct Resource section checkpoint questions -> mcqs. Exercise, Assignment, example internals, Guided Practice, personas and history are unchanged by this SQL; existing database triggers may have their own side effects.' AS scope,
  (SELECT count(*) FROM aura_checkpoint_plan) AS affected_resources,
  (SELECT plan_fingerprint FROM aura_checkpoint_plan_identity) AS plan_fingerprint,
  COALESCE((SELECT jsonb_agg(backup_row ORDER BY id) FROM aura_checkpoint_plan), '[]'::jsonb) AS backup_rows,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', id, 'title', title, 'before', before_content, 'after', after_content
  ) ORDER BY id) FROM aura_checkpoint_plan), '[]'::jsonb) AS changes
FROM aura_checkpoint_approval approval;

DROP FUNCTION pg_temp.aura_checkpoint_document(jsonb, text);
DROP FUNCTION pg_temp.aura_checkpoint_owner(jsonb, text, text[]);

COMMIT;
