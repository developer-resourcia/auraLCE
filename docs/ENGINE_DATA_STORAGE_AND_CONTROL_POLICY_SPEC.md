# Forge Furnace / Content Engine — Data Storage, Lifecycle & Control Policy Specification

Version: 1.0  
Date: 2026-10-28  
Product: AuraForgeLCE — Forge Furnace / Content Engine  
Scope: End-to-end documentation of all storage layers (PostgreSQL, Cloudflare R2, Supabase Storage, Browser Storage, In-Memory State), the 6-Phase Outline Curriculum Architecture, Stage Read/Write/Sync Flows, Versioning/Restore/Archive Mechanics, and the Engine Data Control Policy.

---

## 1. Executive Overview & Storage Topology

The **Forge Furnace (Content Engine)** uses a **five-layer storage architecture** where **PostgreSQL (`Aura_*` tables)** is the authoritative system of record, **Cloudflare R2** stores binary/markdown media objects, **Supabase Realtime** provides live synchronization and collaborative presence, **Browser `localStorage`** persists UI workspace state and offline caches, and **React In-Memory State** holds active editing drafts and AI review sessions.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                    LAYER 1: REACT IN-MEMORY WORKSPACE STATE                  │
│  • Active Chat Messages (`messages`) & Stage Chat Map (`stageChatMapRef`)    │
│  • Active Stage Drafts (`outlineDraft`, `CollectionPanel.draft`)             │
│  • Active Outline Phase Cards (`activePhase1DomainReport`..`Phase5Report`)   │
│  • Review Sandbox Session (`useEngineReviewSession` / `snapshotMemoryCache`) │
└───────────────┬──────────────────────────────────────────────┬───────────────┘
                │ Hydration / Autosave / RPC                   │ Session / Cache
                ▼                                              ▼
┌───────────────────────────────────────────┐  ┌───────────────────────────────┐
│     LAYER 2: SUPABASE POSTGRESQL DB       │  │ LAYER 4: BROWSER LOCALSTORAGE │
│  • Curriculum Hierarchy & Trigger Chain   │  │  • `engine.workspaces`        │
│    `Aura_Source` → `Aura_Units`           │  │  • `engine.workspace.<id>.*`  │
│    → `Aura_Chapters` → `Aura_Lessons`     │  │  • `engine.savedFiles.<uid>`  │
│    → `Aura_Segments`                      │  │  • `aura:cache:v1:*`          │
│  • Stage Content Tables                   │  │  • `aura.editreq.*` cooldowns │
│    `Aura_Resources`, `Aura_Practice`,     │  └───────────────────────────────┘
│    `Aura_QuizBank`, `Aura_Bibliography`   │
│  • Engine Orchestration & History Tables  │  ┌───────────────────────────────┐
│    `Aura_OutlineWorkflows` (Phases 2–6)   │  │   LAYER 5: REALTIME SOCKETS   │
│    `Aura_EngineChats`, `Aura_EngineFiles` │  │  • `postgres_changes`         │
│    `Aura_EngineGenerations`               │  │    - `Aura_OutlineWorkflows`  │
│    `Aura_Versions`, `Aura_ReviewReceipts` │  │    - `Aura_EngineChats`       │
└───────────────┬───────────────────────────┘  │    - `Aura_EngineFiles`       │
                │ URLs & Object Keys           │  • Subject Room (`collab.ts`) │
                ▼                              │    - Presence & Lock Handover │
