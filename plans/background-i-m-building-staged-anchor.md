# AuraForgeLCE — AI Orchestration Layer

**Status:** Designed, not yet implemented. Implementation begins after Resources stage (engine + authoring) is complete.

---

## What This Is

A **human-gated, schema-validated, context-cached AI orchestration layer** for structured content authoring. It is not an autonomous agent — the AI never decides its own next step. It performs two scoped jobs inside a controlled workflow that humans gate at every action.

The pattern is: **Analyze → Confirm → Generate → Review → Apply**

---

## Why Not a Full Agent

Autonomous agents decide their own steps, call tools in loops, and handle uncertainty without human input. That introduces unpredictable token costs, hard-to-audit behavior, and runaway loops.

This system is intentionally more controlled:
- The **workflow** decides what happens next, not the AI
- The AI only identifies intent + target, then generates a scoped patch
- Nothing is written to the database without explicit user approval
- Every call has a defined input/output contract — easy to debug and audit

---

## Model Approach — Gemini with Tools

Rather than a plain API call, Gemini 2.5 Flash runs as a **model with declared tools** (Vertex AI function calling). The model decides when to call each tool; the orchestration layer executes them and returns results. This removes manual glue code and makes the loop self-directing within a controlled boundary.

### The Loop

```
Read → Reason → Act → Verify
```

- **Read** — model calls `readDocument` and `readStageContext` to pull what it needs
- **Reason** — identifies intent and target JSON path (no generation yet)
- **Act** — calls `writePatch` with the scoped JSON value
- **Verify** — schema validation runs before the patch reaches the user

### Tool Declarations (Vertex AI Function Calling)

| Tool | Purpose |
|------|---------|
| `readDocument(id)` | Pull the full JSON of the currently open document |
| `readStageContext(stage, chapterId)` | Pull chapter/segment content + comment for the active stage |
| `readUserDocuments(projectId)` | Pull persistent user uploads (syllabus, style guide, etc.) |
| `writeConfirmation(path, plan)` | Return the identified path + plain-language plan to the user |
| `writePatch(path, value)` | Return the generated JSON value for the target path |

The model never writes directly to the database — `writePatch` returns the patch to the orchestration layer, which holds it for user review before `spliceAtPath` applies it.

---

## The Two AI Calls

### Call 1 — Analyze (cheap)

**Purpose:** Understand user intent and identify the exact JSON path to edit. No generation.

**Input:**
- User's request (natural language)
- Stage-aware context package (see below)
- Full JSON of the currently open document

**Output:**
- Plain-language description of what it will do
- The target JSON path (e.g. `steps[2].explanation_points`)
- Human-readable confirmation prompt shown to user

**Action after:** User confirms, redirects, or cancels.

---

### Call 2 — Generate (uses cached context from Call 1)

**Purpose:** Generate only the specific JSON portion identified in Call 1.

**Input:**
- User's confirmation (or amended instruction)
- Cached context from Call 1 (full JSON + system prompt already cached — not re-sent)

**Output:**
- Only the target JSON patch (the new value for the identified path)
- Small output, fast, cheap on input tokens

**Action after:** User reviews the patch. On approval, it replaces that section in the stored JSON via `spliceAtPath`.

---

## Stage-Aware Context Package

Different stages send different supporting context alongside the user request and open JSON:

| Stage    | Context Injected                              |
|----------|-----------------------------------------------|
| Outline  | Source markdown                               |
| Resource | Chapter content + chapter comment             |
| Practice | Chapter content + chapter comment             |
| Quiz     | Chapter content + chapter comment             |
| Present  | Segment content + segment comment             |
| Lesson   | Segment content + segment comment             |
| Chat     | Conversational — no structured context        |

This is assembled automatically by the orchestration layer. The user never selects what to send.

---

## Context Registry

A small config that defines what gets injected per call. Lives in Supabase, persists across sessions.

```json
{
  "always": [],
  "by_stage": {
    "outline": ["source_markdown"],
    "resource": ["chapter_content", "chapter_comment"],
    "practice": ["chapter_content", "chapter_comment"],
    "quiz": ["chapter_content", "chapter_comment"],
    "present": ["segment_content", "segment_comment"],
    "lesson": ["segment_content", "segment_comment"]
  },
  "user_documents": []
}
```

`user_documents` is the persistent injection bucket — when a user uploads a file (e.g. a syllabus), it is registered here and automatically included in every subsequent call for that project.

---

## Persistent Context Injection (User Documents)

Users can upload standing documents (e.g. a syllabus, a style guide, a rubric) that silently enrich every AI call without the user having to mention them.

