# Enforce AI-Backed Outline Phase 1 and Phase 6

## Goal

Guarantee that every newly generated Outline Phase 1 report and every Phase 6 handoff/final proposal performs a real AI provider request.

Phase 6 will use the selected **compile-only AI** policy:

- The AI must participate in both the Phase 6 analysis/handoff and final proposal generation.
- Approved Phase 1–5 curriculum is immutable during Phase 6.
- The AI may translate approved content into `Aura_Source.final_structure`, but may not reinterpret, omit, reorder, rename, or rewrite it.
- Existing unrelated Outline units and permanent identities remain unchanged.
- Deterministic compilation remains a safety oracle and validation reference, never a successful replacement for an AI call.
- If the AI is unavailable, returns invalid output, or cannot reproduce the locked compilation after one repair attempt, generation fails visibly and remains retryable.

## Current Behavior to Replace

### Phase 1

Phase 1 already follows the desired model-backed path:

1. `EnginePage.replyInChat` reaches `executeStep1AnalysisWithLookup`.
2. Its `sendChat` callback calls `requestEngineChat`.
3. `requestEngineChat` sends an authenticated request to `/gemini-chat`.
4. `parseOutlinePhase1Domains` parses the model's `<aura_phase1_domains>` block and returns no domains when the block is absent or invalid.

There is no deterministic Phase 1 report compiler. The Phase 1 implementation needs regression protection, not a behavioral rewrite.

### Phase 6

Two model bypasses must be removed:

1. `EnginePage.replyInChat` handles `isDirectPhase6Handoff` by constructing the Phase 6 summary and `<aura_action>` locally instead of calling `requestEngineChat`.
2. `confirmAndGenerate` calls `compileOutlinePhase6FromBundle` before `generationTransport`; on normal non-refinement requests it returns that local result immediately. On AI failure it also returns the deterministic result as a fallback.

The existing test that says Phase 6 “must always use the visible chat loading indicator” only proves loading UI, not a provider request.

---

## Implementation

## 1. Keep Phase 1 Model-Backed and Add Explicit Contract Protection

### `src/app/components/EnginePage.tsx`

- Keep Phase 1 on the existing generic `executeStep1AnalysisWithLookup` → `requestEngineChat` path.
- Do not introduce a Phase 1 special-case response builder or deterministic Phase 1 report fallback.
- Preserve the existing behavior where source-readiness checks are supplied as AI prompt context. If documents are missing, the model can explain what is required, but local code must not synthesize a Phase 1 report.

### `src/utils/engineRequestHandler.ts`

- Preserve `parseOutlinePhase1Domains` as a parser/normalizer only:
  - Missing `<aura_phase1_domains>` returns `[]`.
  - Malformed JSON returns `[]`.
  - Local defaults may normalize optional fields, but must not create a domain when the model supplied no domain object.
- Add a short comment at `parseOutlinePhase1Domains` documenting that Phase 1 domain discovery is model-authored and the parser must never infer domains from local source data.

### Verification contract

Add tests proving:

- `EnginePage` sends Phase 1 Outline analysis through `requestEngineChat`.
- `requestEngineChat` uses `/gemini-chat`, the selected model, authenticated session, Outline analysis prompt, target snapshot, and attachments.
- Empty or malformed model output cannot produce Phase 1 cards.
- There is no local Phase 1 compilation helper or fallback branch.

---

## 2. Make the Phase 6 Handoff Analysis Always Call AI

### `src/app/components/EnginePage.tsx`

Remove the `isDirectPhase6Handoff` response-construction branch at approximately lines 5975–6038:

- Delete the local `reply = [...]` Phase 6 summary and locally serialized `<aura_action>`.
- All Phase 6 handoff messages, including `Confirmed Segmentation ... Proceed to Phase 6`, must continue into:
  - `executeStep1AnalysisWithLookup`
  - `sendChat`
  - `requestEngineChat`
  - `/gemini-chat`

Keep local calculations such as chapter/topic/header/segment counts only if they are passed to the model as structured context; they must not be used to construct the user-facing Phase 6 proposal without a model response.

### `src/utils/stageAnalysisPrompts/outlinePrompt.ts`

Strengthen the existing `ACTIVE PHASE 6 EXECUTION` instructions:

- State that Phase 6 is compile-only.
- Instruct the model that all approved Phase 1–5 values are locked:
  - Unit title and order
  - Chapters and order
  - Descriptions
  - Exactly four approved objectives
  - Approved prerequisites
  - Topics and order
  - Header mappings, coordinates, content, and comments
  - Segments, order, content, and comments
  - Existing IDs and unrelated Outline units