┌───────────────────────────────────────────┐  │    - `'saved'` Broadcasts     │
│  LAYER 3: CLOUDFLARE R2 & OBJECT STORAGE  │  └───────────────────────────────┘
│  • `Bibliography/Source/*` (PDF/DOCX)     │
│  • Parsed Markdown (`.md` via LlamaParse) │
│  • `EngineChat/*` (Syllabus/Ref Uploads)  │
│  • `Coursework/images/*` & `videos/*`     │
└───────────────────────────────────────────┘
```

---

## 2. Complete Database Table & Storage Inventory

### 2.1 Curriculum & Source Tables (PostgreSQL)

| Table | Primary Key / Identity | Key Columns | Role in the Engine |
|---|---|---|---|
| **`Aura_Teachers`** | `id` (`uuid`, matches `auth.users.id`) | `first_name`, `subjects` (`uuid[]`) | Authorizes which subjects a teacher owns (`teacher_owns_subject(subject_id)`). |
| **`Aura_Classes`** | `id` (`uuid`) | `name` | Groups subjects by class/grade in the Engine Subject Picker. |
| **`Aura_Subjects`** | `id` (`uuid`) | `name`, `class_id`, `status` | Top-level container for every Engine workspace selection (`selected.subjectId`). |
| **`Aura_Source`** | `id` (`uuid`) | `subject_id`, `created_by`, `name`, **`final_structure`** (`jsonb`), `updated_at` | **Single source of truth for the approved Outline.** Updating `final_structure` fires the database trigger cascade into Units → Chapters → Lessons → Segments. |
| **`Aura_Bibliography`** | `id` (`uuid`) | `source_id`, `title`, `parse_status`, `parse_job_id`, `file_storage_path`, `markdown_storage_path`, `heading_index` (`jsonb`), `content` (`jsonb`), `comments` (`jsonb`), `images` (`jsonb`) | Stores Source PDFs/books, LlamaParse markdown coordinates (`heading_index`), and per-topic teacher overrides for header `content`, `comments`, and `images` keyed by `"${fileId}:${position}" -> { [topicId]: ... }`. |
| **`Aura_Units`** | `id` (`uuid`), unique `(subject_id, source_key)` | `subject_id`, `source_key`, `title`, `display_order`, `contents` (`jsonb`), `archived_at` | Populated automatically by trigger T1 (`sync_units_on_final_structure_update`) from `Aura_Source.final_structure`. |
| **`Aura_Chapters`** | `id` (`uuid`), unique `(unit_id, source_key)` | `unit_id`, `source_key`, `title`, `description`, `objectives` (`jsonb`), `prerequisites` (`jsonb`), `display_order`, `contents` (`jsonb`), `contents_hash`, `archived_at` | Populated automatically by trigger T2 (`sync_chapters_on_unit_contents_update`) from `Aura_Units.contents`. Parent for Resources, Practice, QuizBank, and Lessons. |
| **`Aura_Lessons`** | `id` (`uuid`), unique `(chapter_id, source_key)` | `chapter_id`, `source_key`, `part_title`, `order_index`, `source` (`jsonb`), `description`, `max_duration_minutes`, **`contents`** (`jsonb`), `script` (`jsonb`), `audio` (`jsonb`), `archived_at` | Each row is one **Topic / Part** of a chapter. Trigger T3 (`sync_lessons_on_chapter_change`) syncs `part_title`, `order_index`, and `source` (`topic.data` headers) from `Aura_Chapters.contents`, while preserving `contents` (Lesson videos/read/embed/practiceQuestions), `script`, and `audio`. |
| **`Aura_Segments`** | `id` (`uuid`), unique `(part_id, segment_key)` | `part_id` (`→ Aura_Lessons.id`), `segment_key`, `order_index`, `title`, **`source`** (`jsonb`), **`presentation`** (`jsonb`), `archived_at` | Each row is one teaching-video segment of a Topic/Part. Trigger T3 upserts `title`, `source` (`content`, `comment`, `images`), and `order_index` from Outline `topic.segments[]`, while **Present** stage reads and writes `presentation` (`notes`, `images`, `videos`, `embeds`, `practiceQuestions`). |
| **`Aura_Resources`** | `id` (`uuid`) | `chapter_id`, `title`, `description`, `type`, **`content`** (`jsonb`) | Stores chapter Resource cartridges (`Legacy`, `StepWise`, `ConceptMapping`) edited in the **Resource** stage. |
| **`Aura_Practice`** | `id` (`uuid`) | `chapter_id`, `timelimit`, **`questions`** (`jsonb`) | Stores chapter Practice questions edited in the **Practice** stage (1 row per chapter). |
| **`Aura_QuizBank`** | `id` (`uuid`) | `chapter_id`, **`questions`** (`jsonb`) | Stores chapter Quiz Bank questions edited in the **Quiz** stage (1 row per chapter). |

### 2.2 Engine Orchestration, History & Audit Tables (PostgreSQL)

| Table | Primary Key / Identity | Key Columns | Role in the Engine |
|---|---|---|---|
| **`Aura_OutlineDomains`** | `id` (`uuid`), unique `(source_id, domain_key)` | `subject_id`, `source_id`, `domain_key`, `title`, `order_index`, `domain_report`, `proposed_unit_map`, `status`, `revision`, `archived_at` | Durable Phase 1/2 Domain projection. |
| **`Aura_OutlineUnits`** | `id` (`uuid`), unique `(domain_id, unit_key)` | `domain_id`, `unit_key`, `title`, `order_index`, `unit_report`, `chapter_map`, `status`, `revision`, `archived_at` | Durable Phase 2 Unit projection. |
| **`Aura_OutlineWorkflows`** | `id` (`uuid`), unique `unit_id` | `unit_id` (`→ Aura_OutlineUnits.id`), `workspace_id`, `chat_id`, `active_phase` (`3..6`), `workflow_status`, `phase_3`..`phase_6` (`jsonb`), `revision` | Durable Phase 3–6 projection per Unit. Written via `public.aura_outline_workflows_sync_v2(p_rows jsonb)`. |
| **`Aura_OutlineReports`** | `id` (`uuid`) | owner IDs, `phase`, `report_kind`, `report_revision`, immutable `report`, `report_hash`, approval status, parent/supersession IDs, Phase 6 `proposal_id` | Approval authority and dependency graph for all six phases. Chat text and workflow projection status are not approval authority. |
| **`Aura_EngineChats`** | `id` (`uuid`) | `workspace_id` (`uuid`), `user_id`, `class_id`, `subject_id`, `stage`, `title`, **`messages`** (`jsonb`), `target_context` (`jsonb`), `updated_at` | Stores conversational threads per `(workspace_id, stage)` including user prompts, Aura responses, Forge Bot messages, confirm cards, Phase 1–5 reports, and Generated Result cards. |
| **`Aura_EngineFiles`** | `id` (`uuid`), unique `(user_id, storage_url)` | `user_id`, `name`, `ext`, `mime_type`, `size_bytes`, `char_count`, `storage_url`, `created_at` | User’s persistent **Uploaded Files Vault** (syllabi, reference PDFs, DOCX, images) uploaded via the chat `+` menu or Files panel. |
| **`Aura_EngineGenerations`** | `id` (`uuid`), unique `(user_id, proposal_id)` | `proposal_id`, `user_id`, `workspace_id`, `chat_id`, `subject_id`, `stage`, `target_id`, `chapter_title`, `title`, `summary`, `model`, `status` (`pending` \| `approved` \| `declined`), `revision`, `context`, **`before_json`**, **`after_json`**, `report`, `stats` | Stores complete AI generation snapshots (`before`, `after`, structured diff `report`, `stats`, `favorite`) so any generated version can be reopened in Review, compared, or restored later from the **History → Versions** tab or chat card. |
| **`Aura_Versions`** | `id` (`uuid`), grouped by `batch_id` (`uuid`) | `scope`, `batch_id`, `subject_id`, `label`, `entity_table`, `entity_id`, **`snapshot`** (`jsonb`), `created_by`, `created_by_email`, `created_at`, `undone_at` | Pre-write snapshot log for **Undo** and **Version History** across Outline and Collection stages (`Aura_Source`, `Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`, `Aura_Lessons`, `Aura_Segments`). |
| **`Aura_ReviewReceipts`** | Primary key `(actor_id, proposal_id)` | `subject_id`, `stage`, `target_id`, `expected_revision`, `value_hash`, `created_at` | Idempotency and audit table written by `public.aura_review_commit` when an AI Review proposal is approved. Prevents double-commits and stale overwrites. |

### 2.3 Database Triggers & RPC Functions

1. **Outline Cascade Triggers (Database-Side):**
   - **T1 `sync_units_on_final_structure_update`** (`AFTER UPDATE OF final_structure ON Aura_Source`, `SECURITY DEFINER`):
     - Guards against empty wipes (skips unless at least one `topics[*].data[*].content` is non-empty, or matches keyed structure rules).
     - Matches `Aura_Units` by `(subject_id, source_key)` (falling back to `title` for unkeyed rows).
     - Updates `title`, `display_order`, `contents`, and `archived_at = NULL`.
     - Any existing unit omitted from `final_structure` is **soft-archived** (`archived_at = now()`), never hard-deleted.
   - **T2 `sync_chapters_on_unit_contents_update`** (`AFTER INSERT OR UPDATE OF contents ON Aura_Units`, `SECURITY DEFINER`):
     - Matches `Aura_Chapters` by `(unit_id, source_key)` (with reparenting support in `06_reparent.sql`).
     - Syncs `title`, `display_order`, `contents`, `contents_hash`, and chapter metadata (`description`, `objectives`, `prerequisites`) while preserving existing chapter child rows (`Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`, `Aura_Lessons`).
     - Omitted chapters get `archived_at = now()`.
   - **T3 `sync_lessons_on_chapter_change`** (`AFTER INSERT OR UPDATE ON Aura_Chapters`, `SECURITY INVOKER`):
     - Matches `Aura_Lessons` by `(chapter_id, source_key)` (or `trim(part_title)`).
     - Updates `part_title`, `order_index`, `source` (`topic.data`), and `archived_at = NULL` while preserving `contents`, `description`, `max_duration_minutes`, `script`, and `audio`.
     - Also upserts **`Aura_Segments`** matched on `(part_id, segment_key)` from `topic.segments[]`, updating **only** `title`, `source` (`{ content, comment, images }`), `order_index`, and `archived_at`—**never** overwriting `Aura_Segments.presentation`.

2. **Database RPCs Used by the Engine:**
   - `aura_outline_domains_sync`, `aura_outline_units_sync`, and `aura_outline_workflows_sync_v2`: Atomically lock and revision-check the approval-led curriculum projections.
   - `aura_outline_report_create` / `aura_outline_report_decide`: Create immutable candidates, enforce approved parent dependencies, supersede prior approvals, and invalidate stale descendants.
   - `aura_review_target(p_stage, p_target_id, p_lock)` / `aura_review_read(p_stage, p_target_id)`: Reads the live target row and computes its 32-character MD5 revision (`md5(current_row::text)`).
   - `aura_review_commit(p_stage, p_target_id, p_expected_revision, p_value, p_proposal_id)`: Verifies target ownership and `expected_revision`, records a pre-write snapshot in `Aura_Versions`, updates the target column, verifies post-write equality, and writes an idempotent receipt in `Aura_ReviewReceipts`.
   - `aura_versions_apply(p_batch_id, p_mode, p_label)`: All-or-nothing transactional Undo (`p_mode = 'undo'`) or History Restore (`p_mode = 'restore'`).
   - `aura_generation_model` / `aura_generation_reserve` / `aura_generation_access` / `aura_generation_usage`: Enforces model catalogue rules, per-user quotas, and target permissions in Edge Functions.

### 2.4 Cloudflare R2 & Object Storage Layout

- **Upload Flow (`src/utils/r2Upload.ts`):**
  - Calls Edge Function `r2-upload-url` with `{ folder, filename, contentType }` to obtain a presigned PUT URL and a public `https://...` URL, then `PUT`s the file directly to Cloudflare R2.
