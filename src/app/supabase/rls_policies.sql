-- =============================================================================
-- AuraOCE / AuraTutsOnline — Comprehensive RLS Policies
-- =============================================================================
-- Run this entire file in the Supabase SQL Editor (once).
-- Safe to re-run: all policies are dropped and recreated.
--
-- Access model
-- ─────────────────────────────────────────────────────────────────────────────
-- TEACHERS  : Supabase auth users whose id exists in Aura_Teachers.
--             A teacher can access a subject when that subject's id appears
--             in Aura_Teachers.subjects (jsonb array).
--             Content (units → chapters → lessons/resources/practice/quizzes/
--             tasks) is accessible when the root subject is accessible.
--
-- STUDENTS  : Supabase auth users whose id exists in Students.
--             A student can access a subject when their id appears in
--             Aura_Subjects.student_access (jsonb array).
--             Students read/write only their own progress rows.
--
-- SERVICE ROLE : bypasses RLS entirely — used by edge functions and the
--                admin app. No policy needed.
-- =============================================================================


-- =============================================================================
-- SECTION 0 — Drop ALL existing policies on every affected table
-- =============================================================================
-- The targeted DROP POLICY IF EXISTS calls below only remove policies we
-- named ourselves.  Any pre-existing policy (from the admin app, a previous
-- migration, or the table rename) is left behind and can cause 42P17
-- recursion.  This block nukes every policy on every table first so we start
-- from a clean slate.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM   pg_policies
    WHERE  schemaname = 'public'
      AND  tablename IN (
             'Aura_Teachers',  'Aura_Subjects',   'Aura_Classes',
             'Aura_Units',     'Aura_Chapters',   'Aura_Lessons',
             'Aura_Resources', 'Aura_Practice',   'Aura_Quizzes',
             'Aura_Tasks',     'Class_Schedule',  'Students',
             'Published_Lessons', 'Published_Resources', 'Published_Practice',
             'Lesson_Progress',   'Practice_Progress',   'Resource_Progress',
             'Quiz_Progress',     'Progress_Time',        'Subject_Leaderboard'
           )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      r.policyname, r.schemaname, r.tablename
    );
  END LOOP;
END $$;


-- =============================================================================
-- SECTION 0b — Helper functions
-- =============================================================================

-- True when the calling user has a row in Aura_Teachers.
-- SET row_security = off ensures internal queries bypass RLS and cannot
-- trigger a recursive policy evaluation chain.
CREATE OR REPLACE FUNCTION is_aura_teacher()
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public
  SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "Aura_Teachers" WHERE id = auth.uid()
  );
$$;

-- True when the calling teacher's subjects array contains the given subject id.
CREATE OR REPLACE FUNCTION teacher_owns_subject(p_subject_id uuid)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public
  SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM   "Aura_Teachers"
    WHERE  id = auth.uid()
      AND  subjects @> jsonb_build_array(p_subject_id::text)
  );
$$;

-- True when the calling student's id appears in a subject's student_access array.
CREATE OR REPLACE FUNCTION student_enrolled_in_subject(p_subject_id uuid)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public
  SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM   "Aura_Subjects"
    WHERE  id = p_subject_id
      AND  student_access @> jsonb_build_array(auth.uid()::text)
  );
$$;

-- Returns the subject_id that owns a given chapter (via unit → subject chain).
CREATE OR REPLACE FUNCTION chapter_subject_id(p_chapter_id uuid)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public
  SET row_security = off
AS $$
  SELECT s.id
  FROM   "Aura_Chapters"  c
  JOIN   "Aura_Units"     u ON u.id = c.unit_id
  JOIN   "Aura_Subjects"  s ON s.id = u.subject_id
  WHERE  c.id = p_chapter_id
  LIMIT  1;
$$;


-- =============================================================================
-- SECTION 1 — Aura_Teachers
-- =============================================================================

ALTER TABLE "Aura_Teachers" ENABLE ROW LEVEL SECURITY;


-- A teacher can read their own profile row.
CREATE POLICY "aura_teachers_select_own"
  ON "Aura_Teachers" FOR SELECT
  USING (id = auth.uid());

-- A teacher can update their own profile (contact info, address, etc.).
-- Sensitive columns (login_email, status, must_change_password) are managed
-- by the admin app via service role — teachers cannot freely overwrite them
-- here, but the UPDATE policy must still allow the row to be touched.
-- Column-level restrictions are enforced by the app layer.
CREATE POLICY "aura_teachers_update_own"
  ON "Aura_Teachers" FOR UPDATE
  USING (id = auth.uid());


-- =============================================================================
-- SECTION 2 — Aura_Subjects
-- =============================================================================

ALTER TABLE "Aura_Subjects" ENABLE ROW LEVEL SECURITY;


-- Teachers see subjects listed in their own subjects array.
CREATE POLICY "aura_subjects_teacher_select"
  ON "Aura_Subjects" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Teachers"
      WHERE  id = auth.uid()
        AND  subjects @> jsonb_build_array("Aura_Subjects".id::text)
    )
  );