- Tell the model not to propose curriculum edits during Phase 6.
- If the teacher requests a curriculum change, the response should explain which earlier phase must be revised rather than silently changing approved material.
- Continue requiring a valid `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` for a normal Phase 6 compile request.

### `src/utils/engineRequestHandler.ts`

Retain the Phase 6 intent-promotion guard (`PHASE_6_COMPILE_INTENT_RE`) only as an intent safety net after an AI response. It may convert a model response from `conversation` to `confirm_generation`, but it does not replace the provider call.

Add model-origin metadata to parsed analysis results:

- Extend `ParsedAnalyzedChatReply` with `structuredActionFromModel: boolean`.
- Set it to `true` only when a valid `<aura_action>` or valid top-level JSON action was parsed from the AI response.
- For a Phase 6 compile request, require `structuredActionFromModel === true`.
- If the model omits or malforms the action block, show the existing retryable AI error card instead of creating a locally synthesized proposal card.

This makes the Phase 6 handoff model-authored, not merely model-contacted.

---

## 3. Compute a Deterministic Locked Phase 6 Oracle Without Returning It

### `src/utils/engineRequestHandler.ts`

Keep `compileOutlinePhase6FromBundle`, but redefine its role in comments and call sites:

- It produces the canonical **locked expected result** from approved Phase 1–5 state and current `Aura_Source.final_structure`.
- It is not a proposal transport.
- It must never be returned directly to `reviewSession.requestProposal`.
- It must never be used after provider failure as a successful fallback.

Export a helper for canonical Phase 6 comparison:

```ts
compareLockedPhase6Output(
  expectedAfter: unknown,
  candidateAfter: unknown,
): {
  matches: boolean;
  issues: string[];
}
```

Behavior:

- Normalize both arrays with `normalizeEngineOutline(..., 'input')`.
- Compare canonical key-sorted JSON.
- When unequal, produce bounded actionable issues:
  - First differing JSON path
  - Missing or extra Unit/Chapter/Topic/Header/Segment identity
  - Changed locked title/order/content/comment/metadata
- Never mutate the candidate to match.

### Bibliography overrides

Before the AI request:

1. Run `compileOutlinePhase6FromBundle(outlinePhaseBundle, reqInput.baseline.value)`.
2. Apply `applyBibliographyContentOverrides(targetId, compiled.after)` to the deterministic expected result.
3. Normalize that result.
4. Use it as `lockedExpectedAfter`.

Do not apply bibliography overrides to the AI output after the provider returns. They must be present in the locked context sent to the model and in the model response. This prevents local post-processing from hiding an incomplete AI result.

---

## 4. Build a Phase 6 Prompt That Preserves Locked Context

### `src/utils/engineResponseHandler.ts`

Add:

```ts
buildLockedPhase6GenerationPrompt(
  basePrompt: string,
  lockedExpectedAfter: unknown,
): string
```

The prompt must include a dedicated section:

```text
--- LOCKED PHASE 6 EXPECTED OUTLINE ---
The JSON below is the exact compile-only result from approved Phases 1–5.
Return this exact canonical Outline content in `after`.
Do not omit, add, reorder, rename, or rewrite approved curriculum.
<compact JSON>
```

Prompt-size rules:

- Serialize compact JSON, not pretty JSON.
- Treat the locked expected JSON as higher priority than attachments, cross-stage digests, proposal prose, and repeated summaries.
- Preserve the final server validation checklist.
- Reduce or omit lower-priority repeated context before touching the locked JSON.
- If the complete locked JSON plus the mandatory schema/checklist cannot fit within `MAX_GENERATION_PROMPT_CHARS`, fail before calling the provider with a clear retryable message such as:
  - `This confirmed Phase 6 curriculum is too large for one safe AI compilation request. Split the Unit or reduce source material before retrying.`
- Never truncate locked JSON into invalid or incomplete content.

Update `buildGenerationPromptFromAction` only as needed to expose reusable prompt sections or budgeting helpers. Other stages must retain their existing prompt behavior.

---

## 5. Make Phase 6 Final Generation Provider-Mandatory

### `src/app/components/EnginePage.tsx`

Refactor `confirmAndGenerate`:

1. Keep the existing generic `generationTransport` for non-Phase-6 generation.
2. Detect Phase 6 only when:
   - `stage === 'Outline'`
   - A focused Phase 1–5 bundle exists
   - Phase 5 is complete/approved for that unit
3. Inside the Phase 6 transport:
   - Read `reqInput.baseline.value`.
   - Build `lockedExpectedAfter` using the deterministic compiler and bibliography overrides.
   - Build the locked Phase 6 prompt.
   - Create a provider-backed bounded execution transport using `createEngineGenerationTransport`.
   - Await that provider-backed transport.
4. Return only the validated provider result.

Delete both deterministic success paths:

