# AGENT.md — Segments + Stable Keys Project

## Inline Engine review demo (2026-10-05)
- Normal / Review switch now selects the existing canvas or an inline EngineReviewView. Review controls select Report / Preview / JSON, with blue icons. No separate review-comparison button or modal entry point.
- Demo review is captured once in EnginePage state, independently of subject/chapter/stage selection. Left is proposal; right is the unchanged cached original. Preview uses stage renderers; JSON uses read-only JsonValue with folding; comparison supports synchronized scrolling and mobile side selection.
- reviewReportSchema validates summary and warning point arrays plus numbered change entries with title, description, reason, action and path. Validation status comes from app content guards, not the report. Demo has no AI calls, autosave or approval writes.
- Supersedes the modal sandbox UI described below; retain its reusable comparison and stage preview components.

## Engine AI review sandbox (2026-10-04)
- User approved a review-view prototype to inspect and revise before AI orchestration. Engine toolbar Review opens AiReviewPanel with clearly labelled sample proposals for Resource, Practice, Quiz, Present, Lesson and Outline.
- Changes / Preview / JSON tabs show field comparisons, existing stage previews where available, exact sample JSON and path-specific validation errors. Approve returns a normalized sandbox draft only; Decline leaves it unchanged; Request changes records local feedback without sending any AI call.
- No actual Engine draft updates, autosave, Supabase writes or orchestration calls are connected. CollectionPanel already autosaves, so connecting real approval must explicitly resolve that behavior before claiming apply-to-unsaved-draft semantics.
- Approval blocks invalid outputs and stale baseline/current comparisons; non-Outline title replacements are rejected. New sample resets local sandbox state. Stale/invalid test controls exercise blocking states.
- 73 Node regression tests pass, including six actual stage preview renders, approval immutability, numeric-answer errors, stale protection and Outline title ownership. Production build passes.

## Compact Engine folding toolbar (2026-10-04)
- Supersedes separate Expand/Collapse buttons: one Expand checklist per toolbar. Checked means expanded; unchecking collapses the selected level. Checking a nested level opens its ancestors, while sibling Headers/Segments remain independent. All toggles all available levels.
- Removed Engine aggregate U/C/T and U/C/R/P/Q count pills in Outline and collection stages; retain underlying counts used for other summaries.
- Regression suite includes toggle behavior, ancestor visibility and preservation of unrelated folding state; 48 tests pass.

## Engine title ownership and folding controls (2026-10-04)
- User approved removal of Engine toolbar # manual indexing actions; automatic normalization/index_id handling remains unchanged. Removed IndexOutlines/Questions/Presentations/Lessons button usage from EnginePage, not the underlying maintenance implementations.
- Resource, Practice, Quiz, Present and Lesson title fields (including nested titles/topic headings) are non-editable in Engine; title edits stay in Outline. Do not add lock badges, messages or tooltips to title fields. Both editable policy and direct edit callback reject title changes.
- Shared Expand/Collapse menus include named Outline levels and all remaining nested JSON levels; deeper expansion opens its ancestors without opening sibling Headers/Segments. Navigation and source heading controls expose their available levels too. Resource Fields dialog uses the same folding menus.
- Added tests/engineUiPolicy.test.mjs; 45 total Node regression tests pass and production build passes. No backend changes or AI orchestration implementation.

