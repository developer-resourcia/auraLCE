-- Rename `name` to `variant` and add `persona` + `task` columns on Aura_Personas.
-- Existing rows: populate `persona` with the old `name` value, `variant` with an empty string.

ALTER TABLE "Aura_Personas"
  RENAME COLUMN "name" TO "variant";

ALTER TABLE "Aura_Personas"
  ADD COLUMN IF NOT EXISTS "persona" text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "task"    text;

-- Back-fill persona with whatever was in variant (the old name) so existing rows are not blank.
UPDATE "Aura_Personas" SET "persona" = "variant" WHERE "persona" = '';

-- Drop the default now that back-fill is done.
ALTER TABLE "Aura_Personas" ALTER COLUMN "persona" DROP DEFAULT;
