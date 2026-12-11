BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TEMP TABLE aura_stepwise_rename_approval (apply_changes boolean NOT NULL) ON COMMIT DROP;
INSERT INTO aura_stepwise_rename_approval VALUES (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Aura_Resources'
      AND column_name = 'content' AND udt_name = 'jsonb'
  ) THEN
    RAISE EXCEPTION 'Expected public.Aura_Resources.content to be jsonb. Share its column report before proceeding.';
  END IF;
END;
$$;

LOCK TABLE public."Aura_Resources" IN SHARE ROW EXCLUSIVE MODE;

CREATE FUNCTION pg_temp.aura_stepwise_rename(document jsonb, node_kind text, resource_id text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  output_document jsonb := document;
  mapping record;
  topic record;
  examples jsonb;
  next_examples jsonb;
  next_steps jsonb;
BEGIN
  IF jsonb_typeof(document) IS DISTINCT FROM 'object' THEN
    RETURN document;
  END IF;

  IF node_kind = 'step' THEN
    FOR mapping IN SELECT * FROM (VALUES
      ('description', 'understand_this'), ('explanation', 'follow_this'),
      ('emphasis', 'know_this'), ('warning', 'remember_this')
    ) names(old_key, new_key)
    LOOP
      IF output_document ? mapping.old_key THEN
        IF output_document ? mapping.new_key
          AND (output_document -> mapping.old_key) IS DISTINCT FROM (output_document -> mapping.new_key) THEN
          RAISE EXCEPTION 'Resource %, step %: conflicting keys % and %. No changes committed.',
            resource_id, document ->> 'step_number', mapping.old_key, mapping.new_key;
        END IF;
        output_document := (output_document - mapping.old_key)
          || jsonb_build_object(mapping.new_key, output_document -> mapping.old_key);
      END IF;
    END LOOP;
    RETURN output_document;
  END IF;

  IF node_kind = 'example' THEN
    IF jsonb_typeof(document -> 'steps') IS DISTINCT FROM 'array' THEN
      RETURN document;
    END IF;
    SELECT COALESCE(jsonb_agg(pg_temp.aura_stepwise_rename(entry.value, 'step', resource_id)
      ORDER BY entry.ordinality), '[]'::jsonb)
    INTO next_steps
    FROM jsonb_array_elements(document -> 'steps') WITH ORDINALITY entry(value, ordinality);
    RETURN jsonb_set(document, '{steps}', next_steps, false);
  END IF;

  IF node_kind IS DISTINCT FROM 'resource' THEN
    RAISE EXCEPTION 'Unsupported rename node kind: %', node_kind;
  END IF;
  IF jsonb_typeof(document -> 'step_by_step_understanding') IS DISTINCT FROM 'array' THEN
    RETURN document;
  END IF;

  FOR topic IN SELECT value, ordinality
    FROM jsonb_array_elements(document -> 'step_by_step_understanding') WITH ORDINALITY
  LOOP
    IF jsonb_typeof(topic.value) IS DISTINCT FROM 'object' THEN
      CONTINUE;
    END IF;
    examples := topic.value -> 'example';
    IF jsonb_typeof(examples) = 'array' THEN
      SELECT COALESCE(jsonb_agg(pg_temp.aura_stepwise_rename(entry.value, 'example', resource_id)
        ORDER BY entry.ordinality), '[]'::jsonb)
      INTO next_examples
      FROM jsonb_array_elements(examples) WITH ORDINALITY entry(value, ordinality);
    ELSIF jsonb_typeof(examples) = 'object' THEN
      next_examples := pg_temp.aura_stepwise_rename(examples, 'example', resource_id);
    ELSE
      CONTINUE;
    END IF;
    output_document := jsonb_set(output_document,
      ARRAY['step_by_step_understanding', (topic.ordinality - 1)::text, 'example'], next_examples, false);
  END LOOP;
  RETURN output_document;
END;
$$;

CREATE TEMP TABLE aura_stepwise_rename_plan ON COMMIT DROP AS
SELECT resource.id, resource.title, resource.content AS before_content,
  pg_temp.aura_stepwise_rename(resource.content, 'resource', resource.id::text) AS after_content,
  to_jsonb(resource) AS backup_row
FROM public."Aura_Resources" resource;

DELETE FROM aura_stepwise_rename_plan WHERE before_content IS NOT DISTINCT FROM after_content;

DO $$
DECLARE
  updated_rows bigint;
BEGIN
  IF NOT (SELECT apply_changes FROM aura_stepwise_rename_approval) THEN
    RAISE NOTICE 'PREVIEW ONLY: no Resource rows updated. Export Aura_Resources, review the plan, then change the approval value from false to true to apply.';
    RETURN;
  END IF;

  UPDATE public."Aura_Resources" resource
  SET content = plan.after_content
  FROM aura_stepwise_rename_plan plan
  WHERE resource.id = plan.id
    AND resource.content IS NOT DISTINCT FROM plan.before_content;

  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  IF updated_rows <> (SELECT count(*) FROM aura_stepwise_rename_plan) THEN
    RAISE EXCEPTION 'Updated row count does not match the plan. Transaction must be rolled back.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM aura_stepwise_rename_plan plan
    LEFT JOIN public."Aura_Resources" resource ON resource.id = plan.id
    WHERE resource.id IS NULL OR resource.content IS DISTINCT FROM plan.after_content
  ) THEN
    RAISE EXCEPTION 'Post-update content differs from the reviewed transformation. Transaction must be rolled back.';
  END IF;
  RAISE NOTICE 'Renamed keys in % Resource rows.', updated_rows;
END;
$$;

SELECT CASE WHEN approval.apply_changes THEN 'APPLIED' ELSE 'PREVIEW_ONLY' END AS status,
  (SELECT count(*) FROM aura_stepwise_rename_plan) AS affected_resources,
  'Only worked-example step keys in Aura_Resources.content; personas and history unchanged' AS scope,
  COALESCE((SELECT jsonb_agg(backup_row ORDER BY id) FROM aura_stepwise_rename_plan), '[]'::jsonb) AS backup_rows,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'resource_id', id, 'title', title, 'before', before_content, 'after', after_content
  ) ORDER BY id) FROM aura_stepwise_rename_plan), '[]'::jsonb) AS changes
FROM aura_stepwise_rename_approval approval;

DROP FUNCTION pg_temp.aura_stepwise_rename(jsonb, text, text);

COMMIT;