## Resource guard hardening and regression tests (2026-10-04)
- User approved readiness audit recommendations 1 and 2 only; AI orchestration and personas remain deferred. No backend changes or migration execution.
- Engine Resource guards enforce annotation positions within their declared reference grids (legacy pins without a reference use 40 × 28), and supplied annotation explanation indices must resolve within the owning step.
- Expression connections must target earlier rows/steps within the same example or practice; reject missing boxes, self/same-row/forward links, cross-example links and nonexistent destination-step explanation indices. Explicit explanation indices and positional fallback indices remain supported.
- Run `npm test` (or `node --test tests/*.test.mjs` when the environment's npm shim is unavailable) for the Node regression suite in tests/engineValidation.test.mjs. The suite bundles the actual TypeScript guards with Vite's existing esbuild dependency; no new dependencies or backend access. Covers numeric answer bounds, preview single-answer resolution, Lesson legacy-key rejection, blank roundtrips and Resource annotation/reference integrity.

## imageremoveannotatestackbutton feature (2026-10-04)
- User-defined name for the Resource step Value → Image controls: image removal [×] above Annotate, stacked vertically beside the image URL field. Implemented by ImageUrlField in src/app/components/engine/contentJson.tsx.
- Image clearing remains available for content[0]; it clears the image rather than deleting the first list item. First-item list deletion protection remains separate.
- Reuse this pattern only in the specific areas the user requests later; do not expand it globally without instruction.

## Resource preview option letters (2026-10-04)
- ResourceDocView labels every MCQ option A/B/C/D by position, including the correct option, with its checkmark shown separately. Engine JSON option numbering and zero-based stored correctAnswer are unchanged. Render checks cover unselected and each selected option, preserving JSON and highlighting only the matching numeric position. This is display-only; no backend changes.

## Resource document preview single-answer fix (2026-10-04)
- User supplied a final POST_APPLY_VERIFIED result: 31 Resources, 818 numeric MCQs, zero remaining legacy MCQs, no problems or hash mismatches. This is user-run verification, not agent-executed live SQL.
- The Engine Resource document preview previously combined key/text matching with zero-based position matching, so numeric option labels or values could highlight a second option. `resourceCorrectOptionIndex` now resolves one position: canonical correctAnswer is authoritative and zero-based; invalid/unselected canonical values do not fall back. Legacy key matching precedes single text matching. ResourceDocView highlights only that resolved position.
- Resolver checks cover all positions with numeric/duplicate/letter option text, legacy key/text ambiguity and invalid/unselected answers. Nine actual ResourceDocView static renders each highlight exactly the expected single option and preserve input content. No stored content, SQL, personas or generation functions changed by this display correction.

## Numeric Resource MCQ application mode approved (2026-10-04)
- User supplied `This is a new.txt` containing SQL15 PREVIEW_ONLY results and 31 full backup rows. Independent local verification matched the exact reviewed manifest (31 Resources/818 MCQs) and PostgreSQL before/reconstructed-after hashes for every exported content document.
- User explicitly selected "Approve enabling application mode". SQL15 now sets apply_changes=true; its pinned manifest, schema, concurrency and preservation guards remain intact. This supersedes the default-preview requirement only for this reviewed application. User reviews/runs SQL15 and then SQL16; the agent has not executed any live SQL. Keep the exported backup safely. Personas and generation functions remain deferred. Application and post-application results are still pending; do not claim the live migration is complete.

## Numeric Resource MCQ compatibility and reviewed SQL (2026-10-04)
- User supplied SQL14 results: 31 object Resources, 818 convertible MCQs, zero existing numeric MCQs and no problems. User then explicitly approved Resource editor/preview compatibility, JSON import/save helpers, Zod guards and reviewed conversion SQL; personas are deferred until AI orchestration preparation. Generation functions remain untouched.
- `resourceMcqSchema.ts` converts only known Resource MCQ owners to options string arrays plus zero-based correctAnswer. Letters map by A–D position regardless of original object order/casing; duplicate casing, gaps, invalid values, unmatched answers and conflicting answer fields stop conversion. Non-MCQ answers and arbitrary text remain unchanged. Blank authoring questions default to correctAnswer 0; AI-phase legacy MCQs must have an explicit answer. Existing canonical questions are retained. IDs, indices, extra fields and reference links are preserved.
- Shared Resource draft/save helpers, standalone Resource imports/saves and Engine Resource validation now use this format. Blank entries and the Resource JSON import example/prompt show numeric MCQs. The import prompt is frontend guidance, not a persona template or generation-function change. All three cartridge previews use a non-mutating letter-display adapter internally to preserve existing UI/scoring; edits are canonicalized on persistence. Other stage contracts remain unchanged.
- SQL15 defaults to false/preview, includes exportable full-row backups and exactly pins the user's reviewed 31-row/818-MCQ before/after hashes and counts. It verifies the actual jsonb column, locks Resources during the transaction, rejects stale/malformed plans and checks post-write contents and other Resource fields (updated_at may change). Existing triggers may affect other tables. SQL16 verifies numeric counts and reviewed document hashes read-only. No live SQL has been executed; application requires compatible frontend deployment, a durable backup export and explicit application approval. Do not enable apply_changes automatically. Saving/editing Resources before migration may stale the pinned manifest; rerun/review SQL14 in that case.
- Executable local checks pass for numeric/letter roundtrips, three cartridge formats, non-MCQ answers, image values, identities/indices, blank insertions and option splice answer shifts/conflicts. SQL15/16 were executed against temporary local PostgreSQL-compatible fixtures (31 rows/818 MCQs), including stale manifest rejection, preview without data writes, enabled conversion, post-apply verification and reapplication rejection. This does not establish live UI/database acceptance.
- Final frontend checks: 24 conversion/import/blank/AI/option-edit groups plus targeted cartridge option-removal checks pass. MCQ lists reject non-object entries; JSON option-add controls and Legacy/StepWise custom option editors stop at four options. Removing a keyed option renumbers remaining keys and preserves a surviving correct option; deleting the correct option defaults to the first remaining option. First-item removal protection in Engine JSON remains unchanged.

## Unified numeric Resource MCQs rollout started (2026-10-04)
- User approved a deterministic conversion of A/a, B/b, C/c, D/d to zero-based correctAnswer 0,1,2,3 with an options string array explicitly ordered A through D. Convert only MCQ owners; non-MCQ answers and already-canonical array questions remain unchanged. Preserve IDs/indices and other fields. No global string replacement.
- First phase is `supabase/sql/audit/14_resource_numeric_mcqs_preview_read_only.sql`: read-only reconstruction, compact manifest/hashes/sample changes and blockers for malformed options, duplicate casing, missing letters, unmatched answers or conflicting answer fields. User runs and shares actual results before application SQL. No stored data or production code has been switched to the new contract yet.
- Executed the preview against a temporary local PostgreSQL-compatible PGlite database: deterministic ordering/case mapping, identity preservation, unchanged stored input/non-MCQ answers, already-numeric questions and conflict blockers pass. This was not the live Supabase database; dependencies were installed under /tmp only, not in the project.
- Existing Legacy/StepWise/ConceptMapping Resource readers and editors use keyed options/letter answers. Coordinate their compatibility, Engine validation/blank/save/import formats and generation/persona templates before enabling any database conversion. Personas were previously deferred; request explicit scope approval before editing them or generation functions. Do not run SQL or deploy functions. This MCQ-format rollout is separate from the deferred AI orchestration workflow.

## Engine mathematics Resource compatibility correction (2026-10-04)
- User supplied a StepWise image Resource whose worked values use string arrays, plus guided-practice letter answers A/C against lowercase option keys. Engine-only Zod now discriminates image content (string or string array) from text/equation content (expression-row arrays). Non-stored validation accepts matching single-letter option keys case-insensitively; Engine save normalization writes the actual option key. Unknown option answers remain rejected and stored validation remains exact.
- Targeted executable checks cover the supplied failing shapes, image/annotation/identity preservation, non-mutating input, normalized A/C, text/equation rows and rejection of invalid image/row variants and unmatched answers. No backend data, SQL, Edge Functions, standalone authoring helpers or generation workflows changed.

## Engine-only Zod implementation (approved and implemented 2026-10-04)
- After reviewing the scope, the user explicitly narrowed Zod to the Engine and approved starting it. Added Zod 4 and `src/utils/engineValidation.ts`; only EnginePage and Engine CollectionPanel consume the validators. Standalone imports, Resource authoring, ChapterEditor, ObjectivesPage, persona templates, Edge Functions and database schemas remain unchanged by this implementation.
- Separate input, AI, draft and stored validation phases cover Outline, Practice/Quiz questions, Present material, Lesson contents, and Legacy/StepWise text/equation/image/Concept Mapping Resources. Blanks remain valid in drafts; AI questions require nonblank content/options. Validation retains unknown fields, does not mutate inputs or invent source-header references, and rejects duplicate identities/conflicting aliases before existing normalization can silently repair them. Existing normalizers still assign missing identities and refresh per-list indices.
- Engine collection reads validate before draft conversion, and all changed collection payloads undergo whole-save preflight before asynchronous/database work. Individual normalized writes are also checked. Outline payloads validate before normalization and storage, including image/removal/restoration/extraction write paths. Field-level errors are surfaced; invalid edits remain in the draft. This does not make existing multi-row writes transactional against database failures.
- Existing Engine has no standalone JSON-import/AI-response acceptance flow. `validateEngineJson` and `normalizeEngineJson` expose input/AI guards for that future boundary without introducing UI/workflow changes. Server-side generation currently persists output in Edge Functions; frontend validation can reject it when Engine loads it but cannot prevent those server writes. Backend validation or pre-apply AI review would require separately approved work. Do not claim deployed AI responses are validated before database insertion by this frontend-only change.
- Verification: 34 final executable local groups pass across all six stages and Resource variants, identities, indices, reference links, legacy adapters, omitted/blank fields, AI completeness and whole-save preflight. Additional targeted checks caught and fixed an image annotation's numeric row incorrectly being checked as an expression-row list, and an already-converted legacy embeds alias falsely conflicting with normalized embed entries. Production build passes with existing chunk-size/mixed-import warnings. No live database or AI API was called for these checks.
- Now revisit the separately deferred Vertex AI Analyze → Confirm → Generate → Validate → Review → Apply design in `plans/background-i-m-building-staged-anchor.md` with the user. Discuss response-review placement, persistent supporting uploads and controlled tool calls next; obtain separate approval before implementing orchestration or changing generation workflows.

## First-item JSON list protection and live acceptance (2026-10-04)
- User reports all three live acceptance checks work: Resource save/reopen across requested variants, real image/annotation persistence, and per-video Lesson checkpoint/script generation. These are user-confirmed results, not agent-observed authenticated tests. This supersedes the pending live acceptance status below; Zod still needs explicit approval before implementation.
- Every removable list control in the shared Engine JSON renderers now hides removal for position zero, including Outline units/chapters/topics/headers/segments/image buckets; Resource/Practice/Quiz/Present/Lesson object lists; primitive points and Resource options; image-list links and annotation/pin controls. Later items keep their removal controls, additions remain available, and first annotation pins remain movable/editable. Scalar media-field clearing and modal close buttons are not list-item removal and stay available.
- No stored list contents, identities, schemas, database or Edge Functions changed by this UI rule. Keep the separate reminder to revisit orchestration after Zod is complete.

## Pre-Zod acceptance checks (2026-10-04)
- Current-checkout verification passed 18 executable local groups: Legacy/StepWise/Concept Mapping blank and identity roundtrips; StepWise text/equation/image references; Legacy explanation-point omission; scoped Resource checkpoints and unchanged Exercise questions; published Resource/Lesson/Present imports; canonical/legacy video checkpoints; untouched-video preservation; malformed answers/lists, orphan legacy checkpoints and duplicate question IDs. Persistence checks serialize and reload JSON using the actual schemas, not a live database.
- Initial checks exposed four import failures in this checkout: canonical videos checkpoint envelopes rejected, invalid checkpoint answers silently normalized, malformed Lesson videos silently discarded, and orphan numbered questions assigned to invented video slots. Fixed the affected frontend parsers; rechecks pass. Resource import examples/prompts now cover all three canonical cartridge formats without fabricated image URLs. No Zod, SQL, backend source or deployment changes made during this acceptance pass.
- Lesson generation helper tests passed for saved-video targeting, duplicate/missing target rejection, generated question validation, stable IDs and per-video indices. This tests local source helpers, not deployed handlers or AI output.
- Headless Chromium reaches the actual local sign-in screen with no authenticated session. Do not claim authenticated Resource import/save/reopen, storage uploads, deployed generation or demo-data preservation through a live roundtrip verified. These remain pending authenticated access; do not bypass RLS or use anonymous credentials to simulate user authorization. Zod approval and the separate post-Zod orchestration reminder remain gated as documented below.

## Lesson video checkpoint audit (verification pending)
- User deployment of the first aligned function failed because the dashboard uploaded index.ts without the sibling _shared module. Removed the shared-file dependency and embedded the required helper implementations directly in each of the two Lesson functions; removed the unused helper file. This supersedes earlier instructions to include _shared on deployment. Both index.ts files are now self-contained apart from their existing jsr/npm imports and can be uploaded independently. Local esbuild bundles pass with jsr/npm imports external; common-helper equality, selected-video isolation, malformed targets, generated IDs/indices and empty-placeholder checks pass. This is not a live Supabase/Deno deployment test; redeploy both complete updated files. No deployment or SQL executed by the agent.
- Per-video alignment production Vite build passed after implementation; only existing chunk-size/mixed-import warnings remain. Mocked handler/helper validation passed without calling live APIs or the database. Source changes are ready for user-controlled redeployment of aura-generate-lesson-content and aura-generate-lesson-script, including _shared/lessonVideoCheckpoints.ts. Live deployed generation/import/save/reopen acceptance is not yet verified.
- User explicitly approved per-video generation alignment after clarifying video1Questions/video2Questions refer to separate videos. Implemented source-only updates to both Lesson generation functions and a shared validation helper. Content generation uses each existing video's own transcript, writes only that video's questions, preserves video IDs/other contents, retains valid existing question IDs by position and sets per-video index_id. Missing-transcript videos stay unchanged; Lessons without videos get descriptions only, without altering empty contents or inventing videos. An optional video_id targets one saved video; missing/duplicate IDs, malformed lists/output and stale contents block the update. Whole-Lesson generation now explicitly confirms replacement of transcript-backed video checkpoints.
- Script source sections are not video indices. Script Panel now offers explicit saved-video selection per source section; default is source-only without video checkpoints. Script generation reads only the selected video's questions, validates the target and uses contents/script compare-and-set guards to avoid overwriting concurrent edits. It no longer reads video1Questions. Errors from both generation flows are surfaced instead of silently ignored.
- Numbered checkpoint imports remain compatible (video1Questions, video2Questions, etc.), now supporting all numbered slots. Imports reject invalid/missing video targets and malformed containers, preserve video IDs and unspecified videos' questions, support append/replace, and stage canonical per-video lists. No Present/persona edits, SQL execution or deployment occurred. Local pure-helper and mocked actual-handler tests pass for independent transcripts/question lists, selected-video script prompts, stable identities/indices, untouched material, empty placeholders, malformed targets/output and stale-write guards. Production build validation and deployment/live API acceptance are separate; redeploy both functions with the shared helper before live testing. Zod is not implemented.
- User-run SQL13 returned POST_APPLY_VERIFIED with all five checks true: both target contents are schema-shaped blanks, demo contents hash unchanged, 281 Lessons retained, all 278 empty-array placeholders retained, and no numbered legacy video checkpoint fields remain. The scoped Lesson contents cleanup is complete and independently verified for those checks. Other fields were preserved by SQL12's transactional guard; Present/personas/history were not independently audited. Generation/script functions still use video1Questions in source and require separate explicit backend implementation approval before changes; deployment and live function acceptance remain separate.
- User-run SQL12 reports APPLIED, exactly two Lessons, matching reviewed fingerprint `7803ce3e2d22855f5e6acc7208714cd1`, unchanged demo contents hash `aef217472c43d9cede014ce799ee7378` and all Lesson rows/other fields preserved by the transactional guard. Prepared SQL13 read-only stored-result verification for both blank contents, demo hash, 281 Lesson/278 placeholder counts and zero numbered legacy checkpoint fields. Await user result. No SQL executed by agent. Cleanup does not align generator/script functions; no backend implementation/deployment approval granted yet.
- User-run SQL11 preview passed all five checks with exactly two target Lessons; reviewed plan fingerprint `7803ce3e2d22855f5e6acc7208714cd1`, demo contents hash `aef217472c43d9cede014ce799ee7378`. Full backups reveal script/audio/source outside contents, which must remain intact. User explicitly waived a durable backup and approved clearing the two contents. Prepared SQL12 application for user execution, with live jsonb guard, exact plan fingerprint/demo hash, two-row check and whole-Lessons before/after comparison preserving every other field/row (unexpected trigger changes abort). No SQL executed by the agent; await user-run application and post-application verification. Legacy generation writes remain unresolved and require separate backend approval.
- SQL10 user results establish all 278 array contents are empty []; no populated array data exists. The two non-demo object rows contain the legacy five-question list and blank editor entries respectively; the demo contains real videos/read/embed/practice content. User agreed to clearing unfinished Lesson contents while keeping the demo and all Lesson rows/Present/segments. Prepared read-only SQL11 preview for only those two non-demo object rows, resetting to videos/read/embed/practiceQuestions empty lists, preserving other columns and all 278 placeholders. It includes full backups/before-after, plan fingerprint, live metadata checks and a demo hash snapshot. Await user-run preview, durable backup and separate application approval. No SQL executed or generation function changed; cleanup alone does not fix the legacy generator's future writes.
- User-run SQL09 reports 281 Lessons: three object contents and 278 array contents, not confirmed corruption or empty placeholders. Two object Lessons have four canonical video lists containing 11 questions. One object Lesson (`82d95046-91b1-42ca-8c1e-b1b5b1d6136c`, Declarative and Interrogative Sentences) has five questions only at video1Questions (hash `c424f06af3c2323d394a028a2955a6b9`), with no current first video or old video URL/file URL. Do not invent a video association or discard root arrays. Added SQL10 to distinguish empty/populated arrays, inspect root item shapes/keys and small samples, obtain contents column/default details, and inspect all three object documents before proposing migration. No write/function change approved or performed.
- User approved starting verification of legacy `videoNQuestions` versus canonical `videos[].questions`. Prepared `supabase/sql/audit/09_lesson_video_checkpoints_verify_read_only.sql` for user execution: actual column metadata, JSON/object/string storage, all numbered legacy video slots, malformed lists/items, exact dual-list equality/conflicts, unexpected checkpoint keys, and video identity/media association details. Compact output omits full question content. It does not assume slot positions identify the same video when media differ; review the reported association details before migration.
- No SQL executed or frontend/backend behavior changed. Await actual results before proposing conversion or changing the two generation functions. Migration, backend implementation and deployment require separate explicit approval. Read-slide questions, practiceQuestions, Present, Resources, personas and history are excluded. Zod remains unimplemented and approval-gated.

This is the working plan for a long piece of work. **Read this first every session**, keep the
checklist current, and don't drift from the decisions below without the user's say-so.
`CLAUDE.md` rules still apply (user instructions win; backend is off-limits — see the scoped
exception in §6).

---

## 1. Goal

1. Rename the old "Objectives" concept to **Segments** and give them a dedicated table,
   **`Aura_Segments`**.
2. Add Segments to the **Outline** (`Aura_Source.final_structure`) beside Headers, so the Outline
   is the single source of truth and segments trickle down like units → chapters → parts.
3. Make renames safe: matching uses **stable keys**, not titles, and removed items are **archived**,
   not deleted.

## 2. Concepts (agreed)

- Hierarchy: **Unit → Chapter → Topic (= Part, a row in `Aura_Lessons`) → Headers + Segments**.
- **Headers**: the topic's source material (title, content, comment, images). Unchanged.
- **Segments**: a part broken down into the running order of the part's **one teaching video**.
  The presenter steps through segments while recording. A segment is *not* its own lesson video.
  - **Source side**: content, comment, images `{ content, question }` (what it covers).
  - **Presentation side**: notes, images, videos (uploaded aids shown during the recording), embeds,
    practiceQuestions.
- The part's own teaching video stays on the part: `Aura_Lessons.contents`. Untouched.
- No per-segment start-time markers (decided: not for now).
- UI wording: **Segment / Segments** everywhere. "Objective(s)" goes away.

## 3. Where the data lives today (to be replaced)

Two JSON columns on `Aura_Lessons`, linked only by `index`:

| Column | Shape | Readers / writers |
|---|---|---|
| `Objectives_SourceData` | `[{ index, title, content, comment, images: { content, question } }]` | ChapterEditor.tsx (2333, 2421, 2449, write 2582), ObjectivesPage.tsx:385, utils/useAiObjectivesInfo.ts:26, Engine → Objective step |
| `Objective_Contents` | `{ objectives: [{ index, title, contents: { notes, images, videos, embeds, practiceQuestions } }] }` | ObjectivesPage.tsx (385, write 468/495), PresentationFramePage.tsx:2472, ImportObjectiveImagePage.tsx:135, Engine → Present step |

## 4. Target schema (agreed)

```
Aura_Segments
  id            uuid  primary key
  part_id       uuid  → Aura_Lessons.id
  segment_key   text  stable id from final_structure (unique per part)
  order_index   int
  title         text
  source        jsonb { content, comment, images: { content, question } }
  presentation  jsonb { notes, images, videos, embeds, practiceQuestions }
  archived_at   timestamptz null
  created_at, updated_at
```

- `index` is NOT stored inside the JSONs (`order_index` replaces it). `title` is NOT duplicated in
  `presentation`.
- Stable keys: `source_key` (text) on `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`, unique per parent.
  `archived_at` on those tables too.
- `final_structure`: every unit / chapter / topic / segment node carries a permanent `id`
  (topics already have one). Topic nodes get `segments: [{ id, title, content, comment, images }]`
  beside `headers`/`data`.

## 5. Trigger chain (current behaviour, verified from the DB)

| Trigger | From → To | Matches on (today) | Overwrites |
|---|---|---|---|
| `sync_final_structure_to_units` | `Aura_Source.final_structure` → `Aura_Units` | `(subject_id, title)` | display_order, contents |
| `sync_unit_contents_to_chapters` | `Aura_Units.contents` → `Aura_Chapters` | `(unit_id, title)` | display_order, contents, contents_hash (AI fields preserved) |
| `sync_lessons_from_chapter_contents` | `Aura_Chapters.contents` → `Aura_Lessons` | `(chapter_id, part_title)` | source (= topic.data), order_index |

Problems being fixed:
- Title = identity → a rename deletes the row (and cascades). Fix: match on `source_key`, archive instead of delete.
- Nothing carries segments down. Fix: trigger 3 also upserts `Aura_Segments`, matched on
  `(part_id, segment_key)`, updating **only** `title`, `source` and `order_index`. It never touches `presentation`.
- Adding segments changes every chapter's `contents_hash`. Confirm that nothing outside the DB re-runs AI generation on hash change.

## 6. Rules for this project

- **Backend exception, scoped.** The user approved backend work *for this project only*:
  - the `Aura_Segments` table
  - `source_key` and `archived_at` columns
  - the three trigger rewrites
  - access policies (RLS) for the new table
  - the one-time data fill
  The agent **writes SQL files only** (`supabase/sql/segments/*.sql`). **The user reviews and runs them.** The agent never executes SQL and never touches anything outside this list.
- Backups before any SQL runs: `Aura_Source`, `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`,
  `Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`.
- Data migration is done **last**, from the user's SQL export, refined with the agent.
- Old columns (`Objectives_SourceData`, `Objective_Contents`) are left in place until the user
  confirms the new path works. They are not dropped by the agent.
- Every frontend step must build: `MISE_NODE_VERSION=22.23.2 ./node_modules/.bin/vite build`
  and `npx tsc --noEmit -p .`.
- Keep the user's established Engine JSON-viewer styling conventions (pills, tones, numbering 1, 2, 3).

## 7. Phases & checklist

### Phase 0: Prep (user)
- [x] Export backups of the 7 tables above
- [x] Run `supabase/sql/segments/00_probe.sql` (P1–P16 ✓) (read-only) and paste results; no SQL is written until these are in
- [x] Check for cron / edge jobs that react to `Aura_Chapters.contents_hash` changes (none — P7/P9/P10)
- [x] Confirm topics ↔ parts are one-to-one (P13) (one topic = one `Aura_Lessons` row)

### Phase 1: Outline frontend (no DB effect beyond the new JSON keys)
- [x] Outline JSON viewer: topics show **Headers** and **Segments**; segments editable (title/content/comment/images, [+] / [×], Add on empty). Reorder: not yet (remove + re-add).
- [x] Outline preview: segments rendered under each topic, after headers
- [x] Outline assigns permanent `id`s to units / chapters / topics / segments (Engine save fills missing ones) and preserves them on edit and rename
- [x] Outline nav includes segments (S1, S2 …)
- [x] Everything else that rewrites `final_structure` keeps `segments` + node ids: BibliographyAuthorPage (restore, autosave, Extract), utils/extractFinalStructure.ts, utils/cacheWarmer.ts
- Known edge: if BibliographyAuthorPage is open in another tab while segments are edited in Engine, its next autosave writes its stale copy (same as any other concurrent outline edit today).

### Phase 2: SQL (agent writes, user reviews and runs)
- [x] `01_keys.sql`: `source_key` and `archived_at` columns plus unique indexes (written; user to run)
- [x] `02_segments_table.sql`: `Aura_Segments` plus RLS (same policy as `Aura_Lessons`) (written)
- [x] `03_triggers.sql`: match on keys (title fallback for keyless rows), archive instead of delete, two-pass renames, title-unique → live-rows-only partial indexes, T3 upserts segments. `03_rollback.sql` restores originals (written)
- [x] `04_backfill_keys.sql`: ids into `final_structure` where missing + pair rows by title (parts: trimmed) (written)
- [x] `99_verify.sql`: read-only checks after running
- [x] 01, 02, 03 run and verified 2026-10-03 (new functions live; old title constraints gone; 6 partial indexes present). Early rollback error was harmless (run while old constraint existed; txn aborted; rollback file now re-runnable).
- [x] 04 run + 99 verified 2026-10-03: all 34 units / 115 chapters / 281 parts keyed, 0 unpaired, 0 archived; totals 34/115/281, resources 31, practice 36, quizbank 29.
- Known limit: moving a chapter to another unit (or a topic to another chapter) = archive in the old place + new row in the new one (keys are per parent).
- Between 03 and Phase 3: archived rows still show in the app (frontend filtering comes in Phase 3).
- [x] Live check (user): in Engine → Outline add a segment, rename a topic → V5 shows the segment; part keeps its id

### Phase 3: App switch-over (frontend)
- [x] Shared `segments` data module (fetch / save `Aura_Segments`, skip archived)
- [x] Engine: Objective step removed (user, 2026-10-03) — segments live in Outline only. Steps: Chat, Source, Outline, Resource, Practice, Quiz, Present, Lesson
- [x] Engine: **Present** reads and writes `Aura_Segments.presentation`
- [x] ObjectivesPage.tsx → Segments (presentation editor)
- [x] PresentationFramePage.tsx reads segments
- [x] ImportObjectiveImagePage.tsx, useAiObjectivesInfo.ts, ChapterEditor.tsx, Import Overview → segments
- [x] All screens hide archived units, chapters and parts
- [x] UI wording: Objective(s) → Segment(s)

### Phase 4: Data migration (last)
- [x] User provides SQL export of `Aura_Lessons` (`Objectives_SourceData`, `Objective_Contents`)
- [x] Agent writes `05_migrate_segments.sql`: pair by `index`, insert one row per segment, and add segments into `final_structure` topics
- [x] User runs it and verifies in the app
- [ ] Later, user's call: retire the old columns

## 8. Progress log
_(append one line per session: date, what was done, what's next)_

- 2026-10-03: Scope agreed; AGENT.md written. Backend exception approved (recorded in CLAUDE.md). Backups taken by user. Wrote read-only `supabase/sql/segments/00_probe.sql`. Next: user runs the probe and pastes results; then Phase 1.

- 2026-10-03: Probes P1–P16 recorded (§9). Phase 1 done: segments in Engine Outline (JSON, preview, nav), permanent ids, segments preserved by Bibliography/Extract/cache. Build passes. Next: Phase 2 SQL files.
- 2026-10-03: Phase 2 SQL written and run (01–04), verified with 99. Next: user live check, then Phase 3.
- 2026-10-03: Fixed an Engine preview crash (unhandled non-Error rejections, guard in App.tsx); segment save then reached the outline. Live check passed: 2 segments synced into Aura_Segments (keys 71t58py, 99p9no4, order 0/1). Rename check passed (Matter → Matters kept row 744daa80…, not archived). Next: Phase 3.
- 2026-10-03: Found rename bug: Aura_Bibliography per-topic entries saved under old topic ids were only matched by title, so a rename + Extract lost content/comment (shared header 3063). Fix: Extract re-keys title/orphan matches to the current topic id (`healKeys`, only on the Extract button). Verified with before/after snapshots (Measuring Space → Spaces). Re-keying now runs automatically whenever the Engine opens or saves an outline (no manual Extract needed).
- 2026-10-03: Phase 3 built (src/utils/segments.ts; Segments page, Presentation, Import image, Engine Segments/Present, ChapterEditor, useAiObjectivesInfo read Aura_Segments; only `presentation` is written; archived rows hidden in list queries; UI wording → Segments). Old columns untouched. Next: user tests Phase 3, then Phase 4 migration.
- 2026-10-03: Engine Segments step removed (outline-only). Phase 4: 05_migrate_segments.sql run — only 1 part had old data (How do we Classify); 2 segments now have source + presentation (3 / 2 notes). Old columns kept until user retires them.

## 9. Probe results (facts from the DB — use these, don't guess)

### P1 Columns (received 2026-10-03)
- All `id`s are `uuid` default `gen_random_uuid()`. FKs `unit_id`, `chapter_id`, `subject_id` are uuid, NOT NULL.
- `Aura_Source`: id, subject_id, created_by (uuid NOT NULL), name (text NOT NULL), final_structure jsonb, created_at, updated_at (NOT NULL).
- `Aura_Units`: id, subject_id, title (NOT NULL), display_order int default 0, created_at, updated_at, contents jsonb.
- `Aura_Chapters`: id, unit_id, title (NOT NULL), description, **objectives jsonb default '[]'** (chapter-level AI objectives; unrelated to part objectives; leave alone), prerequisites jsonb, display_order, created_at, updated_at, contents jsonb, contents_hash text, lessons_hash text.
- `Aura_Lessons`: id, chapter_id, part_title (NOT NULL), description, max_duration_minutes int, **contents jsonb NOT NULL default '[]'**, order_index int NOT NULL default 0, created_at, updated_at (NOT NULL), **source jsonb, script jsonb, audio jsonb**, `Objectives_SourceData` jsonb, `Objective_Contents` jsonb (both mixed-case, so they must be quoted in SQL).
- No `source_key` / `archived_at` yet. Trigger rewrites must keep preserving script, audio, contents, description, max_duration_minutes and the objective columns.

### P2 Constraints (received 2026-10-03)
- Unique title per parent (non-deferrable): `Aura_Units_subject_id_title_key (subject_id, title)`, `Aura_Chapters_unit_id_title_key (unit_id, title)`, `Aura_Lessons_chapter_id_part_title_key (chapter_id, part_title)`. These back today's `ON CONFLICT`.
- Delete chain is **all CASCADE**: Subject → Units → Chapters → Lessons (`Aura_Lessons.chapter_id` FK is `DEFERRABLE INITIALLY DEFERRED`). Subject → Source. `Aura_Source.created_by` → auth.users CASCADE.
- Consequences for the design:
  - Today a unit rename deletes the unit, which cascades to all its chapters and parts. Confirmed harsh.
  - Keep the title-unique constraints (they stop duplicate names); new upserts conflict on `(parent, source_key)` instead.
  - Watch out: swapping two titles in one sync can hit the non-deferrable title-unique constraint mid-loop. The trigger must handle it (e.g. a two-pass update, or making those constraints deferrable, which needs user approval).
  - `Aura_Segments.part_id` → `Aura_Lessons(id) ON DELETE CASCADE` (matches the chain; with archiving, real deletes become rare).

### P3 Incoming foreign keys (received 2026-10-03)
- Children of `Aura_Chapters` (all `ON DELETE CASCADE`): `Aura_Lessons`, `Aura_Practice`, `Aura_Resources`, `Aura_QuizBank`. `Aura_Chapters` → `Aura_Units` CASCADE.
- **Nothing references `Aura_Lessons`** yet, so `Aura_Segments` will be its first child.
- So a chapter rename (or a unit rename, via cascade) today also wipes that chapter's Resources, Practice and QuizBank. This makes archiving and stable keys on units and chapters as important as on parts.

### P4 Indexes (received 2026-10-03)
- The only unique indexes are the PKs and the three title-unique keys from P2. No extra unique indexes back any other `ON CONFLICT`.
- Others: `Aura_Units (subject_id)`, `(display_order)`; `Aura_Chapters (unit_id)`, `(display_order)`; `Aura_Lessons (chapter_id)`, `(chapter_id, order_index)`, GIN on `contents`; `Aura_Source (subject_id)`, `(created_by)`.
- Design: add unique `(subject_id, source_key)`, `(unit_id, source_key)`, `(chapter_id, source_key)`, and on `Aura_Segments` unique `(part_id, segment_key)` plus an index on `(part_id, order_index)`. Partial indexes `WHERE source_key IS NOT NULL` so un-backfilled rows don't collide.

### P5/P6 Triggers (received 2026-10-03)
- **Only three triggers exist** on these tables (the three syncs). There is no `updated_at` trigger (each function sets `updated_at = now()` itself) and no AI or webhook trigger. Any AI or hash watcher would have to be elsewhere (checked by P7/P9/P10).
- T1 `sync_units_on_final_structure_update`: `AFTER UPDATE OF final_structure ON Aura_Source` (not INSERT). plpgsql, **SECURITY DEFINER**, `search_path = public`. Guard: skips unless some `topics[*].data[*].content` is non-empty.
- T2 `sync_chapters_on_unit_contents_update`: `AFTER INSERT OR UPDATE OF contents ON Aura_Units`. **SECURITY DEFINER**, `search_path = public`.
- T3 `sync_lessons_on_chapter_change`: `AFTER INSERT OR UPDATE ON Aura_Chapters` (any column). **NOT security definer** (runs as the calling user, so RLS applies), no search_path set. Skips when `topics` are unchanged.
- Finding: any frontend "sync" that only clears `lessons_hash` (TopicListPage.tsx around 741–783) fires T3, but T3 sees identical `topics` and skips. Recheck after P7 shows whether anything reads `lessons_hash`.
- Rewrites must keep: the same trigger names, events and timing; T1's content guard; T2's preservation of description, objectives and prerequisites; T3's preservation of contents, description, max_duration_minutes, script, audio and the objective columns.
- Open decision: T3 runs as the caller. If it also writes `Aura_Segments`, then either the new table's RLS allows editors to insert and update, or T3 becomes SECURITY DEFINER like T1/T2 (a privilege change; needs user approval).

### P7–P11 (received 2026-10-03)
- P7: Only 4 functions mention these tables/hashes: the 3 sync functions + `chapter_subject_id` (RLS helper, chapter → subject; source in `src/app/supabase/rls_policies.sql:109`). **Nothing reads `lessons_hash` / `contents_hash`** (DB or repo). So the "Sync Lessons" button (TopicListPage.tsx:766–780) is a no-op: T3 fires but `topics` are unchanged → skip.
- P8: Policies on Units/Chapters/Lessons are the same pattern: `anon` SELECT true (public preview), student SELECT via `student_enrolled_in_subject(subject)`, teacher ALL via `teacher_owns_subject(subject)`. **Aura_Segments copies this**, resolving subject via `part_id → Aura_Lessons.chapter_id → chapter_subject_id(...)`. Because the teacher who edits the Outline owns the subject, T3 (running as caller) can write Aura_Segments under the teacher ALL policy → **decision (a): T3 stays non-SECURITY DEFINER**. RLS confirmed: enabled on Units/Chapters/Lessons, not forced (owner & SECURITY DEFINER functions bypass, so T1/T2 are unaffected). Aura_Segments: enable RLS, not forced.
- P9: 4 cron jobs, none touch Units/Chapters/Lessons. Aside (not ours to fix): job 6 `class-schedule-rollover` still has placeholder `<your-project>` / `<your-anon-key>` in its URL, so it likely fails every 15 min.
- P10: no database webhooks.
- P11: final_structure keys — unit {unit, chapters}; chapter {chapter, topics}; topic {id, title, data}; header (`data[]`) {content, comment, images, coordinates} — **headers have no title/id**. Only topics carry an `id` → usable as the part's `source_key` in the backfill; units/chapters need generated keys.

### P12–P16 (received 2026-10-03) — probing complete
- P12: topic `id` is a short random string (e.g. `"82pam7s"`). Header `coordinates` = {text, level, fileId, position} (link back to the source document) — must be preserved untouched. Titles can carry **trailing spaces** (`"How do we Classify "`). Correction from re-reading P6: T3 stores `part_title = trim(topic.title)`, so part matching uses trim; unit/chapter titles are stored exactly.
- P13: topics in chapter JSON ↔ Aura_Lessons rows are 1:1 everywhere → title-based key backfill is safe.
- P14: no duplicate titles at any level.
- P15: 281 parts; only 2 have `Objectives_SourceData` (array), 1 has `Objective_Contents` (object). Phase 4 data migration is tiny (could even be checked by hand).
- P16: no existing `*segment*` / `*presentation*` table → `Aura_Segments` name is free.
- Probe status: P1–P16 ✓.

- 2026-10-03: Restore for archived items: Engine → Outline → Archive button (next to Extract), `engine/ArchivePanel.tsx`. App-only; puts the node back into final_structure with its old id so the triggers un-archive the row.
- 2026-10-03: Version history (Aura_Versions, SQL in supabase/sql/versions/): Undo + History panel in Outline and in Resource/Practice/Quiz/Present/Lesson; survives reloads, devices, team members.
- 2026-10-03: Versions hardening: all-or-nothing Undo/Restore via aura_versions_apply (03_apply_batch.sql), conflict confirm for others' newer changes, visible toast when history capture fails.

## 2026-10-03 — Review fixes
- Outline: stale "Show Outline" guard (req token + subject check); header-image × waits for autosave and is versioned ('Removed image'); history commit awaited; saveOutlineEdits try/finally; duplicate sibling titles blocked with a clear toast; editor read-only during Undo / Extract / Restore.
- fetchLiveBibData is read-only (healKeys only on Extract) + newest-request guard (refreshLiveBib).
- CollectionPanel: commit awaited; Lesson `contentsWasString` keeps text type; Present fails loudly on objectives with no segment; per-row saved baseline on partial failure; read-only during Undo / Restore (HistoryPanel `onBusy`).
- ArchivePanel shows load errors; spliceAtPath takes the box-id step prefix from the same step.
- SQL to run (user): versions/04_harden.sql, segments/06_reparent.sql (move topic/chapter keeps its row).

## 2026-10-03 — Collaboration (app-only, no schema change)
- `src/utils/collab.ts`: `seenMark` / `savedByOthersSince` (conflict check from Aura_Versions), `useSubjectRoom` (Supabase Realtime channel `aura-subject:<id>`: presence + 'saved' broadcast; nothing stored).
- Outline + CollectionPanel: ask before overwriting someone else's newer save ("Load theirs" keeps option); live reload when others save (or warning if dirty); `engine/Presence.tsx` avatars + "X editing here".
- Edit lock (presence-based): one editor per scope (`mode:chapterId` or `outline:<source>`). First on the scope holds it; others view-only (LockChip "X is editing · view only") until holder leaves / idle 10 min, then auto-reload + "you can edit now". Newcomers claim after existing holders (clock-skew safe). Waits ≤5s for presence, then falls back to the save conflict check.
- Edit requests (collab.ts §5, Presence.tsx RequestEditButton / EditAskModal): viewer asks holder; holder modal (Save & give access / Decline · 1 hour / 60s no answer = allow). Holder saves first via `room.setFlush(scope, fn)` (Outline + CollectionPanel register); handover only if save succeeds. Requester takes over at 75s if the holder's tab never answers. Takeover = claim at holder.since − 1. Decline cooldown in localStorage on both sides. One request at a time ("X has already asked").

## 2026-10-03 — Blank media fields + "Segment" labels (frontend only)
- `contentJson.tsx`: Present segment contents always show Notes / Images / Videos / Embeds; Lesson part contents always show Videos / Embed (virtual `[key, []]` in `arrangeFields`).
- An empty list among these renders one blank entry (`blankEntry`: `{title,url}` / note `{title,points}`); typing writes the whole entry via `onSplice`. Untouched → nothing written.
- Labels: "Objective N" → "Segment N", Present list header "Segments". Stored keys unchanged.
- Applied workspace-wide (JSON viewer, all modes): null/missing values render as editable empty boxes (`Leaf`); any empty list shows one blank entry — `blankEntry` → same-named list elsewhere in the data (`sampleBlank`) → `NAMED_BLANKS` → else one blank text box. Written only when typed into.
- Image / file fields: every `fileUrl` (any mode) gets Upload / × (`ImageUrlField`, R2 folder from nearest section: videos / read·images / embed, else `Resources/Files`). `IMAGE_KEY` also covers `readImage`, `thumbnail(Url)`. Practice/Quiz questions and step-by-step steps always show an Image URL field (virtual, written only when set).
- Annotate for Lesson Read slides (`read` / `readSections` / `readImage`+`readAnnotations`) and Present segment Images: "Annotate image" bar above Annotations opens `SlideAnnotateModal` (click to add pin, select → edit Title / Comment, Move, Remove). Stored as `{ index, title, comment, position: "Col N × Row N" }` on the slide's gridLayout grid (40×28 / 28×40). Annotations always shown (virtual) on those items.
- JSON viewers (all modes): removed every "X under Y" header (e.g. "Units under Science" → "Units"): `jsonView.tsx` (outline, 4 spots) and `contentJson.tsx` `listLabel`.
- TEMP "Capture JSON" button (Outline header in `EnginePage.tsx`, every CollectionPanel JSON view): downloads `{ meta, structure, raw }` — `structure` = each field with stored key + viewer label + type, `stored:false` for viewer-offered blanks, `shown:false` for hidden keys (`captureJson` in `contentJson.tsx`). Remove once the schema is mapped.
- Outline Expand/Collapse menu: Headers and Segments are the same depth (FOLD_LEVELS.depth) — expanding one no longer opens/changes the other.
- Capture: every list item gets `index_id` (1-based within its list; option letters A/B/C… → 1/2/3, incl. {a,b,c,d} maps) and `address` ("Unit 1 › Chapter 3 › Topic 2 › Header 4"); lists marked `numbered: true`.

## index_id in stored Outline (approved 2026-10-03)
- User approved storing `index_id` in `Aura_Source.final_structure` (JSON content only; no table/column changes).
- `src/utils/outlineIndex.ts`: `withIndexIds` numbers units, chapters, topics, headers (`data`/`headings`) and segments 1,2,3 within each list; `hasIndexIds` checks.
- Applied at every frontend write of final_structure (EnginePage, BibliographyAuthorPage, TopicListPage) so autosave renumbers. Hidden in viewers (normalizeOutline drops it).
- `engine/IndexOutlinesButton.tsx`: # button next to Preview/JSON/Files (Outline mode). Lists subjects with a non-empty outline, Submit numbers the chosen ones (re-reads first, History version "Added index_id").
- Not covered: the `aura-generate-bibliography` edge function (backend, off-limits) — its writes get numbered on the next app save.
- Outline save now copies header **content** and **comment** edits back to `Aura_Bibliography.content` / `.comments` (same per-topic shape as images: `col[fileId:position][topicId] = { topicTitle, content|comment }`), so Extract no longer overwrites them. Emptied values remove the entry. Segments unaffected (Outline-only).

## Outline header dropdown (2026-10-03)
- Header title in the Outline JSON viewer is a dropdown of the subject's Library headings (`Aura_Bibliography.heading_index`, grouped by file). Headings already used in the topic are disabled.
- Picking fills content (content store, else markdown slice), comment and images like Extract would. [+]/[×] add/remove headers; empty list shows "Add header".
- `saveOutlineEdits` rebuilds `topic.data` in draft order, matched by `fileId:position`; unpicked blanks are dropped; Bibliography copy-back covers new headers.

## Outline standard shape (2026-10-03)
- `src/utils/outlineSchema.ts`: `OUTLINE_SCHEMA` + `toStrictOutline` fill missing fields per level (unit/chapter/topic/header/segment), keep values and unknown fields, never invent ids.
- Applied inside `withIndexIds`, so every outline write and the bulk button (now "Update outlines to the standard shape") produce it.

## Outline: add / remove units, chapters, topics (2026-10-03)
- Draft units/chapters/topics carry a hidden `id` (stored id, or `~ui.ci.ti` when stored without one). `outlineNewItem` makes blank ones with fresh ids; [+]/[×] sit beside their name box (`owner` prop; [×] confirms when it has children).
- `saveOutlineEdits` rebuilds the whole outline in draft order, matching stored items by id; `~` ids get minted and swapped back into the draft after save.
- New unit/chapter/topic come pre-filled one level down to segments/headers (newUnit → newChapter → newTopic → newHeader + newSegment).

## Outline schema = single source of truth (2026-10-03)
- `src/utils/outlineSchema.ts` now holds: `OUTLINE_FIELDS` (every field per level, role system / pick / content — ids and index_id are system; header id = coordinates fileId:position, picked), `OUTLINE_SCHEMA` defaults, `outlineId`, and the viewer's blank builders `newDraftUnit/Chapter/Topic/Header/Segment`.
- EnginePage imports them (its local copies were removed).

## Practice / Quiz — standard question shape (2026-10-03)
- `src/utils/questionSchema.ts`: question source of truth (`newQuestion`, `toStrictQuestions` → unique `q_xxxxxxxx` ids + `index_id`).
- CollectionPanel: empty chapter shows timelimit + one blank question; [+]/[×] on each question; saves write strict questions (first save inserts the row).
- `engine/IndexQuestionsButton.tsx` (#, Practice/Quiz modes): bulk-updates existing Aura_Practice / Aura_QuizBank rows; each write kept in History.
- questionSchema.ts is now the single source for Practice/Quiz: `toDraftQuestion` (load), `toDraftQuestionChapter` (editor chapter: timelimit + ≥1 question), `toQuestionRowPatch` (save). CollectionPanel only calls these.

## Present — standard shape (2026-10-03)
- `src/utils/presentSchema.ts`: PRESENT_FIELDS, blank builders, `toStrictPresentation` (id + index_id on notes/images/annotations/videos/embeds; old `index` renamed to `index_id`; questions via questionSchema), `hasStrictPresentation`.
- Applied in `saveSegmentPresentation` (segments.ts) — every presentation write. ObjectivesPage carries item ids through its editor; CollectionPanel draft is strict on load, [+] uses schema builders; contentJson hides id/index_id. Readers accept `index_id ?? index`.
- `engine/IndexPresentationsButton.tsx` (Present mode): bulk update of Aura_Segments.presentation, kept in History.

## Lesson — standard shape (2026-10-03)
- `src/utils/lessonSchema.ts`: LESSON_FIELDS, blank builders, `parseLessonContents`, `toStrictLesson` (readSections/readImage+readAnnotations → read; r2Url → fileUrl; provider dropped; id + index_id on videos/read/annotations/embed; questions via questionSchema; always an object, never text; video1Questions kept for the edge function), `hasStrictLesson`.
- Writers: CollectionPanel (Lesson save) and ChapterEditor (upsert) both go through toStrictLesson; ChapterEditor carries ids and parses text rows. Readers accept `index_id ?? index`.
- `engine/IndexLessonsButton.tsx` (Lesson mode): bulk update of Aura_Lessons.contents, kept in History.

## Follow-up frontend bug audit (2026-10-03)
- Present drafts now retain each segment's permanent row id as hidden `id`; saves compare and match segments by that id, not their list position. Missing, foreign or duplicate segment identities block the affected part's save.
- `hasStrictQuestions` now rejects missing/non-array lists, non-string options, invalid answer indexes, malformed image URLs and whitespace-padded ids. Normalization resets invalid answers even for empty option lists.
- Present/Lesson bulk-update readiness checks now verify required content fields, nested annotations/questions and matching layout/grid references, rather than accepting items just because they have ids and indexes.
- Focused schema assertions passed (normalization idempotence, malformed data rejection, legacy Lesson migration). In-app testing still needed for Present edits/reloads and bulk updates.
- Still open: fully cleared Present/Lesson entries remain stored; Resource has no dedicated schema. This audit does not change backend schema, SQL or edge functions.
- Present partial-save fix: each changed segment is saved separately; History keeps the before-copy of every segment that saved, even when another failed (CollectionPanel Present save).

## Validated audit fixes (2026-10-04, frontend only)
- Confirmed a collection-save temporal-dead-zone error: the local `mark` function shadowed the conflict-check ref. Renamed it to `markSaved`.
- Collection saves now have a synchronous overlap guard and exception cleanup. Partial successes retain their row ids and saved baseline across retries; successful Present segments are not rewritten after a sibling fails. Unexpected errors preserve History for earlier successful writes.
- Collection row updates and segment presentation updates require a returned row, so zero-row/RLS-filtered updates cannot report success. Newly inserted question rows explicitly warn that creation cannot currently be undone.
- History insertion exceptions warn without failing a successful content save. Failed conflict queries block save/Undo/Restore instead of treating unknown conflicts as none; Undo of another user's change still asks for confirmation.
- Handover refuses timed-out/incomplete saves and newer unsaved edits. Unanswered network requests no longer force takeover. Idle editors keep their claim while they have unsaved edits. These are cooperative frontend protections, not database-enforced locks.
- Outline saves have a synchronous overlap guard; failed Bibliography synchronization is reported as a partial save and remains dirty for retry. Removal confirmations are invalidated when their target/path changes.
- Bibliography Markdown no longer executes raw HTML (`skipHtml`; normal Markdown/GFM remains supported). StepWise KaTeX no longer uses `trust: true`. Custom raw-HTML formatting is intentionally not rendered; MathJax fallback and other HTML sinks still require further validation.
- Validation: baseline and patched Vite production builds passed via `node node_modules/vite/bin/vite.js build`; existing large-bundle warnings remain. Executed focused mocked-save assertions covering exception cleanup, overlap prevention, partial first-create retries without duplicate inserts, and error/success states. Question/Present/Lesson schema idempotence, stable-id and index-renumbering assertions passed. History transport-error warnings, fail-closed conflict queries, Markdown raw-HTML blocking and untrusted KaTeX link checks also passed.
- Full TypeScript checking remains unsuccessful: the checked-in config has incompatible `baseUrl`/project-reference settings, and an isolated diagnostic config exposes missing declarations, Deno frontend-inclusion errors and other application typing errors. No claim of a clean typecheck or live database/browser validation.
- Backend source is under `src/app/supabase/functions/`, not root `supabase/functions/`. Gemini chat, R2 upload, audio generation and practice-generation source lack caller identity checks; chat/upload source recommends `--no-verify-jwt`. Deployed gateway protection is not established. Segment SQL grants anonymous reads; deployed RLS is unverified. Version SQL captures the current values for Restore, but not Undo.
- No SQL, edge functions, table/schema changes or database writes were performed by this audit. Further backend work requires explicit scoped approval and actual database verification before drafting fixes for review/run by the user.
- Still open: deployed auth/RLS and authorization, database-enforced concurrency/locks and Practice/Quiz uniqueness, reversible Undo and creation history, remaining renderer security validation, cleared Present/Lesson-entry semantics, legacy-id churn outside checked schema paths, dedicated Resource schema, automated tests/CI/error tracking, and authenticated end-to-end Archive/Restore/upload/save checks. Do not describe this as enterprise-ready.

## Backend audit verification approval (2026-10-04)
- User selected "Approve verification and scoped fix proposals". Scope: read-only verification first, then proposals for AI/upload authorization, deployed RLS, uniqueness/concurrency and reversible Undo/creation History against verified database details. No execution/deployment authorization.
- `supabase/sql/audit/01_verify_read_only.sql` produces one JSON metadata report inside an explicitly read-only transaction, with timeouts and a final rollback. It inspects actual Aura tables and their FK parents, columns, policies, grants, constraints, indexes, triggers and relevant function definitions; it does not query application content rows or execute application functions.
- Local PostgreSQL-parser validation passed: exactly a read-only transaction start, two local timeout settings, one SELECT and a rollback; all referenced relations are catalog tables/views or the query's CTEs, with no write/call/DO/SELECT-INTO nodes. The SQL was parsed only, not executed; deployed catalog compatibility/results still await the user.
- Run the whole file in the intended project's Supabase SQL editor and export `verification_report` without truncating its function definitions. Check the report for any hardcoded credentials in function bodies/defaults/settings and redact credential values before sharing; do not share API keys, tokens or environment-secret values.
- SQL cannot establish deployed Edge Function JWT settings or code version. Also supply the deployed JWT-verification settings and confirm whether deployed code matches this checkout for `gemini-chat`, `r2-upload-url`, `r2-delete`, `aura-generate-audio`, `aura-generate-practice-questions` and other content-generation/upload functions. Current database metadata and deployed function settings remain unverified until supplied.
- Next proposals depend on these results: preserve intentional student/public preview access while restricting unpublished source/presentation material; enforce actual ownership in AI/upload routes; inspect uniqueness before duplicate preflight/constraint proposals; design atomic saves/lock leases and reversible History with existing signatures/ownership rules. No destructive deduplication, guessed-schema migrations or backend fixes have been prepared/applied.

## Database-report validation and first proposal (2026-10-04)
- Located the user's `verification_report.txt` in the project root. It is a Markdown-table export; decoded its table escaping in memory without modifying the supplied file. Parsed the complete JSON: report v1, collected `2026-10-04T00:14:48.627561+00:00`, PostgreSQL 17.6, read-only transaction. All ten expected tables exist; 21 relations, 252 columns, 68 policies, 85 constraints, 114 indexes, six triggers and 30 relevant function definitions were supplied. This verifies the supplied database snapshot, not direct agent database access or deployed Edge Functions.
- Corrected the duplicate-row finding: Practice and QuizBank each have a valid, ready unique index on their NOT NULL `chapter_id`. No duplicate-cleanup/uniqueness migration is needed on this snapshot; concurrent first creation can still cause a unique-conflict UX/save failure rather than duplicate rows.
- Confirmed unrestricted anonymous segment SELECT: `aura_segments_anon_select` has `using true`, and anon has table SELECT. It has no archive/publication filter, and row access includes source and presentation. Whether this is an unintended disclosure depends on the intended public-preview contract; do not remove public previews blindly.
- History already has authenticated teacher-ownership RLS; `aura_versions_apply(uuid,text,text)` is SECURITY INVOKER, locks its version rows and applies a batch atomically. Broad anon/PUBLIC RPC EXECUTE/table grants alone do not establish a History RLS bypass. However, application roles have unnecessary History privileges, including TRUNCATE, which is not governed by row policies; no claim that PostgREST exposes a TRUNCATE route.
- The deployed History function captures current entity values only for Restore, not Undo. The pruning trigger retains 100 batches/7 days per subject/scope when inserting; this trigger alone does not guarantee time-based expiration without further writes. No entity-subject/scope validation beyond table whitelist/subject RLS is present in the supplied History definitions. These require separate remediation design.
- No lock/lease/revision tables or matching RPC signatures appear in the supplied Aura table/public-function inventory. This does not exclude controls in other schemas or infrastructure. Ownership is actually defined by `Aura_Teachers.id = auth.uid()` and membership in its `subjects` JSON array via `teacher_owns_subject`; proposals must reuse the verified helper rather than invent a `teacher_id` relation.
- Prepared `supabase/sql/audit/02_history_privileges_proposal.sql` for review only. It checks existing History RLS/policy and the invoker RPC, removes anonymous/PUBLIC History access and unnecessary authenticated table privileges, limits History apply RPC execution to authenticated (leaving existing privileged service access), and removes application-role direct EXECUTE on History trigger functions. PostgreSQL triggers continue firing without caller EXECUTE grants. No content rows, public-preview policy, table shapes or function bodies are changed by this proposal. Nothing executed/deployed.
- Local PostgreSQL parsing of the proposal passed; its outer statements are transaction controls, local timeouts, a metadata-only DO guard and GRANT/REVOKE statements. The DO body has not been compiled/executed against a database. Assertions against the supplied report passed for table presence, NOT NULL chapter ids and valid unique chapter indexes, History RLS/invoker security and unrestricted anon segment policy. No frontend code changed in this report-validation step.
- Remaining decisions/evidence: define permitted public Segment fields/audience before the RLS proposal; obtain deployed Edge Function JWT verification settings/code versions; then design reviewed atomic-save/lease and reversible-history proposals with rollback and validation checks. Do not apply this SQL or edit/deploy Edge Functions automatically.

## Public-preview testing decision (2026-10-04)
- User requested "public previews for now because we are testing the app". Preserve anonymous preview availability; do not replace it with teacher/enrolled-student-only access or disable previews during testing.
- No Segment RLS changes have been prepared/applied. The verified current policy still exposes full Segment source/presentation rows, including archived records. Anonymous preview availability is not evidence that source/presenter fields have been made private, nor authorization to publish secrets or sensitive production data. Field-level preview boundaries remain separate from this audience decision.
- The History-only privilege proposal does not alter Segment/student/public-preview access. AI generation, upload signing, deletion, editor writes and History should still require appropriate authenticated authorization; public read previews are not permission for anonymous paid AI or mutation endpoints.
- Keep production access hardening on the remaining-work list; the testing decision does not make the application enterprise-ready or authorize executing/deploying backend proposals.

## Import formats aligned with Engine schemas (2026-10-04)
- User requested that other pages' JSON import Expected Format include the structures added to Practice/Quiz, Outline, Lesson and Present. This is frontend-only; no table/SQL/Edge Function changes or agent database writes.
- `src/utils/importFormats.ts` builds shared author-facing examples from the current question/Outline/Present/Lesson blank schemas/builders. Permanent item ids, stored per-list index_id and derived gridReference are omitted from author/AI templates; source header ids are required reference picks, and Present's one-based segment index is a routing selector, not a stored item index_id. AI prompts identify system-managed fields and prohibit invented media URLs.
- Updated standalone Practice/Quiz Bank/quiz-question imports, ChapterEditor's inline question/part import sheets, Bibliography/Outline import, Lesson-part/overview/read/checkpoint imports and Segment presentation/annotation imports. The unit/chapter planning-metadata importer is a separate existing format, not the Outline/source importer; Resource templates are deliberately unchanged for the user's later resource work.
- Shared question import now uses questionSchema normalization, preserves valid imported ids, repairs duplicate ids, rejects fractional/invalid answers and non-string/oversized options instead of silently truncating them. PracticeDetail and QuizBankPage save through toStrictQuestions so their hidden index_id values refresh like Engine saves. The separate Aura_Quizzes question importer keeps its existing stored field contract.
- Shared `lessonPartImport.ts` handles canonical part contents with videos/questions, read/slides/annotations/questions, embed and practiceQuestions plus legacy flat video/read aliases. It converts portrait/landscape grid positions into editor coordinates and retains nested ids. ChapterEditor's type/blank/legacy conversion now consistently uses its actual `embed` field so imported embeds reach the editor/save path.
- Present import accepts full material lists and legacy notes, or nested contents/presentation, but never writes segment source/title/order. Existing segment targets are validated before applying; append adds supplied lists, replace can clear a supplied list, and omitted lists remain unchanged. Source segments must still be created/edited through Outline.
- `outlineImport.ts` accepts title/headings/segments, raw outline arrays and unit/chapter/data/topic/headers aliases. The Bibliography author importer carries imported source segments and header image buckets through the existing save path; stored node ids are reused where supplied/matched, new segment ids are generated once. Header references must use real source header ids only, not coordinates; internal stored coordinates come from source lookup.
- Read and presentation-annotation importers accept canonical annotations/fileUrl/url/gridLayout plus legacy annotators/imageUrl; portrait conversion uses 28 columns/40 rows, and annotation ids survive staging. Lesson overview templates no longer suggest editing source objectives from Lesson.
- Focused runtime assertions passed for example/schema-field coverage, hidden system fields, current/legacy imports, retained nested identities/media/questions, malformed input rejection, portrait positioning, Present routing validation, and actual append/replace/omitted-list merge behavior. Vite production build passed; final verification after all edits is tracked below. Isolated TypeScript diagnostics contain no errors in new helpers/import pages or the Present merge; the repository still has existing declaration/config/editor typing issues, so no clean full typecheck is claimed. No authenticated browser/database round-trip was performed.
- Final production build after all import changes passed (`node node_modules/vite/bin/vite.js build`, 26.48 seconds), with existing bundle-size warnings. Additional assertions passed for legacy JSON-text Lesson contents and rejection of invalid/null contents rather than silent data loss. No resource format or backend changes were included.

## Bibliography header-id import correction (2026-10-04)
- Restored Expected Format, AI prompt and placeholder to title/chapters/topics/headings with source header ids, retaining the new segment structures and optional header content/comment/images.
- Header references accept nonblank strings or objects with id. Coordinate-only references and coordinate fields on header objects are rejected; source details resolve exclusively through the loaded source heading lookup, without inventing fallback nodes. Stored Outline coordinates are unchanged.
- Focused runtime assertions passed for header ids, retained metadata/segments and coordinate-reference rejection. This is frontend-only; no backend changes or database writes were performed.

## Authoring save identity parity (2026-10-04)
- User approved targeted frontend ID parity, excluding Resource authoring. No backend/schema/SQL/function changes or database writes were made by the agent.
- `editorIds.ts` assigns missing/duplicate draft identities without changing editor fields or adding stored indexes. Lesson part row IDs remain UUIDs. Lesson and Present saves retain nested identities in editor state before writing, including failed-save retries; stored list indexes/defaults remain the responsibility of the existing schema normalizers.
- Practice and Quiz Bank also retain repaired question identities before saving. Scheduled Quiz saves now use the shared question schema and retain normalized identities; new questions receive an ID at creation.
- Outline schema normalization repairs missing/duplicate node and segment IDs, never header references. Bibliography restore/cache/import paths retain repaired identities. Its manual-save serializer now preserves node IDs, segments and source-header content/images/comments like its existing autosave path instead of dropping IDs/segments. ID-only Bibliography import examples are unchanged; imported segments without supplied IDs retain title-based merge matching.
- Focused in-memory assertions passed for repeated-save identity stability, nested identities, UUID lesson row IDs, duplicate repair, reorder stability, source-reference preservation, schema defaults and import title matching. No authenticated browser/database round-trip was performed.

## Practice/Quiz Bank autosave-loop regression (2026-10-04)
- User reported continuous Practice autosaves after the identity-parity patch. Root cause confirmed: each save unconditionally replaced questions with a newly allocated array, triggering the question-dependent autosave effect again. Quiz Bank shared the same code pattern.
- `withPermanentIds` now returns the original array/items when no identity changes are necessary. Both question save handlers update editor state only when IDs were repaired. Valid permanent IDs and saved index refreshes are unchanged; no backend or Resource changes.
- Focused assertions executed each page's actual identity-update block repeatedly: valid questions caused zero state updates; missing/duplicate/legacy IDs caused one repair update, then no further updates across repeated saves. Full authenticated browser/database verification remains user-side.

## Bibliography topic segment editor (2026-10-04)
- User approved exposing segment editing in Bibliography/Outline. Added `BibliographySegmentsEditor.tsx` under each expanded topic, with schema-built blank segments, title/source content/comment, content/question image URLs and uploads through the existing R2 uploader, up/down ordering and confirmed segment/image-reference removal.
- Item IDs stay hidden and survive edits/reordering. Functional updates target the current topic/segment state, including upload completion. Existing Outline Save/autosave/Extract serializers already carry segments through `withIndexIds`; no Present/source-header import contract or backend changes were made.
- Headless Chromium checks against the actual component passed for add, field edits, image URLs, stable IDs on reorder, cancellation and confirmation of removal, with no uncaught runtime errors. Live R2 uploads and authenticated Outline save/database synchronization were not executed.

## Compact blue Bibliography segment rows (2026-10-04)
- User requested matching the existing topic header rows instead of a labeled/card-based segment editor. Replaced the segment cards with compact title/comment rows, blue bullets and comment writing, subtle reorder/remove controls and an icon-only add control. There is no visible Segments heading or source/image form.
- Positioned the rows inside the topic alongside the existing headers. Source content/image data remains stored and untouched when titles/comments are edited; IDs and the existing save path are unchanged. Removals remain confirmed.
- Headless Chromium checks passed for title/comment editing, absence of section headings, preservation of hidden source/image values, addition and identity-preserving ordering.

## Clickable Bibliography segment panes (2026-10-04)
- User requested matching the clickable header-title pane interaction for segment titles. Segment row titles now open a right-side drawer matching the header drawer's dimensions, backdrop, animation and content/comment/image toolbar pattern, with blue segment accents.
- Drawer edits target the existing segment ID in its current topic through functional state updates; they do not use source-book header references, touch Present or change backend code. Content renders as Markdown; source content/comments/image references remain on the Outline's existing save/autosave path. Image uploads reuse the existing uploader.
- The drawer is portaled to the document body to avoid topic-container clipping. Close button, backdrop and Escape dismiss it. Browser assertions passed for opening, source/title/comment/image-URL edits, stable ID, close/reopen and Escape without runtime errors. Live uploads and authenticated database writes were not performed.

## Segment pane reading layout (2026-10-04)
- User requested clearer comment/content presentation. The segment pane now separates comments in a blue-tinted callout from a labeled, generously spaced source-content section, preserving comment line breaks.
- Added explicit Tailwind Markdown typography for headings, paragraphs, lists, links, quotes, code and horizontally scrollable tables instead of relying on unconfigured prose typography classes. Content images use responsive framed figures. This is display-only; stored data, IDs and save/upload handlers are unchanged.

## Auto-fitting segment source-content input (2026-10-04)
- Source-content textarea now grows/shrinks to its measured content height on edits, width changes and font loading, without an internal scrollbar. The outer pane remains scrollable for content taller than the screen. Comment input and stored data/save handlers are unchanged.

## Engine-style segment image fields (2026-10-04)
- Content/question image controls now use bordered image-reference fields with adjacent × buttons and a blank upload field with an Upload button. Removed the separate Image URL add action. Upload supports multiple images through the existing uploader; successes append to the current segment/category without overwriting the other bucket.
- Removal remains confirmed and removes only the reference, not the storage object. No backend/storage-delete behavior was added. Browser checks use a mocked uploader; live R2 behavior is not claimed verified.

## Header comment/content reading parity (2026-10-04)
- Header drawer now matches segment reading presentation: a separate blue comment callout with preserved line breaks, Source content heading and roomier Markdown typography. Existing source/highlight/comment/image controls remain intact.
- Opening a header from a topic retains that topic context so its comment/content override appears rather than an unrelated topic's material. Navigation-only opens show available topic comments with topic labels; explicit toolbar topic selections take precedence. No backend/save data-shape changes.
- Focused assertions passed for clicked/selected-topic comment resolution, navigation comment lists and JSX compilation. Authenticated live header rendering remains user-side verification.

## Topic-scoped header pane controls (2026-10-04)
- User clarified that topic-row header clicks must retain that topic for editing, while navigation-pane clicks remain unscoped. Content/comment/image toolbar actions now preselect the clicked topic and skip topic pickers, loading the corresponding content/comment drafts. Scoped controls close other edit panels like the segment pane.
- Navigation clicks continue to clear topic context and use the existing topic-selection UI. The reading-area tailored comment callout is shown only for a header opened from a specific topic, not navigation opens. This supersedes the earlier navigation comment-list display.
- Assertions executed the actual toolbar-handler bodies for scoped content/comment/image actions and navigation resets; all passed. Existing save destinations, source header references and backend code are unchanged.

## Auto-fitting header and segment pane fields (2026-10-04)
- Header content/comment editors and segment pane content/comment editors now use shared `AutoFitTextarea.tsx`, fitting their full text on initial display, edits, width changes and font loading. No nested textarea scrollbar or manual resize is required; the outer drawer remains scrollable for content taller than the viewport.
- Existing field styling, topic targeting and save handlers are unchanged. Browser checks verify loaded long content, growth/shrinkage and narrow-screen refitting without internal overflow.

## Header highlight selection regression (2026-10-04)
- User reported selecting text no longer appended into the topic content editor. Root cause: the selection handler rejected `isCustom` content; topic-context reading now correctly displays existing overrides, exposing that restriction.
- Removed the custom-content restriction and now map selections against the displayed Markdown, not always the original source. Highlight-mode styling applies to either source or custom content. Selection ranges must start/end inside the content area, preventing unrelated pane selections from being appended.
- Assertions executed the actual selection-handler body for original/custom content, displayed-Markdown mapping and rejecting outside selections. No save/backend changes; authenticated browser verification remains user-side.

## Original-source highlight workflow correction (2026-10-04)
- User clarified that opening Content must keep original source available to select, not switch the reading area to saved custom content. While highlight editing is active for a topic, the source preview now displays original source; saved custom material stays in the draft. Outside highlight mode, topic-specific reading remains unchanged.
- Removed automatic whole-source draft prefill when no override exists, which caused selected text to be ignored by duplicate-line detection. Source paragraphs are not noise-filtered during highlight mode so short text is selectable.
- Browser regression harness uses the actual display-selection, selection-handler and draft-append code with real DOM ranges for both existing-override and blank-draft cases. It checks original-source visibility and selected-text insertion without full-source prefill; raw-Markdown selection mapping is mocked in this harness.

## Header image-field parity (2026-10-04)
- Header pane now matches the segment image fields: Content images and Question images are shown together, each with bordered reference rows, adjacent × buttons and an empty Upload field. Replaced the old category toggle/thumbnail-only controls.
- Retains existing header/topic selection and bibliography image persistence/upload functions. Added confirmed reference-only removal (no storage deletion) and upload busy-state cleanup. Source/highlight/comment behavior is unchanged.
- Browser harness renders the actual extracted header-image UI with mocked upload/save/confirmation services, checking correct topic/header targeting, upload bucket isolation, cancelled/confirmed removal and preservation of the other bucket. Live R2/database calls were not executed.

## Deferred Zod implementation — ask after Resources is complete
- User explicitly deferred all Zod work until Resources is completely finished in both the content Engine and Resource authoring page, including agreed schema, editor/import/save parity and verification. Do not install Zod or implement its validators before then.
- Once that Resource work is confirmed complete, proactively ask the user whether to proceed with the planned Zod implementation. This reminder is not approval to implement it; obtain explicit approval first.
- Proposed scope: shared runtime validators for Outline, Questions (Practice/Quiz), Present, Lesson and the completed Resource schema, used consistently by the Engine and authoring pages. Prioritize validation of AI responses and JSON imports before applying them, then normalized save payloads.
- Separate input, editable-draft and stored-data validation so correctly shaped blank fields remain allowed during editing. Preserve existing permanent IDs, generate IDs only for new/missing items, refresh hidden per-list index_id values on save, and keep source header IDs as references. Outline continues to own segments; Present edits only presentation material.
- Retain deliberate legacy adapters/default normalization; do not silently strip useful fields, rewrite existing content or regenerate valid IDs during validation. Provide actionable field-level errors. AI correction retries may be discussed, but must be bounded and revalidated before applying output.
- Zod checks structure and business rules, not factual/educational correctness or database authorization. No backend, SQL, table/column, Edge Function or deployed-data changes are authorized by this deferred plan.

## Deferred orchestration — revisit after Zod is complete
- After approved Zod implementation is complete, remind the user to revisit the Vertex AI Analyze → Confirm → Generate → Validate → Review → Apply workflow documented in `plans/background-i-m-building-staged-anchor.md`. This is separate from requesting Zod approval after Resources; obtain approval before implementing additional workflow features or orchestration functions.

## Legacy Resource schema foundation (2026-10-04)
- Shared `resourceSchema.ts` supplies Legacy object-list blanks, permanent hidden IDs and save-time per-list index_id normalization across Engine and Resource authoring. Primitive lists retain their existing shapes. Other cartridges remain unchanged.
- Read-stage edits preserve existing section metadata and MCQs and use the shared draft rather than overwriting prior edits. Resources is still in progress: full authoring/editor/import parity and verification remain before requesting Zod approval.

## StepWise worked-example key rename (2026-10-04)
- Approved canonical keys: `understand_this`, `follow_this`, `know_this`, `remember_this`, replacing `description`, `explanation`, `emphasis`, `warning` only in worked-example steps under `step_by_step_understanding[].example` (object or array).
- Shared scoped normalization accepts legacy keys, preserves values/IDs/indexes/references, and rejects differing old/new values before save/import. Engine, Resource authoring/simulation, generation answer structures, explanation links, image pins and PDF readers support the new keys. Guided-practice explanations, question explanations and topic explanation_points stay unchanged.
- Run `supabase/sql/audit/03_stepwise_key_rename_verify_read_only.sql` and share results before preparing bulk migration SQL. No migration has been written or run; existing stored personas/history require verification before proposing changes. No Zod or orchestration work is authorized by this rename.
- Verification passed: production Vite build; executable assertions for singleton/array examples, unchanged identities and references, idempotence, JSON-string storage, empty values, conflict rejection before database access, successful save payloads, actual Engine reference-dropdown logic, and canonical generation prompts. SQL was checked for read-only statements but not executed. Authenticated browser/database verification remains pending.
- User-run verification reports 31 resources stored as JSON objects, 71 worked steps, 71 occurrences of each old key, zero canonical-key occurrences, zero conflicts and zero malformed example-step arrays. Examples include 13 singleton objects and 23 arrays. User also verified Aura_Personas.instruction_payload and answer_structure are jsonb; persona values and history storage have not been inspected for migration.
- Prepared `supabase/sql/audit/04_stepwise_key_rename_review.sql` for review and user execution only. Default approval value false previews backups and before/after documents without updating Resource rows. After a durable Aura_Resources export and review, the user can change it to true to apply the transaction. Runtime column-type check, write lock, conflict rejection, row-count and full-content postchecks protect application. Only content changes; any existing update-trigger side effects must be considered during review. Personas/history remain untouched. No SQL executed by the agent.
- Reviewed user-run preview in `Newsample.txt`: PREVIEW_ONLY, 11 affected resources, 11 matching backup rows and 71 worked steps. After decoding Markdown table transport escaping, executable checks confirmed every complete after document exactly equals the scoped frontend transformation of its before document; each of the four keys has 71 old occurrences before and 71 canonical occurrences after. All content, identities, references and unrelated fields are preserved. Preview is reviewed; user-side durable backup, apply run and post-apply verification remain pending. The agent has not executed SQL.
- User confirmed a durable Resources export and requested the approval flag be changed to true. User-run result in `This is a new.txt` reports APPLIED for 11 resources and 71 worked steps. Executable review confirms 11 matching backups, each full after document equals the scoped transformation, all four canonical keys occur 71 times, no old keys remain in the reported worked steps, and no content drift occurred since the reviewed preview. Independent post-apply read-only verification and authenticated UI checks remain pending; personas/history are unchanged by this migration. The agent did not execute SQL.
- Independent user-run post-apply report in `Newfudget.txt` confirms 31 resources, 71 worked steps, zero occurrences of each old key, 71 occurrences of each canonical key, zero conflicts and no malformed example-step arrays. Storage remains JSON objects; example shapes remain 13 singleton objects and 23 arrays. Resource-content key migration is database-verified complete. Authenticated UI checks and any separately verified persona-template migration remain outstanding; Resources as a whole is still unfinished, so Zod approval is not due yet.

## Resource editor and save parity (2026-10-04)
- Resource checkpoint naming: user approved starting the discussed verification-first sequence for section-level `questions` → `mcqs`. Read-only inventory is `supabase/sql/audit/05_resource_checkpoint_keys_verify_read_only.sql`, scoped to overview/objectives/introduction/key_words and direct topics only. It separates Resources from persona answer structures, reports casing, dual-key conflicts and malformed structures/items, and inventories persona instruction references without rewriting prose. Exercise/Assignment, example internals, Guided Practice, other stages and history are excluded. Await user-run results before proposing migration SQL or implementing canonicalization. No SQL executed, data migrated or frontend behavior changed by this verification step.
- Reviewed user-run `checkpoint verification.txt`: all 31 Resource documents are JSON objects. Scoped renaming affects 30 Resources and 79 checkpoint owners (16 Overview, 63 topics), preserving 208 questions. There are 77 questions-only owners and two populated-questions/empty-mcqs owners in `Place Value to 10 000` (topic positions 0 and 1, three questions each); 68 owners already use mcqs, containing 203 questions. No unexpected checkpoint keys, conflicting populated lists, malformed checkpoint items or malformed topic containers are reported. Persona inventory is not migration-ready: five answer structures include three objects and two arrays, all reported persona identifiers are null, and Abigail templates still have eight scoped questions keys. Obtain actual persona column/identity details and inspect array-root templates before a separate persona proposal; repeated names are not safe update identifiers. Resource frontend canonicalization and reviewed preview SQL are the next steps; no migration or frontend edits were made while reviewing this export.
- Following explicit approval, Resource frontend canonicalization is implemented in `resourceCheckpointSchema.ts` and shared draft/import/save paths. Only direct section/topic checkpoint owners rename questions to mcqs; old aliases remain readable, identical dual lists deduplicate, an empty alias yields to the populated list, and differing populated lists/malformed lists/unexpected checkpoint casing block save. Question items, IDs and excluded Exercise/Assignment/example/Guided Practice fields are preserved. Readers across Legacy/StepWise/Concept Mapping and document preview share the compatible checkpoint reader; StepWise no longer concatenates duplicate aliases. Editor headings consistently read MCQs; missing optional lists are not inserted automatically, and an explicit Add checkpoint MCQs action allows creation in the shared editor. Resource generation gets a runtime scoped naming instruction; stored personas and persona editor/templates are untouched and deferred.
- Preview SQL is `supabase/sql/audit/06_resource_checkpoint_keys_review.sql`, defaulting to `(false, NULL)`. It validates live jsonb storage and scoped list shapes/casing, rejects conflicting populated lists, snapshots complete affected rows and before/after documents, preserves all unrelated JSON/identities, and returns a plan fingerprint. Later application requires separate user approval, a durable backup and an exact fingerprint from the reviewed preview; drift requires re-preview. SQL updates only Aura_Resources.content when enabled and checks update counts/full content; existing database triggers may have side effects. The agent has not executed SQL or applied a migration. Await the user-run PREVIEW_ONLY export before reviewing application.
- User supplied a truncated preview snippet: PREVIEW_ONLY, 30 affected Resources, fingerprint `f652badcac9d313188b5a3fb27c2eed6`. This confirms preview mode/count only, not full before/after preservation. Full output exceeds the user's sharing limit. Added `07_resource_checkpoint_preview_compact_read_only.sql`: an independent read-only reconstruction with exact full-plan fingerprint matching, malformed/conflict checks, root/section/topic/excluded-field preservation checks, exact checkpoint array preservation (including IDs, indices and order), expected 30/79/208 counts and a small per-resource hash manifest. Await the user-run compact report; keep application disabled and require durable backup plus separate approval. Personas remain deferred; no SQL executed by the agent.
- User-run compact checkpoint preview returned COMPACT_PREVIEW_VERIFIED with all ten checks true, no problems, 30 affected Resources, 79 checkpoint lists and 208 preserved questions. Supplied and independently reconstructed fingerprints both equal `f652badcac9d313188b5a3fb27c2eed6`. User explicitly confirmed a durable backup is saved and approved enabling application. Enabled only the approval row in `06_resource_checkpoint_keys_review.sql` with that exact fingerprint; the agent has not executed SQL. User execution and post-application verification remain pending; any fingerprint drift must stop application and require a fresh preview. Personas remain deferred.
- Local checkpoint verification passed: all 147 inventoried Resource checkpoint owners normalized, including the 79 rename owners with 208 preserved questions; optional defaults, identity stability, idempotence, string storage, object-key-order equality, conflict/malformed/casing guards and excluded scopes; mocked actual save service rejects conflicts before any database call and never deletes after a failed upsert; headless-browser rendering/editing/apply 