- **Deletion Flow:**
  - Calls Edge Function `r2-delete` with `{ keys }` (derived via `r2UrlToKey`).
- **Folder Prefixes:**
  - `Bibliography/Source`: Raw textbook PDFs/files uploaded in Source mode or Bibliography pages (`Aura_Bibliography.file_storage_path`).
  - Parsed Markdown files: Stored in R2 (or legacy `bibliography` Supabase Storage bucket) and referenced by `Aura_Bibliography.markdown_storage_path`.
  - `EngineChat`: User-uploaded chat attachments (syllabi, DOCX, PDFs, reference images) saved to the Vault (`Aura_EngineFiles.storage_url`).
  - `Coursework/images` & `Coursework/videos`: Media uploaded inside Outline headers/segments, Resource steps, Present segments, and Lesson parts.

### 2.5 Browser `localStorage` Keys

| Key Pattern | Owner Module | Stored Data |
|---|---|---|
| `engine.workspaces` | `EngineWorkspaceTabs.tsx` / `engineWorkspaces.ts` | `{ tabs: [{ id, name }], activeId }` (up to 8 workspaces). |
| `engine.session` / `engine.workspace.<id>.session` | `EnginePage.tsx` | `EngineSession`: `{ selected, contentMode, chapterId, partId, res, tab, open, resId, doc, outline, chatId, workspaceUuid }`. |
| `engine.<setting>` / `engine.workspace.<id>.<setting>` | `EnginePage.tsx` (`usePersisted`) | Per-workspace UI settings: `chatOpen`, `model`, `outlineNavOpen`, `outlineNav` (closed nav nodes), `outlineJson` (collapsed JSON keys), `workspaceUuid`. |
| `engine.coll.<mode>.<chapterId>.json` & `.nav` | `CollectionPanel.tsx` | Per-chapter JSON folding and navigation tree folding sets. |
| `engine.savedFiles.<userId>` | `EnginePage.tsx` | Local cache of `Aura_EngineFiles` for instant file vault display before DB query resolves. |
| `aura.editreq.sent.<scope>.<email>` / `declined` | `collab.ts` | 1-hour cooldown timestamps after an edit-lock request is declined. |
| `aura:cache:v1:*` & `aura:warmed:nav` / `authoring` | `offlineCache.ts` / `cacheWarmer.ts` | Cached navigation counts (14-day TTL) and authoring bibliography/markdown snapshots (5-hour TTL). |

---

## 3. How the Engine Handles the 6 Outline Phases (End-to-End Lifecycle)

The Outline curriculum workflow is a **6-phase human-in-the-loop pipeline** that transforms raw **Syllabus + Marked Textbooks (`Aura_Bibliography`) + Existing Outline (`Aura_Source.final_structure`)** into a compiled, validated, trigger-synced `Aura_Source.final_structure`.

### 3.1 Dual-Persistence Architecture for Outline Phases
Outline phase state is stored in **two complementary places**:
1. **Chat Thread History (`Aura_EngineChats.messages`):**
   - Stores the full conversational transcript, including special structured properties on assistant messages:
     - `phase1Domains`: `EngineOutlinePhase1DomainReport[]`
     - `phase2aReport`: `EngineOutlinePhase2AReport`
     - `phase2bReport`: `EngineOutlinePhase2BReport` & `phase2Units`: `EngineOutlinePhase2BReport[]`
     - `phase3TopicsPromptForReport`: `EngineOutlinePhase2BReport` (transition option card `A`–`C`)
     - `phase3Report`: `EngineOutlinePhase3Report`
     - `phase4Report`: `EngineOutlinePhase4Report` (interactive sequential To-Do list card)
     - `phase5SegmentsPromptForReport`: `EngineOutlinePhase4Report` (transition option card `A`–`C`)
     - `phase5Report`: `EngineOutlinePhase5Report` (interactive sequential To-Do list card)
     - `generatedResult`: `EngineGeneratedResultCard` (Phase 6 compiled Outline proposal)