**How it works:**
1. User uploads document → registered in `user_documents` bucket in the context registry
2. On every Call 1, the orchestration layer pulls the registry and assembles the context package
3. User documents go into a **dedicated cached prefix block** at the top of the prompt
4. This block is cached once and reused across all calls in the session — near-zero marginal cost

**Caching strategy:**
- User documents → cached prefix (static, reused across session)
- Stage context → per-call block (changes per stage)
- Open JSON → per-call block (changes per document)
- User request → uncached tail (always fresh)

---

## Prompt Cache Strategy (Vertex AI)

Vertex AI supports context caching. The cache is structured in layers:

```
[ System Prompt ]           <- cached long-term (static per project)
[ User Documents ]          <- cached per session (syllabus, style guide, etc.)
[ Stage Context ]           <- cached per Call 1, reused by Call 2
[ Open Document JSON ]      <- cached per Call 1, reused by Call 2
[ User Request ]            <- uncached, always fresh
```

Call 2 only sends the confirmation delta — everything else is served from cache.

**Cache TTL note:** Vertex AI cache TTL must be accounted for in UX. If the user takes too long at the confirm step and the cache expires, Call 2 must fall back to re-sending the full context. Design the confirm UI to be fast (clear CTA, no friction).

---

## JSON Patch — Surgical Edit

The AI never outputs the full JSON. It outputs only the value for the identified path.

The UI already knows the path (user is focused on a specific field or section), so the path is determined by the system — not inferred by the AI. The AI fills the value only.

On approval, `spliceAtPath` (already implemented in `src/app/components/jsonView.tsx`) applies the patch. This is the same mechanism used by the Engine's add/remove field feature.

Validation (schema check against the relevant schema in `src/utils/`) runs on the patch before it is presented to the user for review.

---

## On Redirect at Confirm Step

If the user amends their intent at the confirm step ("no, do that for chapter 3 instead"), the system re-runs Call 1 with the updated instruction. A new cache entry is created. The old one is abandoned.

No attempt is made to patch the existing plan — intent has changed, so the analysis must restart cleanly.

---

## What Triggers a Call

User-initiated only. The user sends a request from within a stage. The system assembles the context package for that stage and fires Call 1. Nothing is automatic or background-triggered.

---

## Files to Create (When Implementation Begins)

- `src/utils/orchestration/contextRegistry.ts` — loads and manages the context registry
- `src/utils/orchestration/contextPackage.ts` — assembles the context package per stage
- `src/utils/orchestration/analyzeCall.ts` — Call 1: intent identification
- `src/utils/orchestration/generateCall.ts` — Call 2: patch generation
- `src/utils/orchestration/validatePatch.ts` — schema validation before review
- `src/app/components/engine/OrchestratorPanel.tsx` — UI for request input, plan confirmation, patch review
- Supabase: `user_documents` storage bucket + context registry table (SQL to be proposed, user reviews and runs)

---

## Implementation Order

1. **Resources JSON parity** — complete schema/save parity and editor work for Resources (engine + authoring), same as all other stages
2. **Zod** — implement across all stages once Resources is done (proactively ask for approval per `AGENT.md`)
3. **Orchestration — function by function** — implement one scoped function at a time, e.g.:
   - Edit a question → sends `chapter_content` + `chapter_comment`, targets `questions[n]`
   - Edit a segment → sends `segment_content` + `segment_comment`, targets the specific segment field
   - Each function defines what context to send, what path to target, and which schema to validate against
   - The system knows what to send because the function definition declares it — no AI inference needed at that layer

This incremental approach means the orchestration layer grows with the product rather than being built all at once.

---

## Prompts

Yes, prompts are required — but they should be **template files**, not hardcoded strings.

Each function gets two prompt templates:
- **Analyze prompt** — instructs Call 1 to identify intent and return the target path + plan in structured format
- **Generate prompt** — instructs Call 2 to produce only the target JSON portion, conforming to the relevant schema

Prompts live in `src/utils/orchestration/prompts/` as `.ts` template files, one per function (e.g., `editQuestion.ts`, `editSegment.ts`). They receive variables (stage context, schema shape, user request) and return the assembled prompt string.

This keeps prompts version-controlled, reviewable, and easy to tune per function without touching orchestration logic.

---

## Implementation Prerequisites

- Resources stage (engine + authoring) fully complete
- Schema parity across all stages confirmed
- Zod implementation approved and complete (deferred per `AGENT.md`)
- Any additional features/workflow changes the user wants baked in before the orchestration layer is built

---

## Model

**Vertex AI — Gemini 2.5 Flash** (already in use for content generation in AuraForgeLCE).

Call 1 uses low-temperature, structured-output config (intent + path identification, no creativity needed).
Call 2 uses the standard content generation config already tuned per stage.
