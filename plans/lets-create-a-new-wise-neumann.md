# Bibliography Page — Updated Implementation Plan

## Context

The Bibliography page already exists as a basic CRUD list (created earlier this session). This plan extends it with a full AI processing pipeline: teachers upload a textbook PDF, LlamaParse converts it to Markdown stored in Supabase Storage, and an AI edge function reads that Markdown to generate a structured units/chapters JSON (`final_structure`) ready to paste into the Import Units page.

The `Aura_Bibliography` table needs new columns to support this pipeline. The existing `BibliographyPage.tsx` needs UI additions to show upload state and pipeline progress per entry.

---

## Final schema for `Aura_Bibliography`

Run this SQL in Supabase SQL Editor to add the pipeline columns to the existing table:

```sql
ALTER TABLE "Aura_Bibliography"
  ADD COLUMN IF NOT EXISTS file_storage_path     text          NULL,
  ADD COLUMN IF NOT EXISTS markdown_storage_path text          NULL,
  ADD COLUMN IF NOT EXISTS final_structure        jsonb         NULL,
  ADD COLUMN IF NOT EXISTS parse_status           text          NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS parse_error            text          NULL;

ALTER TABLE "Aura_Bibliography"
  ADD CONSTRAINT bib_parse_status_check CHECK (
    parse_status = ANY(ARRAY[
      'pending',      -- entry created, no file uploaded yet
      'uploading',    -- file upload in progress
      'parsing',      -- LlamaParse running
      'parsed',       -- markdown ready, awaiting AI generation
      'generating',   -- AI generating final_structure
      'done',         -- final_structure ready
      'error'         -- pipeline failed, see parse_error
    ])
  );

-- Storage bucket (run once)
INSERT INTO storage.buckets (id, name, public)
VALUES ('bibliography', 'bibliography', false)
ON CONFLICT DO NOTHING;

-- RLS on storage: only the owning teacher can read/write their files
CREATE POLICY "bibliography_teacher_storage"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'bibliography'
    AND auth.uid() IS NOT NULL
  );
```

---

## Pipeline overview

```
Teacher uploads PDF
        ↓  (Supabase Storage)
file_storage_path saved → parse_status = 'parsing'
        ↓  (edge fn: aura-parse-bibliography)
LlamaParse reads file → outputs markdown
        ↓  (Supabase Storage)
markdown_storage_path saved → parse_status = 'parsed'
        ↓  (edge fn: aura-generate-bibliography — triggered manually or auto)
AI reads markdown + Teacher Proposal (if any) + Master Prompt
        ↓
final_structure (jsonb) saved → parse_status = 'done'
```

---

## Immediate change: inline file upload in the New Entry form

The `url` field has been removed from `DraftFields`. Three changes are needed in `BibliographyPage.tsx`:

1. **`DraftFields` type + `blankDraft`** — remove `url`, add `file: File | null`
2. **`FormFields` component** — add a file picker zone (drag & drop or click) below the Notes field, only shown in the New Entry modal (not Edit — uploading a new file on an existing entry is handled via the card's Upload button)
3. **`handleCreate`** — after inserting the row, if `draft.file` is set: upload it to `bibliography/{entryId}/{filename}`, update the row's `file_storage_path` and `parse_status = 'parsing'`, then call the `aura-parse-bibliography` edge function. Remove all `url` references from insert/update calls.

The `openEdit` and `handleSaveEdit` functions also reference `url: entry.url ?? ''` and `url: editDraft.url...` — remove those too.

## Files to modify

### 1. `BibliographyPage.tsx` — UI additions

**Entry card new states:**
- Show a parse_status badge on each entry:
  - `pending` → grey "No file" pill  
  - `uploading/parsing/generating` → amber pulsing "Processing…" pill with spinner
  - `parsed` → indigo "Ready to generate" pill with a "Generate" action button
  - `done` → emerald "Ready" pill with a "View JSON" / "Copy JSON" action
  - `error` → rose "Failed" pill with error tooltip

**Per-entry actions (added to RowActionMenu or inline):**
- Upload file button (only when `parse_status = 'pending'` or `'error'`)
- Generate button (only when `parse_status = 'parsed'`)
- Copy final_structure button (only when `parse_status = 'done'`)
- Re-upload / Re-generate to reset the pipeline

**File upload flow (client-side):**
```ts
// On file select:
1. supabase.storage.from('bibliography').upload(path, file)
2. UPDATE Aura_Bibliography SET file_storage_path = path, parse_status = 'parsing'
3. Call edge function: aura-parse-bibliography({ entry_id })
4. Poll or subscribe to parse_status changes via Supabase Realtime
```

**BibRow interface additions:**
```ts
file_storage_path:     string | null;
markdown_storage_path: string | null;
final_structure:       any | null;
parse_status:          string;
parse_error:           string | null;
```

### 2. New Supabase edge function: `aura-parse-bibliography`

File: `src/app/supabase/functions/aura-parse-bibliography/index.ts`

Responsibilities:
- Accept `{ entry_id: string }`
- Fetch `file_storage_path` from `Aura_Bibliography`
- Download file from Supabase Storage using service role
- Send to LlamaParse API → receive markdown text
- Upload markdown text to Supabase Storage at path `bibliography/markdown/{entry_id}.md`
- Update row: `markdown_storage_path`, `parse_status = 'parsed'`
- On error: `parse_status = 'error'`, `parse_error = message`

Required secrets: `LLAMAPARSE_API_KEY`

### 3. New Supabase edge function: `aura-generate-bibliography`

File: `src/app/supabase/functions/aura-generate-bibliography/index.ts`

Responsibilities:
- Accept `{ entry_id: string, proposal?: ProposalUnit[] }`
- Fetch `markdown_storage_path` from `Aura_Bibliography`
- Download markdown from Supabase Storage
- Build prompt: Master Prompt + markdown content + optional teacher proposal
- Call Claude API (`claude-sonnet-4-6`) → parse JSON response
- Update row: `final_structure = parsedJSON`, `parse_status = 'done'`
- On error: `parse_status = 'error'`, `parse_error = message`

Required secrets: `ANTHROPIC_API_KEY`

---

## `BibliographyPage.tsx` structural changes (summary)

- Add `file_storage_path`, `markdown_storage_path`, `final_structure`, `parse_status`, `parse_error` to `BibRow` interface and `fetchEntries` select
- Add `uploadingId` state to track in-progress uploads
- Add `generateId` state to track in-progress AI generation
- Add hidden `<input type="file">` ref per row (or single shared one) for PDF upload
- Entry row renders a `ParseStatusBadge` component showing current status
- RowActionMenu gains context-sensitive actions based on `parse_status`
- Add a `ViewStructureModal` — shows `final_structure` as formatted JSON with a Copy button, so the teacher can paste it into Import Units

---

## Verification

1. Create a bibliography entry → `parse_status = 'pending'`, no file badge shown
2. Upload a PDF → Storage bucket receives file, edge fn called, status transitions to `parsing` → `parsed`
3. Click Generate → edge fn called, status transitions to `generating` → `done`
4. Click View JSON → modal shows the units/chapters JSON matching `SAMPLE_UNITS_JSON` shape
5. Copy and paste into Import Units page → imports successfully
6. Upload failure → status = `error`, error message visible on card