2. **Approval-led Curriculum Tables:**
   - `Aura_OutlineDomains` and `Aura_OutlineUnits` assign database UUIDs to provisional AI Domain and Unit keys, preventing repeated keys such as `unit-1` in different Domains from colliding.
   - `Aura_OutlineWorkflows` stores one Phase 3–6 projection per `Aura_OutlineUnits.id`.
   - `Aura_OutlineReports` stores immutable report candidates and approved-parent relationships. Only approved rows unlock downstream phases.
   - On workspace load, `loadOutlineCurriculumState` reads all four tables and `outlineCurriculumRowsToHistory` reconstructs the synthetic history prepended to chat messages.

### 3.2 Phase-by-Phase Data Flow, Storage & Strict Phase Lock

#### Phase 1 — Curriculum Reconciliation & Domain Organization
- **Inputs Read:**
  1. Uploaded Syllabus / Reference attachments from the active chat (`Aura_EngineFiles` / R2).
  2. Marked Documents (`Aura_Bibliography.heading_index` and parsed markdown from R2).
  3. Existing saved Outline (`Aura_Source.final_structure`), summarized via a Two-Tier Adaptive Outline Digest.
- **Prerequisite Gate:** If no existing outline and no syllabus/marked docs are present, Phase 1 blocks premature generation and prompts the user to attach or select source material.
- **Output & Storage:**
  - Aura emits `<aura_phase1_domains>` which is parsed into `EngineOutlinePhase1DomainReport[]` (Domains → Subdomains → Sections with source coordinates and reconciliation status).
  - Stored on the assistant message in `Aura_EngineChats.messages` (`m.phase1Domains`) and rendered in the right pane via `OutlineDomainReportView`.
- **Transition to Phase 2:** User clicks a Domain card or selects a Domain to develop into a Unit (`lockedPhase2Domain`).

#### Phase 2 (2A & 2B) — Unit & Chapter Structure Proposal
- **Phase 2A (Provisional Subdomain Probe):**
  - Probes saved chapters and textbook headings (`outlineContentProbe.ts`) behind each subdomain and presents `<aura_phase2a_probe>` (`m.phase2aReport`).
- **Phase 2B (Unit & Chapter Structure + Option Cards):**
  - Aura emits `<aura_phase2b_structure>` containing `unitId`, `unitTitle`, `domainId`, `domainTitle`, and `chapters[]` (`id`, `title`, `summary`, `description`, `sections`, `sourceHeaderIds`), plus Figma Make-style **`A`–`E` structural option cards** (`m.outlineOptions`).
  - Stored in `Aura_EngineChats.messages` (`m.phase2bReport`, `m.phase2Units`), projected into `Aura_OutlineUnits`, and recorded as an immutable Phase 2 candidate in `Aura_OutlineReports`.
- **Strict Phase Lock (`Approve & Continue`):**
  - The Engine **cannot** advance to Phase 3 until the user explicitly approves the Phase 2B report (which appends a `phase3TopicsPromptForReport` card offering Topic title mode options `A`–`C`: e.g., use textbook headers as topics, custom pedagogical topic titles, or custom instructions).
  - Once confirmed, the Phase 2 report becomes `approved`, the Unit projection becomes `completed`, and its Workflow becomes ready at Phase 3.

#### Phase 3 — Chapter Descriptions, Prerequisites, 4 Bloom Objectives & 2–5 Topics per Chapter
- **Execution & Validation:**
  - Aura emits `<aura_phase3_topics>` (`EngineOutlinePhase3Report`).
  - Parser and validator enforce:
    - Chapter `description` and `prerequisites[]`,
    - **4 Bloom’s Taxonomy objectives** per chapter,
    - **Strict 2 to 5 Topics per Chapter** rule (with consolidation/warning support),
    - Topic `sourceHeaderIds` linking back to `Aura_Bibliography.heading_index`.
- **Storage:**
  - Stored on `m.phase3Report` in `Aura_EngineChats.messages` and in `Aura_OutlineWorkflows.phase_3 = { status: 'awaiting_review', report: phase3Report }`.
- **Strict Phase Lock to Phase 4:**
  - Approving Phase 3 (`"Confirmed Chapter Pedagogical Contents for Unit ..."`) marks `phase_3.status = 'completed'`, sets `active_phase = 4`, and **always** starts the Phase 4 sequential To-Do list runner—even if an older Phase 6 snapshot for that Unit exists from a prior cycle (the approval-led projection in `outlineCurriculum.ts` resets downstream phase state).

#### Phase 4 — Sequential Interactive To-Do List: Topic Content Mapping & 5-Part Teacher Guides
- **Execution Architecture (Sequential Per-Topic Loop):**
  - Unlike Phases 1–3 (which run in one conversational turn), Phase 4 initializes an `EngineOutlinePhase4Report` containing a `tasks[]` array (one task per Topic across all Chapters in the Unit) and `progress: { status: 'running', completedCount, totalCount }`.
  - The Engine iterates through pending tasks one Topic at a time:
    1. Resolves the exact Markdown slices from `Aura_Bibliography` for that Topic’s `sourceHeaderIds`.
    2. Calls `requestEngineChat` with the `ACTIVE PHASE 4 EXECUTION` prompt for that single Topic.
    3. Parses `<aura_phase4_mapping>` containing mapped headers (`coordinates`, `content`, **5-part Teacher Guide `comment`**).
    4. Updates the task’s status (`'completed'` or `'paused'` with `error` on failure) inside the existing Phase 4 report message in `messages` **in place**.
  - **Storage After Each Task Step:**
    - Every task update persists to `Aura_EngineChats.messages` (`m.phase4Report`) and `Aura_OutlineWorkflows.phase_4` (`status: 'running' | 'paused' | 'awaiting_review'`).
  - **Inline Task Retry Isolation:**
    - If a single Topic fails or pauses, clicking **Retry** on that task row passes `outlineTaskRetry: { phase: 4, unitTitle, taskKey }`, retrying **only** that exact Topic in-place within the To-Do card without resetting completed Topics or falling through to Phase 5/6.
- **Transition to Phase 5:**
  - When all Phase 4 tasks are `'completed'`, the user clicks **Approve & Continue**, which presents a Figma Make-style option card (`phase5SegmentsPromptForReport`) asking how **Segments** should be titled (`A`: Use Header Titles, `B`: Generate Custom Pedagogical Segment Titles, `C`: Custom Instructions).