-- Students see subjects they are enrolled in.
CREATE POLICY "aura_subjects_student_select"
  ON "Aura_Subjects" FOR SELECT
  USING (
    student_access @> jsonb_build_array(auth.uid()::text)
  );


-- =============================================================================
-- SECTION 3 — Aura_Classes
-- =============================================================================
-- Aura_Classes has no subject_id. The relation is:
--   Aura_Subjects.class_id → Aura_Classes.id
-- So we look up which subjects reference this class row.

ALTER TABLE "Aura_Classes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_classes_teacher_select"
  ON "Aura_Classes" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Subjects" s
      WHERE  s.class_id = "Aura_Classes".id
        AND  teacher_owns_subject(s.id)
    )
  );

CREATE POLICY "aura_classes_student_select"
  ON "Aura_Classes" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Subjects" s
      WHERE  s.class_id = "Aura_Classes".id
        AND  student_enrolled_in_subject(s.id)
    )
  );


-- =============================================================================
-- SECTION 4 — Aura_Units
-- =============================================================================

ALTER TABLE "Aura_Units" ENABLE ROW LEVEL SECURITY;


-- Teachers have full CRUD on units within their subjects.
CREATE POLICY "aura_units_teacher_all"
  ON "Aura_Units" FOR ALL
  USING (teacher_owns_subject(subject_id))
  WITH CHECK (teacher_owns_subject(subject_id));

-- Students can read units in subjects they are enrolled in.
CREATE POLICY "aura_units_student_select"
  ON "Aura_Units" FOR SELECT
  USING (student_enrolled_in_subject(subject_id));


-- =============================================================================
-- SECTION 5 — Aura_Chapters
-- =============================================================================

ALTER TABLE "Aura_Chapters" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_chapters_teacher_all"
  ON "Aura_Chapters" FOR ALL
  USING (
    teacher_owns_subject(
      (SELECT subject_id FROM "Aura_Units" WHERE id = unit_id LIMIT 1)
    )
  )
  WITH CHECK (
    teacher_owns_subject(
      (SELECT subject_id FROM "Aura_Units" WHERE id = unit_id LIMIT 1)
    )
  );

CREATE POLICY "aura_chapters_student_select"
  ON "Aura_Chapters" FOR SELECT
  USING (
    student_enrolled_in_subject(
      (SELECT subject_id FROM "Aura_Units" WHERE id = unit_id LIMIT 1)
    )
  );


-- =============================================================================
-- SECTION 6 — Aura_Lessons
-- =============================================================================

ALTER TABLE "Aura_Lessons" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_lessons_teacher_all"
  ON "Aura_Lessons" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