```ts
if (!hasPostPhase5Refinement) {
  const compiled = await compileConfirmedOutline();
  if (compiled) return compiled;
}
```

and:

```ts
catch (err) {
  const fallbackCompiled = await compileConfirmedOutline();
  if (fallbackCompiled) return fallbackCompiled;
  throw err;
}
```

Provider/network/authentication/model failures must propagate to the existing retryable generation error UI.

The Phase 6 loading phrases should reflect reality:

- `Preparing locked Phase 6 context`
- `Sending Phase 6 compilation to model`
- `Validating AI compilation against approved curriculum`
- `Preparing Review`

Remove or rename `Compiling confirmed curriculum` if it implies the local compiler is producing the final proposal.

---

## 6. Extend the Bounded Execution Loop with Locked-Output Validation

### `src/utils/engineExecutionLoop.ts`

Extend `BoundedExecutionLoopOptions`:

```ts
lockedExpectedAfter?: unknown;
lockedOutputLabel?: string;
```

Pass `lockedExpectedAfter` into every primary and self-repair validation call.

When Phase 6 AI output differs from the locked expected result:

- Return validation issues through the normal invalid-output path.
- Use the existing maximum one self-repair retry.
- The repair prompt must state that the previous response changed approved curriculum and must reproduce the complete locked expected `after`.
- The initial prompt still contains the exact locked JSON.

After retries are exhausted:

- If `lockedExpectedAfter` is present, throw an `EngineValidationError` or a dedicated `LockedGenerationMismatchError`.
- Do not use the current generic behavior that returns the last invalid normalized output, because downstream review validation does not know about the locked oracle.

Provider errors remain non-repairable unless they already qualify under existing bounded-loop policy; they must never trigger local compilation.

### `src/utils/engineOutputValidator.ts`

Extend `validateGeneratedStageOutput` input with:

```ts
lockedExpectedAfter?: unknown;
```

After normal Outline schema normalization and identity reconciliation, but before substantive-diff/report acceptance:

- For `stage === 'Outline'` and `lockedExpectedAfter !== undefined`, call `compareLockedPhase6Output`.
- Add mismatch issues and return `valid: false`.
- Return the AI candidate as `repairedAfter`; do not replace it with deterministic expected content.

This preserves the distinction between deterministic validation and AI authorship.

---

## 7. Handle Compile-Only Refinement Requests

Phase 6 cannot change approved Phase 1–5 content.

### Analysis/handoff behavior

- Update the Phase 6 prompt to tell the model to route requested changes back to the owning phase:
  - Unit/Chapter structure → Phase 2
  - Descriptions/objectives/prerequisites/topics → Phase 3
  - Header mappings/content/comments → Phase 4
  - Segment structure/content/comments → Phase 5
- The model should respond conversationally and not emit a Phase 6 `confirm_generation` action for such a request.

### Final generation behavior

- Even if a stale or malformed Phase 6 card contains a refinement, locked-output validation remains authoritative.
- AI output that changes approved content fails validation and receives one repair attempt.
- If it still differs, Review does not open and no generation is persisted.

No automatic rollback or mutation of earlier approved reports is part of this change.

---

## 8. Tests

### `tests/engineChatWiring.test.mjs`

Replace loading-indicator-only Phase 6 assertions with stronger wiring contracts:

- No `isDirectPhase6Handoff` local response branch remains.
- Direct Phase 6 handoff reaches `requestEngineChat`.
- No `return compiled` or `fallbackCompiled` path exists around Phase 6 transport.
- Phase 6 constructs and awaits a provider-backed generation transport.
- Provider failure is rethrown to the existing error UI.
- Rebased Phase 6 approval/report behavior from the previous remediation remains intact.

Keep the Phase 1 wiring assertion and strengthen it to verify the generic AI path is used while `phase1Completed === false`.

### `tests/outlineReportSummary.test.mjs`

Keep deterministic compiler tests because the compiler remains the locked oracle.

Add tests for `compareLockedPhase6Output`:

- Exact normalized match passes.
- Object key-order differences pass.
- Unrelated unit omission fails.
- Locked ID/title/order changes fail.
- Chapter metadata changes fail.
- Header coordinate/content/comment changes fail.
- Segment order/content/comment changes fail.
- Added unapproved curriculum fails.

### `tests/engineGenerationWorkflow.test.mjs` or a new focused test

Add runtime tests using mocked transports:

1. Phase 6 calls the provider exactly once when the first response matches.
2. First mismatch triggers exactly one provider self-repair call.
3. A matching repaired response succeeds.
4. Two mismatches reject and never return the deterministic oracle.
5. Provider rejection propagates and never returns local compiled output.
6. Bibliography-overridden expected content must be present in AI output.
7. A locked prompt that cannot fit the prompt budget fails before provider invocation.