#### Phase 5 — Sequential Interactive To-Do List: Video Teaching Segments (Screen + Script Scenes)
- **Execution Architecture:**
  - Initializes `EngineOutlinePhase5Report` with one To-Do task per Topic.
  - Loops sequentially through each Topic, sending its mapped Phase 4 headers to Gemini and parsing `<aura_phase5_segmentation>`.
  - Each Topic is broken down into ordered teaching-video **Segments**, where each Segment has:
    - `id` (stable key),
    - `title` (Header mode or Custom mode),
    - `content` (what appears on **Screen**),
    - `comment` (the presenter’s **Script / Narration** scene notes),
    - `images: { content: [], question: [] }`.
  - Updates `m.phase5Report` in `Aura_EngineChats.messages` and `Aura_OutlineWorkflows.phase_5` after each Topic, with the same inline single-task retry guarantee (`outlineTaskRetry: { phase: 5, unitTitle, taskKey }`).

#### Phase 6 — Deterministic Schema Compilation, Bibliography Override Precedence & Atomic Review Commit
- **Step 1: Confirmation & Bundle Extraction:**
  - When all Phase 5 tasks are `'completed'` and the user clicks **Approve & Compile Outline (Phase 6)** (`"Confirmed Segmentation for Unit \"...\". Proceed to Phase 6: Schema Compilation."`), the Engine extracts the Unit’s complete confirmed bundle (`extractFocusedDomainPhaseReports` from `combinedOutlineHistory`).
- **Step 2: Deterministic Compilation (`compileOutlinePhase6FromBundle`):**
  - Compiles the Unit’s Phase 2B chapters, Phase 3 chapter metadata (`description`, `objectives`, `prerequisites`) & topics, Phase 4 mapped header `data[]` (`coordinates`, `content`, `comment`, `images`), and Phase 5 `segments[]` into the canonical `Aura_Source.final_structure` JSON shape.
  - **Multi-Unit & Domain-Scoped Merging:**
    - Reads the live `Aura_Source.final_structure` via `aura_review_read('Outline', librarySourceId)` along with its 32-char MD5 `revision`.
    - Merges the newly compiled Unit into the existing `final_structure` array without disturbing other Units.
    - Protects parent/child Units: if a Domain was split into multiple Units or shares a provisional `unit-1` ID across different Domains, matching uses `workflow_key` (`domain_id::unit_id`) and Unit lineage so it **appends or updates the exact Unit** rather than overwriting an unrelated Unit.
- **Step 3: Custom Bibliography Content Precedence (`applyBibliographyContentOverrides`):**
  - Before finalizing the compiled structure, `applyBibliographyContentOverrides(librarySourceId, compiledUnits)` queries `Aura_Bibliography.content` for all referenced `fileId`s.
  - If the teacher previously authored custom highlighted/edited text for a `(fileId:position, topicId)` coordinate in Bibliography, that custom override takes precedence; otherwise, the accepted Phase 4 content is preserved.
- **Step 4: Validation & Generation Snapshot Storage:**
  - Validates the compiled Outline with `validateEngineOutline(after, 'ai')` and `normalizeEngineOutline`.
  - Creates an `EngineGeneratedResultCard` (`proposalId`, `targetId = librarySourceId`, `revision`, `before`, `after`, `report`, `stats`, `outlineWorkflow: { workflowKey, unitId, unitTitle }`).
  - Saves the full snapshot to **`Aura_EngineGenerations`** (`saveEngineGeneration`) and appends the result card to **`Aura_EngineChats.messages`**.
  - Sets `Aura_OutlineWorkflows.phase_6 = { status: 'awaiting_review', proposalId }`.
- **Step 5: Human Review & Atomic Database Commit:**
  - The user inspects the compiled Outline in `EngineReviewView` (**Report / Preview / JSON** diff tabs).
  - Clicking **Approve** calls `createEngineReviewPersistence(supabase).commit(...)` → RPC **`aura_review_commit`**:
    1. Verifies `expected_revision` matches the live `Aura_Source` MD5 revision.
    2. Captures the previous `final_structure` in **`Aura_Versions`** (`label: "AI approval: <proposalId>"`).
    3. Writes the new `final_structure` to **`Aura_Source`**.
    4. **Database triggers T1 → T2 → T3 fire automatically inside the transaction**, syncing `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`, and `Aura_Segments` while preserving stable `source_key`s and existing lesson/presentation/resource work.
    5. Inserts an idempotency receipt into **`Aura_ReviewReceipts`**.
  - After commit succeeds, `Aura_EngineGenerations.status` updates to `'approved'`, `Aura_OutlineWorkflows.phase_6.status` becomes `'completed'` (`workflow_status = 'completed'`), and `room.announce('outline:<sourceId>')` notifies any other viewers.

---

## 4. Stage-by-Stage Data Reading, Writing & Sync Mechanics

### 4.1 `Source` Stage
- **Reads:**
  - Queries `Aura_Source` (`id, name, created_at, Aura_Bibliography(...)`) for `selected.subjectId`.
  - Opening a **Source** document streams the PDF directly from its Cloudflare R2 URL into `PdfViewer` (or downloads legacy paths from `supabase.storage.from('bibliography')`).
  - Opening a **Marked** document downloads the parsed Markdown via `fetchBibMarkdown(file.markdown_storage_path)` and loads `Aura_Bibliography.images` to render `MarkedDocView`.
- **Writes:**
  - Uploading a book creates `Aura_Source` (if missing), inserts an `Aura_Bibliography` row (`parse_status = 'uploading'`), uploads the file to R2 (`Bibliography/Source`), sets `parse_status = 'parsing'`, and polls `stepBibliographyParse(entryId)` (Edge Function `aura-parse-bibliography`) every 12s until `parse_status` reaches `'parsed' | 'done' | 'error'`.

### 4.2 `Outline` Stage (Direct Editor & Extract)
- **Reads (`fetchOutline`):**
  - Queries `Aura_Source.final_structure` + nested `Aura_Bibliography` metadata.
  - Validates structure with `validateEngineJson('Outline', row.final_structure, 'input')`.
  - Overlay read (`withLiveImages` & `fetchLiveBibData`): merges live per-topic `images`, `content`, and `comments` from `Aura_Bibliography` so the Outline preview/editor always reflects the latest library state.
  - Sets the collaboration conflict baseline via `seenMark('outline:<sourceId>')`.
