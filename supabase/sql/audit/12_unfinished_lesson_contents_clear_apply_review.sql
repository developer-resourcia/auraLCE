BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Aura_Lessons'
      AND column_name = 'contents' AND udt_name = 'jsonb'
  ) THEN
    RAISE EXCEPTION 'Expected Aura_Lessons.contents to be jsonb. No changes committed.';
  END IF;
END;
$$;

LOCK TABLE public."Aura_Lessons" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE aura_lesson_clear_snapshot ON COMMIT DROP AS
SELECT id, to_jsonb(lesson) AS before_row
FROM public."Aura_Lessons" lesson;

CREATE TEMP TABLE aura_lesson_clear_plan ON COMMIT DROP AS
WITH targets(lesson_id, expected_title) AS (
  VALUES
    ('82d95046-91b1-42ca-8c1e-b1b5b1d6136c', 'Declarative and Interrogative Sentences'),
    ('bba09e73-febe-456d-87f0-807ba9533829', 'Meaning of History and Historic Events')
)
SELECT lesson.id, lesson.part_title, lesson.contents AS before_contents,
  '{"videos":[],"read":[],"embed":[],"practiceQuestions":[]}'::jsonb AS after_contents,
  to_jsonb(lesson) AS backup_row,
  lesson.part_title = targets.expected_title AS title_matches
FROM public."Aura_Lessons" lesson JOIN targets ON lesson.id::text = targets.lesson_id;

CREATE TEMP TABLE aura_lesson_clear_identity ON COMMIT DROP AS
SELECT md5(COALESCE(jsonb_agg(jsonb_build_object(
  'id', id, 'backup_row', backup_row, 'after', after_contents
) ORDER BY id)::text, '[]')) AS plan_fingerprint
FROM aura_lesson_clear_plan;

DO $$
DECLARE
  updated_rows bigint;
BEGIN
  IF (SELECT count(*) FROM aura_lesson_clear_plan) <> 2
    OR EXISTS (SELECT 1 FROM aura_lesson_clear_plan WHERE title_matches IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'The two reviewed Lessons no longer match. Re-preview; no changes committed.';
  END IF;
  IF (SELECT plan_fingerprint FROM aura_lesson_clear_identity)
    IS DISTINCT FROM '7803ce3e2d22855f5e6acc7208714cd1' THEN
    RAISE EXCEPTION 'Lesson data changed since the reviewed preview. Re-preview; no changes committed.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public."Aura_Lessons"
    WHERE id::text = '878fc09c-485d-4276-ab5e-798f62bfad0a'
      AND md5(contents::text) = 'aef217472c43d9cede014ce799ee7378'
  ) THEN
    RAISE EXCEPTION 'Demo content differs from the reviewed snapshot. Re-preview; no changes committed.';
  END IF;

  UPDATE public."Aura_Lessons" lesson
  SET contents = plan.after_contents
  FROM aura_lesson_clear_plan plan
  WHERE lesson.id = plan.id AND lesson.contents IS NOT DISTINCT FROM plan.before_contents;
  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  IF updated_rows <> 2 THEN
    RAISE EXCEPTION 'Expected exactly two updated Lessons. No changes committed.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM aura_lesson_clear_snapshot snapshot
    FULL JOIN public."Aura_Lessons" lesson ON lesson.id = snapshot.id
    LEFT JOIN aura_lesson_clear_plan plan ON plan.id = snapshot.id
    WHERE snapshot.id IS NULL OR lesson.id IS NULL
      OR to_jsonb(lesson) IS DISTINCT FROM CASE WHEN plan.id IS NOT NULL
        THEN snapshot.before_row || jsonb_build_object('contents', plan.after_contents)
        ELSE snapshot.before_row END
  ) THEN
    RAISE EXCEPTION 'Unexpected Lesson row or field changes (possibly from a trigger). No changes committed.';
  END IF;
END;
$$;

SELECT jsonb_build_object(
  'status', 'APPLIED',
  'affected_lessons', (SELECT count(*) FROM aura_lesson_clear_plan),
  'plan_fingerprint', (SELECT plan_fingerprint FROM aura_lesson_clear_identity),
  'all_lesson_rows_and_other_fields_preserved', true,
  'demo_contents_hash', (SELECT md5(contents::text) FROM public."Aura_Lessons"
    WHERE id::text = '878fc09c-485d-4276-ab5e-798f62bfad0a'),
  'scope', 'Only the two reviewed Lesson contents fields reset. No Lesson rows deleted. Other Lessons and their fields verified unchanged. Present/Segments, Resources and personas are not written by this SQL; existing triggers may affect other tables. User explicitly waived a durable backup.'
) AS unfinished_lesson_clear_application;

COMMIT;
