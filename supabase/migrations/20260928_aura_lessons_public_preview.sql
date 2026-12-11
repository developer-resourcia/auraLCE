-- Public (login-free) preview access for the presentation frame.
--
-- The quiz / resource / practice previews work for anonymous visitors because
-- their tables (Aura_Chapters, Aura_Practice, Aura_QuizBank, Aura_Resources, ...)
-- expose an anon SELECT policy. Aura_Lessons never got one, so the shared
-- /preview/presentation/... link returns [] for anon users -> "No objectives
-- found" and an "Untitled" part title.
--
-- This mirrors the working tables: allow the anon role to read lessons so the
-- direct client query in PresentationFramePage succeeds without an edge function.

ALTER TABLE "Aura_Lessons" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public preview can read lessons" ON "Aura_Lessons";

CREATE POLICY "Public preview can read lessons"
  ON "Aura_Lessons"
  FOR SELECT
  TO anon
  USING (true);