- **Writes (`saveOutlineEdits` — 1200ms Debounced Autosave or Manual Save):**
  1. Checks edit lock (`!outlineLockedRef.current`).
  2. Validates the draft via `validateEngineOutline(outlineDraft, 'draft')` and checks for duplicate sibling unit/chapter/topic/segment titles.
  3. Assigns permanent short IDs (`uid()`) to any new unit, chapter, topic, or segment (`toStoredOutline`) and refreshes `index_id`s.
  4. Checks `savedByOthersSince(outlineScope, outlineMark.current)` against `Aura_Versions`. If another user saved since `outlineMark`, prompts with `confirmOverwrite`.
  5. Captures pre-write `Aura_Source.final_structure` via `withOutlineVersion` (`Aura_Versions`).
  6. Updates `Aura_Source.final_structure` (which triggers T1 → T2 → T3 into `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`, `Aura_Segments`).
  7. **Back-writes coordinate edits to `Aura_Bibliography`:** Any content, comment, or image edits on headers that have `coordinates: { fileId, position }` are also written back into `Aura_Bibliography.content`, `.comments`, and `.images` under `[fileId:position][topicId]` so future `Extract` runs keep the teacher’s edits.
- **Extract Operation (`extractOutline`):**
  - Calls `extractFinalStructure(librarySourceId, currentStructure, { healKeys: true })`.
  - Re-slices Markdown sections from R2 for every coordinate-backed header, overlays custom `Aura_Bibliography` content/comments/images, heals orphaned/renamed topic keys (`healKeys`), and saves the rebuilt `final_structure` wrapped in `withOutlineVersion('Extracted from Bibliography', ...)`.

### 4.3 Collection Stages (`Resource`, `Practice`, `Quiz`, `Present`, `Lesson`)
- **Reads (`fetchCollection` in `EnginePage.tsx`):**
  - Queries live `Aura_Units` (`archived_at IS NULL`) and `Aura_Chapters` (`archived_at IS NULL`) for `selected.subjectId`.
  - Depending on `mode`, fetches:
    - **`Resource`:** `Aura_Resources` (`id, chapter_id, title, description, type, content`) ordered by `created_at`.
    - **`Practice`:** `Aura_Practice` (`id, chapter_id, questions, timelimit`).
    - **`Quiz`:** `Aura_QuizBank` (`id, chapter_id, questions`).
    - **`Present`:** `Aura_Lessons` (`id, chapter_id, part_title, order_index`) + `Aura_Segments` (`id, part_id, segment_key, order_index, title, presentation`) via `fetchSegmentsForParts`.
    - **`Lesson`:** `Aura_Lessons` (`id, chapter_id, part_title, description, max_duration_minutes, order_index, contents`).
  - Validates read data with `validateEngineJson(mode, ..., 'input')` before converting to an editable draft (`toDraft`).
- **Writes (`CollectionPanel.save` — 1200ms Debounced Autosave or Manual Save):**
  1. Runs whole-save preflight validation (`validateEngineCollection(mode, snapshot, saved.current)`).
  2. Checks `savedByOthersSince(scope, mark.current)` where `scope = "${mode}:${chapterId}"`.
  3. Diffs each item against `saved.current` (`JSON.stringify` slice comparison) so **only modified rows are written**:
     - **`Present`:** Calls `saveSegmentPresentation(segmentRowId, normalizedPresentation)` (`UPDATE Aura_Segments SET presentation = ... WHERE id = ...`), after capturing `Aura_Segments.presentation` in `Aura_Versions`.
     - **`Lesson`:** Updates `Aura_Lessons` (`part_title, description, max_duration_minutes, contents`), after capturing the prior row in `Aura_Versions`.
     - **`Resource`:** Normalizes MCQ options (`options: string[]`, zero-based `correctAnswer: 0..3`) and step references, captures the prior row in `Aura_Versions`, and updates `Aura_Resources`.
     - **`Practice` / `Quiz`:** Normalizes questions (`normQuestion`, unique `id`, positional `index_id`, omitting untouched blank placeholder questions), captures prior `questions`/`timelimit` in `Aura_Versions`, and inserts or updates `Aura_Practice` / `Aura_QuizBank`.
  4. Commits the `Aura_Versions` batch (`cap.commit()`), updates `mark.current` (`refreshMark()`), and broadcasts `room.announce(scope)`.

### 4.4 AI Generation & Review Flow Across Non-Outline Stages
1. **Step 1 — Request Analysis (`requestEngineChat` → Edge Function `gemini-chat`):**
   - Sends the user’s instruction, last 16 non-bot chat messages, stage-specific system prompt (`getStageAnalysisPrompt`), structural digest of the active target, and any attached files.
   - If Aura needs cross-stage context, it emits a 1-hop `<aura_lookup>` tag which `engineContextLookup.ts` resolves against Supabase and feeds back automatically.
   - Aura returns a conversational explanation plus an `<aura_action>` JSON block, which renders a **Confirm Generation** card in chat (`confirmAction`).
2. **Step 2 — Proposal Generation (`executeEngineGenerationLoop` → Edge Function `engine-generate`):**
   - Clicking **Confirm & Generate** reserves generation quota (`aura_generation_reserve`), reads the live target baseline and MD5 revision (`aura_review_target`), calls Vertex AI / Gemini, and validates the generated JSON with `validateGeneratedStageOutput` (with at most 1 bounded repair pass on schema/422 validation errors).
   - Persists the proposal (`before_json`, `after_json`, `report`, `stats`, `revision`) to **`Aura_EngineGenerations`** and renders a **Generated Result** card in chat.
   - **Crucial invariant:** Edge Function `engine-generate` **does not overwrite** the live curriculum table; it creates a reviewable proposal.
3. **Step 3 — Review & Approval (`EngineReviewView` → `aura_review_commit`):**
   - The user inspects **Report / Preview / JSON** side-by-side diffs.
   - Clicking **Approve** invokes `aura_review_commit`, which verifies `expected_revision` has not changed since generation (or rebases via `rebaseProposalOntoLiveTarget` when reopening a historical version), snapshots the old value into `Aura_Versions`, writes the new value atomically, and logs a receipt in `Aura_ReviewReceipts`.

---

## 5. Restoration, Undo, Version History & Archiving

The Engine provides **four distinct recovery mechanisms** depending on what the user wants to restore:

