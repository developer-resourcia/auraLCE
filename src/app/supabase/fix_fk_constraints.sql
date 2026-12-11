-- =============================================================================
-- Fix FK constraints on Published_* tables that still point at the old
-- "Chapters" table (renamed to "Aura_Chapters").
-- Run this once in the Supabase SQL Editor.
-- =============================================================================

-- Published_Lessons
ALTER TABLE "Published_Lessons"
  DROP CONSTRAINT IF EXISTS "published_lessons_chapter_id_fkey";

ALTER TABLE "Published_Lessons"
  ADD CONSTRAINT "published_lessons_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Published_Practice
ALTER TABLE "Published_Practice"
  DROP CONSTRAINT IF EXISTS "published_practice_chapter_id_fkey";

ALTER TABLE "Published_Practice"
  ADD CONSTRAINT "published_practice_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Published_Resources
ALTER TABLE "Published_Resources"
  DROP CONSTRAINT IF EXISTS "published_resources_chapter_id_fkey";

ALTER TABLE "Published_Resources"
  ADD CONSTRAINT "published_resources_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Lesson_Progress  (if it had a FK to the old Chapters table)
ALTER TABLE "Lesson_Progress"
  DROP CONSTRAINT IF EXISTS "lesson_progress_chapter_id_fkey";

ALTER TABLE "Lesson_Progress"
  ADD CONSTRAINT "lesson_progress_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Practice_Progress
ALTER TABLE "Practice_Progress"
  DROP CONSTRAINT IF EXISTS "practice_progress_chapter_id_fkey";

ALTER TABLE "Practice_Progress"
  ADD CONSTRAINT "practice_progress_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Resource_Progress
ALTER TABLE "Resource_Progress"
  DROP CONSTRAINT IF EXISTS "resource_progress_chapter_id_fkey";

ALTER TABLE "Resource_Progress"
  ADD CONSTRAINT "resource_progress_chapter_id_fkey"
  FOREIGN KEY (chapter_id)
  REFERENCES "Aura_Chapters" (id)
  ON DELETE CASCADE;

-- Quiz_Progress  (quiz_id FK likely points at old "Quizzes" table)
ALTER TABLE "Quiz_Progress"
  DROP CONSTRAINT IF EXISTS "quiz_progress_quiz_id_fkey";

ALTER TABLE "Quiz_Progress"
  ADD CONSTRAINT "quiz_progress_quiz_id_fkey"
  FOREIGN KEY (quiz_id)
  REFERENCES "Aura_Quizzes" (id)
  ON DELETE CASCADE;