### `tests/engineGenerationTransport.test.mjs`

Retain existing `/engine-generate` authentication and identity tests.

Add an assertion that the Phase 6 locked prompt is sent unchanged to `engine-generate`, including the locked marker and selected model.

### `tests/outlineReportSummary.test.mjs` / parser tests

Add Phase 1 regression cases:

- Valid AI `<aura_phase1_domains>` produces cards.
- Missing tag produces no cards.
- Malformed JSON produces no cards.
- An ordinary local response cannot be promoted into Phase 1 domains.

Add Phase 6 analysis cases:

- A model-authored valid action is accepted.
- A Phase 6 model response without a structured action produces a retryable error, not a synthesized local proposal.
- A curriculum-change request is kept conversational and directed to the appropriate earlier phase.

---

## Files Expected to Change

- `src/app/components/EnginePage.tsx`
  - Remove local Phase 6 handoff generation.
  - Remove deterministic Phase 6 success/fallback transport.
  - Build locked expected context and require provider-backed generation.
  - Enforce model-authored Phase 6 action.
- `src/utils/stageAnalysisPrompts/outlinePrompt.ts`
  - Add compile-only and earlier-phase-routing instructions.
- `src/utils/engineRequestHandler.ts`
  - Document Phase 1 parser boundary.
  - Expose model-authored action metadata.
  - Add locked Phase 6 comparison helper.
  - Keep deterministic compiler as oracle only.
- `src/utils/engineResponseHandler.ts`
  - Add locked Phase 6 prompt construction and strict prompt budgeting.
- `src/utils/engineExecutionLoop.ts`
  - Add locked expected-output validation and hard failure after repair exhaustion.
- `src/utils/engineOutputValidator.ts`
  - Validate normalized provider output against the locked Phase 6 oracle.
- `tests/engineChatWiring.test.mjs`
- `tests/engineGenerationWorkflow.test.mjs` or a new focused provider-enforcement test
- `tests/engineGenerationTransport.test.mjs`
- `tests/outlineReportSummary.test.mjs`

No database migration or Payload/backend schema change is required. Existing Phase 6 report persistence, proposal identity, approval receipts, decline/revert behavior, and canonical report hashes remain unchanged.

---

## Failure Behavior

- Missing Phase 1 model block: show the AI reply/error state; create no Phase 1 report.
- Missing Phase 6 model action: show a retryable structured-response error; create no proposal card.
- Phase 6 provider/network/auth/model error: show existing retryable generation diagnostics; create no generated card or Phase 6 report.
- Phase 6 schema mismatch: one AI repair attempt.
- Phase 6 locked-content mismatch: one AI repair attempt.
- Repeated mismatch: fail visibly; do not open Review, persist a generation, create a report, or use deterministic output.
- Oversized locked context: fail before provider call with an actionable size message; never send truncated locked curriculum.
- User asks to change approved material in Phase 6: model directs them to the correct earlier phase; no Phase 6 generation card.

---

## Verification

Run:

1. Focused tests:

```sh
node --test \
  tests/engineChatWiring.test.mjs \
  tests/engineGenerationWorkflow.test.mjs \
  tests/engineGenerationTransport.test.mjs \
  tests/outlineReportSummary.test.mjs
```

2. Full test suite:

```sh
pnpm test
```

3. Production build:

```sh
pnpm run build
```

4. Patch hygiene:

```sh
git diff --check
```

5. Manual acceptance scenarios in the existing supervised Make preview:

- Start a new Outline with syllabus/textbook context and verify Phase 1 shows a real AI waiting state and model-generated report cards.
- Simulate an invalid Phase 1 model block and verify no cards are synthesized.
- Approve Phase 5 and proceed to Phase 6; verify `/gemini-chat` is called for the handoff.
- Confirm Phase 6 generation; verify `/engine-generate` is called even when deterministic compilation is available.
- Disable/fail the provider and verify Phase 6 fails rather than succeeding locally.
- Return an AI candidate that changes one locked objective/header/segment and verify one repair attempt, then rejection if still mismatched.
- Return the exact locked normalized Outline and verify Review opens and existing Phase 6 persistence/approval succeeds.

## Success Criteria

- Every new Phase 1 report is traceable to a successful `/gemini-chat` response.
- Every Phase 6 handoff proposal is traceable to a successful `/gemini-chat` response with a valid structured action.
- Every Phase 6 final JSON proposal is traceable to a successful `/engine-generate` response.
- No deterministic Phase 6 result can be returned as success before, instead of, or after a failed provider call.
- Phase 6 AI cannot alter approved Phase 1–5 curriculum.
- Existing Phase 6 canonical persistence, approval, decline, rebase, and report identity tests remain passing.