### 5.1 Immediate Undo & Scoped Version History (`Aura_Versions` + `HistoryPanel.tsx`)
- **Scope Keying:**
  - Outline: `outline:${sourceId}`
  - Collection stages: `${mode}:${chapterId}` (e.g. `Resource:9b1deb4d-...`, `Present:9b1deb4d-...`)
- **How Capture Works (`src/utils/versions.ts`):**
  - Before every manual/autosave write or AI Review commit, the writer reads the current columns of every row about to be mutated (`cap.read(table, id, cols)`).
  - Once the write succeeds, `cap.commit()` inserts those pre-write snapshots into `Aura_Versions` under a single `batch_id`.
- **How Undo Works (`undoLatest`):**
  - Finds the newest non-undone `batch_id` for `scope`, checks `conflictsFor(scope, step)` to warn if another team member saved newer changes, and calls RPC **`aura_versions_apply(p_batch_id, 'undo', '')`**.
  - The RPC restores all rows in the batch to their `snapshot` values in a single transaction and stamps `undone_at = now()`.
- **How Point-in-Time Restore Works (`restoreStep` in `HistoryPanel.tsx`):**
  - Displays the last 100 saves for the active scope.
  - Clicking **Restore** calls `aura_versions_apply(p_batch_id, 'restore', 'Restored version from ...')`, which **first captures the current state as a new `Aura_Versions` batch** (so the restore itself can be undone!) and then writes back the historical snapshot.

### 5.2 AI Generation Version Restore (`Aura_EngineGenerations` + History Drawer `Versions` Tab)
- Every AI generation proposal across all 6 stages is saved in `Aura_EngineGenerations` with both `before_json` and `after_json`.
- Users can click any **Generated Result** card in chat or open **History & Files → Versions** to:
  - **Open in Review (`openGeneratedResultInReview`):** Loads the snapshot from memory or `Aura_EngineGenerations`, reads the current live target via `aura_review_read`, rebases the proposal onto the live target (`rebaseProposalOntoLiveTarget`), and opens the diff viewer.
  - **Restore Directly (`restoreGeneratedResultVersion`):** Reconstructs the proposal and commits it through `handleReviewDecision('approved', reconstructed)` (which also records an `Aura_Versions` undo step).
  - **Revert an Already-Approved Card:** If a user reopens an `'approved'` card and clicks **Decline / Revert**, `handleReviewDecision` writes `before_json` back to the target via `aura_review_commit`.

### 5.3 Soft-Archive & Structural Restore (`archived_at` + `ArchivePanel.tsx`)
- **Why Items Are Archived Instead of Deleted:**
  - `Aura_Chapters` owns `Aura_Lessons`, `Aura_Resources`, `Aura_Practice`, and `Aura_QuizBank` with `ON DELETE CASCADE`, and `Aura_Lessons` owns `Aura_Segments`. Hard-deleting a Unit, Chapter, or Topic when it is removed from the Outline would destroy all authored resources, questions, lessons, and segment presentations.
  - Instead, triggers T1, T2, and T3 set `archived_at = now()` on any Unit, Chapter, Topic (`Aura_Lessons`), or Segment (`Aura_Segments`) removed from `Aura_Source.final_structure`.
- **How Structural Restore Works (`ArchivePanel.tsx`):**
  - Queries `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`, and `Aura_Segments` where `archived_at IS NOT NULL`.
  - Reconstructs the Outline node (`unit`, `chapter`, or `part` along with its live `segments`) using its original `id = source_key` and `display_order` / `order_index`.
  - Inserts the node back into `Aura_Source.final_structure` (`withRestored`) and saves the Outline.
  - When `Aura_Source.final_structure` updates, triggers T1 → T2 → T3 match the existing database rows by `(parent_id, source_key)` and set **`archived_at = NULL`**, reattaching all existing Resources, Practice questions, QuizBank questions, Lesson contents, and Segment presentations intact.

### 5.4 Workspace & Chat Session Restoration (`EngineWorkspaceTabs` + `EnginePage`)
- **On Browser Reload:**
  1. `EngineWorkspaceTabs` restores the open tabs and `activeId` from `localStorage['engine.workspaces']`.
  2. The active `EngineWorkspace` reads `localStorage['engine.session']` (or `engine.workspace.<id>.session`) to restore `selected` (Class + Subject), `contentMode` (Stage), `chapterId`, `partId`, `resId` (active Resource), `doc` (open Source/Marked file), `outline` (whether Outline viewer was open), `chatId`, and `workspaceUuid`.
  3. Queries `Aura_EngineChats` by `initialChatId` to restore `messages`, and queries `Aura_OutlineWorkflows` by `(user.id, librarySourceId)` to restore multi-unit Outline Phase 2–6 progress (`combinedOutlineHistory`).

---

## 6. Collaboration, Presence & Edit-Lock Control (`src/utils/collab.ts`)

When a teacher works on a subject in the active workspace, `useSubjectRoom(active ? selected?.subjectId : null, viewScope, isDirty)` connects to the subject room (`aura-subject:${subjectId}`):

1. **Scoped Presence & Single-Editor Lock:**
   - Each editor tracks `{ key, email, scope, editing, since, claim }` where `scope` is `outline:${sourceId}` or `${mode}:${chapterId}`.
   - **Clock-Skew-Safe Lock Claiming:** When entering a scope, a client claims `since = Math.max(Date.now(), ...existingHolders.map(p => p.since + 1))`. The peer with the smallest `since` holds the edit lock; all other peers on that same `scope` see `LockChip ("X is editing · view only")` and their editor is read-only (`locked = true`).
   - **Idle Release:** After 10 minutes without keyboard/pointer/wheel activity (`IDLE_MS`), `active` becomes `false` and the lock is released automatically.
2. **Live Save Broadcasts:**
   - Whenever a save, undo, restore, or extract completes, `room.announce(scope)` broadcasts `{ event: 'saved', payload: { scope, by } }`.
   - Other tabs viewing that `scope` either auto-reload immediately (if clean) or show a warning toast with a **Load theirs** action (if dirty).
3. **Edit-Access Handover Protocol (`requestEdit`):**
   - A read-only viewer can click **Request edit access**, broadcasting `edit-request` to the current holder.
   - Same-user another-tab requests automatically flush the holder’s pending changes via `room.setFlush(scope, fn)` and hand over the lock if the save succeeds.
   - Different-user requests open `EditAskModal` on the holder’s screen (**Save & give access** / **Decline · 1 hour** / **60s timeout = allow**, with a 75s requester fallback if the holder’s tab is asleep).

---

## 7. Engine Data Control Policy (Operational Governance Rules)