CREATE POLICY "aura_lessons_student_select"
  ON "Aura_Lessons" FOR SELECT
  USING (student_enrolled_in_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 7 — Aura_Resources
-- =============================================================================

ALTER TABLE "Aura_Resources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_resources_teacher_all"
  ON "Aura_Resources" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

CREATE POLICY "aura_resources_student_select"
  ON "Aura_Resources" FOR SELECT
  USING (student_enrolled_in_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 8 — Aura_Practice
-- =============================================================================

ALTER TABLE "Aura_Practice" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_practice_teacher_all"
  ON "Aura_Practice" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

CREATE POLICY "aura_practice_student_select"
  ON "Aura_Practice" FOR SELECT
  USING (student_enrolled_in_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 9 — Aura_Quizzes
-- =============================================================================

ALTER TABLE "Aura_Quizzes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_quizzes_teacher_all"
  ON "Aura_Quizzes" FOR ALL
  USING    (teacher_owns_subject(subject_id))
  WITH CHECK (teacher_owns_subject(subject_id));

-- Students can read published quizzes in their enrolled subjects.
CREATE POLICY "aura_quizzes_student_select"
  ON "Aura_Quizzes" FOR SELECT
  USING (
    status = 'Published'
    AND student_enrolled_in_subject(subject_id)
  );


-- =============================================================================
-- SECTION 10 — Aura_Tasks
-- =============================================================================

ALTER TABLE "Aura_Tasks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "aura_tasks_teacher_all"
  ON "Aura_Tasks" FOR ALL
  USING    (teacher_owns_subject(subject_id))
  WITH CHECK (teacher_owns_subject(subject_id));

-- Students can read published/ongoing tasks for their enrolled subjects.
CREATE POLICY "aura_tasks_student_select"
  ON "Aura_Tasks" FOR SELECT
  USING (
    status IN ('Published', 'Ongoing')
    AND student_enrolled_in_subject(subject_id)
  );


-- =============================================================================
-- SECTION 11 — Class_Schedule  (shared table, not renamed)
-- =============================================================================

ALTER TABLE "Class_Schedule" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "class_schedule_teacher_all"
  ON "Class_Schedule" FOR ALL
  USING    (teacher_owns_subject(subject_id))
  WITH CHECK (teacher_owns_subject(subject_id));

CREATE POLICY "class_schedule_student_select"
  ON "Class_Schedule" FOR SELECT
  USING (student_enrolled_in_subject(subject_id));


-- =============================================================================
-- SECTION 12 — Students  (shared table, not renamed)
-- =============================================================================

ALTER TABLE "Students" ENABLE ROW LEVEL SECURITY;


-- Students can always read their own profile.
CREATE POLICY "students_self_select"
  ON "Students" FOR SELECT
  USING (id = auth.uid());

-- Teachers can read profiles of students enrolled in any of their subjects.
CREATE POLICY "students_teacher_select_enrolled"
  ON "Students" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Subjects" s
      WHERE  s.student_access @> jsonb_build_array("Students".id::text)
        AND  teacher_owns_subject(s.id)
    )
  );


-- =============================================================================
-- SECTION 13 — Published_Lessons  (shared table)
-- =============================================================================

ALTER TABLE "Published_Lessons" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "published_lessons_teacher_all"
  ON "Published_Lessons" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

-- Students can read published lesson records for their enrolled subjects.
CREATE POLICY "published_lessons_student_select"
  ON "Published_Lessons" FOR SELECT
  USING (
    status = 'Published'
    AND student_enrolled_in_subject(chapter_subject_id(chapter_id))
  );


-- =============================================================================
-- SECTION 14 — Published_Resources  (shared table)
-- =============================================================================

ALTER TABLE "Published_Resources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "published_resources_teacher_all"
  ON "Published_Resources" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

CREATE POLICY "published_resources_student_select"
  ON "Published_Resources" FOR SELECT
  USING (
    status = 'Published'
    AND student_enrolled_in_subject(chapter_subject_id(chapter_id))
  );


-- =============================================================================
-- SECTION 15 — Published_Practice  (shared table)
-- =============================================================================

ALTER TABLE "Published_Practice" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "published_practice_teacher_all"
  ON "Published_Practice" FOR ALL
  USING    (teacher_owns_subject(chapter_subject_id(chapter_id)))
  WITH CHECK (teacher_owns_subject(chapter_subject_id(chapter_id)));

CREATE POLICY "published_practice_student_select"
  ON "Published_Practice" FOR SELECT
  USING (
    status = 'Published'
    AND student_enrolled_in_subject(chapter_subject_id(chapter_id))
  );


-- =============================================================================
-- SECTION 16 — Lesson_Progress  (shared table)
-- =============================================================================

ALTER TABLE "Lesson_Progress" ENABLE ROW LEVEL SECURITY;


-- Students read and write only their own progress rows.
CREATE POLICY "lesson_progress_student_own"
  ON "Lesson_Progress" FOR ALL
  USING    (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Teachers can read progress of students in their subjects.
CREATE POLICY "lesson_progress_teacher_select"
  ON "Lesson_Progress" FOR SELECT
  USING (teacher_owns_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 17 — Practice_Progress  (shared table)
-- =============================================================================

ALTER TABLE "Practice_Progress" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "practice_progress_student_own"
  ON "Practice_Progress" FOR ALL
  USING    (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "practice_progress_teacher_select"
  ON "Practice_Progress" FOR SELECT
  USING (teacher_owns_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 18 — Resource_Progress  (shared table)
-- =============================================================================

ALTER TABLE "Resource_Progress" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "resource_progress_student_own"
  ON "Resource_Progress" FOR ALL
  USING    (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "resource_progress_teacher_select"
  ON "Resource_Progress" FOR SELECT
  USING (teacher_owns_subject(chapter_subject_id(chapter_id)));


-- =============================================================================
-- SECTION 19 — Quiz_Progress  (shared table)
-- =============================================================================

ALTER TABLE "Quiz_Progress" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "quiz_progress_student_own"
  ON "Quiz_Progress" FOR ALL
  USING    (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Teachers see quiz results for quizzes in their subjects.
CREATE POLICY "quiz_progress_teacher_select"
  ON "Quiz_Progress" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Quizzes" q
      WHERE  q.id = quiz_id
        AND  teacher_owns_subject(q.subject_id)
    )
  );


-- =============================================================================
-- SECTION 20 — Progress_Time  (shared table)
-- =============================================================================

ALTER TABLE "Progress_Time" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "progress_time_student_own"
  ON "Progress_Time" FOR ALL
  USING    (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Teachers see time data for students enrolled in their subjects.
CREATE POLICY "progress_time_teacher_select"
  ON "Progress_Time" FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM   "Aura_Subjects" s
      WHERE  s.student_access @> jsonb_build_array("Progress_Time".user_id::text)
        AND  teacher_owns_subject(s.id)
    )
  );


-- =============================================================================
-- SECTION 21 — Subject_Leaderboard  (shared table)
-- =============================================================================

ALTER TABLE "Subject_Leaderboard" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "subject_leaderboard_teacher_select"
  ON "Subject_Leaderboard" FOR SELECT
  USING (teacher_owns_subject(subject_id));

CREATE POLICY "subject_leaderboard_student_select"
  ON "Subject_Leaderboard" FOR SELECT
  USING (student_enrolled_in_subject(subject_id));


-- =============================================================================
-- DONE
-- Paste and run this in Supabase → SQL Editor.
-- All policies are idempotent (DROP IF EXISTS before CREATE).
-- =============================================================================