To prevent background request storms, connection multiplication, and optimistic-concurrency loops on Supabase compute, all current and future Engine features must obey the following **7 Data Control Rules**:

### Rule 1 — Dormant Hidden Workspaces (`active === false`)
All workspace tabs remain mounted in `EngineWorkspaceTabs` for instant tab switching, but **only the active workspace (`active === true`) may perform remote I/O**:
- Inactive workspaces **MUST NOT** load the Outline curriculum tables, subscribe to their Realtime events, or call the Outline sync/report RPCs.
- Inactive workspaces **MUST NOT** maintain a `useSubjectRoom` WebSocket (`createSubjectRealtime`).
- Inactive workspaces **MUST NOT** run the 12-second `stepBibliographyParse` interval.
- Stage data loads (`Source`, `Outline`, `Collection`, `Lesson` segments, initial chat hydration) should execute lazily when the workspace becomes `active`.

### Rule 2 — Strict Separation of Hydration vs. Local Mutation
Data arriving from Supabase queries, Realtime `postgres_changes`, conflict recovery reloads, or version history restores is **hydration**, never a user edit:
- Hydration updates the baseline signature (`outlineWorkflowSaveSigRef.current`, `saved.current`, `lastSavedSigRef.current`) before or alongside state updates.
- Remote Realtime payloads **MUST NEVER** echo back into `saveOutlineCurriculumFromHistory`, `saveOutlineEdits`, `CollectionPanel.save`, or `Aura_EngineChats.upsert`.

### Rule 3 — Hydration Gate Before Any Write
No autosave or sync RPC may fire until the initial read for the current target has completed:
- In Outline workflows, `outlineWorkflowLoadedKey === "${user.id}:${librarySourceId}"` must be true before the 250ms `saveOutlineCurriculumFromHistory` effect is allowed to run.
- In Outline and Collection editors, `outlineDirty` / `dirty` must be set by an explicit user or AI action after initial load, and collaborative lock readiness (`room.lockReady && !room.lockedBy`) must hold.

### Rule 4 — Optimistic-Concurrency Conflict Circuit-Breaker (`40001`)
- The Domain, Unit, and Workflow sync RPCs raise SQLSTATE `40001` when a supplied revision is stale.
- `40001` is a state conflict, not a transient network error. The save is surfaced to the user and the autosave signature is cleared; stale revisions must not be retried blindly.

### Rule 5 — Shared Engine-Level Controllers for User-Wide Tables
- User-wide tables (`Aura_EngineFiles`, `Aura_EngineChats` index, and teacher class/subject lists) belong to the **Engine Shell** level rather than individual workspace tabs, keeping Realtime subscriptions bounded regardless of how many workspace tabs are open.

### Rule 6 — Visibility-Gated & Bounded Background Polling
- Bibliography parse polling (`stepBibliographyParse`) runs only when a workspace has files with `parse_status === 'parsing'` and the workspace is `active`.
- Consecutive invoke failures are capped at `MAX_CONSECUTIVE_INVOKE_FAILURES = 2`, transitioning stuck rows to `parse_status = 'error'` so a broken parse job never polls indefinitely.

### Rule 7 — Scoped & Deferred Cache Warming
- `CacheWarmer` (`warmNav` / `warmAuthoring`) respects `localStorage` TTLs (`14 days` for nav, `5 hours` for authoring) and must never compete with active Engine operations.

---

## 8. Summary Reference Matrix: Every Engine Write Path & Its Guard

| Write Operation | Target Table / RPC | Triggered By | Concurrency & Safety Guard | Undo / Recovery Mechanism |
|---|---|---|---|---|
| **Outline Phase 1–6 persistence** | `Aura_OutlineDomains`, `Aura_OutlineUnits`, `Aura_OutlineWorkflows`, `Aura_OutlineReports` via sync/create/decide RPCs | Structured report changes and explicit approval decisions | `active === true`, hydration gate, save signature, advisory locks, revision/hash checks, approved-parent dependencies | Reconstructed by `loadOutlineCurriculumState` + `outlineCurriculumRowsToHistory` |
| **Phase 6 & Stage AI Approval** | `Aura_Source`, `Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`, `Aura_Lessons`, `Aura_Segments` via `aura_review_commit` | User clicking **Approve** in `EngineReviewView` | `pg_advisory_xact_lock`, 32-char MD5 `p_expected_revision` check, `Aura_ReviewReceipts` idempotency key, post-write equality check | Pre-write snapshot automatically inserted into `Aura_Versions` + full `before_json`/`after_json` stored in `Aura_EngineGenerations` |
| **Manual Outline Editor Autosave** | `Aura_Source.final_structure` (+ coordinate back-write to `Aura_Bibliography`) | JSON edit / media edit in Outline view (1200ms debounce) | `outlineDirty === true`, `!outlineLocked`, Zod `validateEngineOutline`, `savedByOthersSince` conflict prompt | `withOutlineVersion` → `Aura_Versions`; removed nodes soft-archived via triggers (`ArchivePanel`) |
| **Outline Extract** | `Aura_Source.final_structure` + `Aura_Bibliography` (`healKeys`) | Clicking **Extract** in Outline toolbar | `!outlineLocked`, `validateEngineOutline`, `savedByOthersSince` conflict prompt | `withOutlineVersion('Extracted from Bibliography')` → `Aura_Versions` |
| **Collection Editor Autosave** | `Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`, `Aura_Lessons`, `Aura_Segments` | Editing JSON/fields in `CollectionPanel` (1200ms debounce) | `dirty === true`, `!locked`, Zod `validateEngineCollection` preflight, per-row slice diff, `savedByOthersSince` conflict prompt | `capture(scope, subjectId, 'Edit')` → `Aura_Versions` |
| **Chat Thread Persistence** | `Aura_EngineChats` (`upsert` on `id`) | New user/assistant/bot message or AI title milestone | `lastSavedSigRef` content signature deduplication, per-`(workspaceUuid, stage)` isolation (`stageChatMapRef`) | Stored per chat in `Aura_EngineChats`; browsable in History drawer |
| **Uploaded File Vault** | Cloudflare R2 + `Aura_EngineFiles` (`upsert` on `user_id,storage_url`) | Clicking **Save to Vault / Done** on uploaded chat files or uploading in Files panel | File count/size/char limits (`engineChatAttachments.ts`), unique `(user_id, storage_url)` constraint | Cached in `localStorage['engine.savedFiles.<uid>']` + `Aura_EngineFiles` |
