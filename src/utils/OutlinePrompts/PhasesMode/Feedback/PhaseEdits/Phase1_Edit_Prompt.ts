import type { EngineOutlinePhase1DomainReport } from '../../../../engineRequestHandler';
import {
  PHASE1_CARD_SECTIONS_RULE,
  PHASE1_CARD_SUMMARY_RULE,
  PHASE1_CURRICULUM_AUTHORITY_BLOCK,
  formatActiveTextbookLabel,
  type Phase1PromptContext,
} from '../../../Framework/shared';

function normalizeDomainTitleKey(title: string | undefined | null): string {
  return String(title ?? '')
    .toLowerCase()
    .replace(/^(?:domain|unit|strand)\s*\d+\s*[:\-–—.]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parsed stats default omitted counts to 0, so an edited Domain keeps its earlier count unless the edit states one.
function preferStatedCount(stated: number | undefined, previous: number | undefined): number {
  if (typeof stated === 'number' && stated > 0) return stated;
  return previous ?? stated ?? 0;
}

/**
 * Recounts the scope buckets a Domain edit can move items between. Greenfield `topicsCount` and `headersCount` derive
 * from that scope (aligned + missing, coordinates referenced), but an existing-outline Unit's counts audit the Unit
 * itself, so those are carried over rather than recomputed.
 */
function recomputeDomainStats(
  domain: EngineOutlinePhase1DomainReport,
  previous?: EngineOutlinePhase1DomainReport,
): EngineOutlinePhase1DomainReport {
  const aligned = Array.isArray(domain.alignedScope) ? domain.alignedScope.length : 0;
  const missing = Array.isArray(domain.missingScope) ? domain.missingScope.length : 0;
  const outOfScope = Array.isArray(domain.outOfScope) ? domain.outOfScope.length : 0;
  const warningsCount = Array.isArray(domain.warnings) ? domain.warnings.length : 0;
  const allCoords = new Set<string>();
  for (const item of [
    ...(domain.alignedScope ?? []),
    ...(domain.missingScope ?? []),
    ...(domain.outOfScope ?? []),
  ]) {
    for (const c of item.coordinates ?? []) {
      if (c && c.trim()) allCoords.add(c.trim());
    }
  }
  const isExistingUnit = Boolean(domain.isExistingUnit ?? previous?.isExistingUnit);
  const statedHeadersCount = preferStatedCount(domain.stats?.headersCount, previous?.stats?.headersCount);
  return {
    ...domain,
    stats: {
      aligned,
      missing,
      outOfScope,
      chaptersCount: preferStatedCount(domain.stats?.chaptersCount, previous?.stats?.chaptersCount),
      topicsCount: isExistingUnit
        ? preferStatedCount(domain.stats?.topicsCount, previous?.stats?.topicsCount)
        : aligned + missing,
      headersCount: isExistingUnit || allCoords.size === 0 ? statedHeadersCount : allCoords.size,
      segmentsCount: preferStatedCount(domain.stats?.segmentsCount, previous?.stats?.segmentsCount),
      warningsCount,
    },
  };
}

/**
 * Merges edited Phase 1 Domain report(s) into the existing Phase 1 Domain list in place.
 * Preserves permanent `id` and `unitId` values so updating a single Domain never drops
 * sibling Domains or creates duplicate Domain cards.
 */
export function mergeEditedPhase1Domains(
  existingDomains: ReadonlyArray<EngineOutlinePhase1DomainReport>,
  incomingDomains: ReadonlyArray<EngineOutlinePhase1DomainReport>,
  focusedDomainId?: string | null,
  focusedDomainTitle?: string | null,
): EngineOutlinePhase1DomainReport[] {
  if (!existingDomains?.length) {
    return (incomingDomains ?? []).map(d => recomputeDomainStats(d));
  }
  if (!incomingDomains?.length) {
    return existingDomains.map(d => recomputeDomainStats(d));
  }

  const merged = existingDomains.map(d => ({ ...d }));
  const matchedExistingIndices = new Set<number>();
  const appendedDomains: EngineOutlinePhase1DomainReport[] = [];

  const findMatchingIndex = (inc: EngineOutlinePhase1DomainReport): number => {
    const incId = String(inc.id ?? '').trim().toLowerCase();
    const incUnitId = String(inc.unitId ?? '').trim().toLowerCase();
    const incFullTitle = String(inc.title ?? '').trim().toLowerCase();
    const incStrippedTitle = normalizeDomainTitleKey(inc.title);

    // 1. Exact ID or unitId match
    for (let i = 0; i < merged.length; i++) {
      if (matchedExistingIndices.has(i)) continue;
      const ex = merged[i];
      const exId = String(ex.id ?? '').trim().toLowerCase();
      const exUnitId = String(ex.unitId ?? '').trim().toLowerCase();
      if ((incId && incId === exId) || (incUnitId && exUnitId && incUnitId === exUnitId)) {
        return i;
      }
    }

    // 2. Exact or stripped title match
    for (let i = 0; i < merged.length; i++) {
      if (matchedExistingIndices.has(i)) continue;
      const ex = merged[i];
      const exFullTitle = String(ex.title ?? '').trim().toLowerCase();
      const exStrippedTitle = normalizeDomainTitleKey(ex.title);
      if (
        (incFullTitle && incFullTitle === exFullTitle) ||
        (incStrippedTitle.length >= 3 && incStrippedTitle === exStrippedTitle)
      ) {
        return i;
      }
    }

    // 3. Single incoming domain fallback to focusedDomainId / focusedDomainTitle
    if (incomingDomains.length === 1 && (focusedDomainId || focusedDomainTitle)) {
      const focusIdLower = String(focusedDomainId ?? '').trim().toLowerCase();
      const focusTitleKey = normalizeDomainTitleKey(focusedDomainTitle);
      for (let i = 0; i < merged.length; i++) {
        if (matchedExistingIndices.has(i)) continue;
        const ex = merged[i];
        const exId = String(ex.id ?? '').trim().toLowerCase();
        const exUnitId = String(ex.unitId ?? '').trim().toLowerCase();
        const exTitleKey = normalizeDomainTitleKey(ex.title);
        if (
          (focusIdLower && (exId === focusIdLower || exUnitId === focusIdLower)) ||
          (focusTitleKey && (exTitleKey === focusTitleKey || exTitleKey.includes(focusTitleKey) || focusTitleKey.includes(exTitleKey)))
        ) {
          return i;
        }
      }
    }

    return -1;
  };

  for (const inc of incomingDomains) {
    const idx = findMatchingIndex(inc);
    if (idx >= 0) {
      matchedExistingIndices.add(idx);
      const prev = merged[idx];
      merged[idx] = recomputeDomainStats(
        {
          ...prev,
          ...inc,
          id: prev.id,
          ...(prev.unitId ? { unitId: prev.unitId } : inc.unitId ? { unitId: inc.unitId } : {}),
          isExistingUnit: prev.isExistingUnit ?? inc.isExistingUnit,
        },
        prev,
      );
    } else {
      appendedDomains.push(recomputeDomainStats(inc));
    }
  }

  return [...merged, ...appendedDomains];
}

export function buildPhase1EditPrompt(context: Phase1PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedDomainLabel =
    context.focusedDomainTitle?.trim() ||
    status?.activePhase1DomainTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Active Phase 1 Domain(s)';
  const existingDomainsJson =
    context.existingDomains && context.existingDomains.length > 0
      ? JSON.stringify({ domains: context.existingDomains }, null, 2)
      : status?.existingPhase1Domains && status.existingPhase1Domains.length > 0
        ? JSON.stringify({ domains: status.existingPhase1Domains }, null, 2)
        : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 1 Domain Report Edit (`Feedback/PhaseEdits/Phase1_Edit_Prompt`).',
    'Your single responsibility in this turn is to apply the teacher’s requested modifications to the active Phase 1 Domain report(s) and emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) followed by the updated `<aura_phase1_domains>` block and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI updates the existing Domain Card(s) and right-hand Review canvas in place without creating duplicate cards.',
    '',
    PHASE1_CURRICULUM_AUTHORITY_BLOCK,
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 1 IN-PLACE EDIT EXECUTION — APPLY TEACHER FEEDBACK TO PHASE 1 DOMAIN REPORT NOW:',
    `- Target Domain Focus: ${focusedDomainLabel}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    '- MICRO-LEARNING CARDINALITY GATE (MANDATORY `> 1` SUBDOMAINS PER DOMAIN & `> 1` SECTIONS PER SUBDOMAIN):',
    '  • Every Domain MUST contain **at least 2 Subdomains** (`alignedScope.length + missingScope.length >= 2` — **NEVER emit only 1 Subdomain in a Domain**).',
    '  • Every Subdomain MUST contain **at least 2 thematic `sections`** (`2 <= sections.length <= 5` — **NEVER emit 0 or 1 section**).',
    '  • ❌ **FORBIDDEN**: NEVER use activity/container titles (`"Dialogue"`, `"Content"`, `"Questions"`, `"Exercises"`, `"Practice"`) and NEVER split the same concept by delivery format or skill channel (`["Oral <Concept> and Social Codes", "Written <Concept> and Recognition"]`, `["Theoretical <Concept>", "Practical <Concept>"]`).',
    '  • ✅ **REQUIRED**: Always unify delivery formats and partition Subdomains and `sections` strictly by `2 to 5` distinct specific conceptual sub-ideas.',
    '- Supported In-Place Phase 1 Edit Operations:',
    '  1. Bucket Reclassification (Move Item Across Scopes):',
    '     • Moving an item to `alignedScope` -> set `action: "aligned"` and `path: ["<Domain Title>", "Aligned Scope"]` (or existing unit/chapter path), preserving `coordinates`, `summary`, and `sections`.',
    '     • Moving an item to `missingScope` -> set `action: "add_from_textbook"` (if `coordinates` exist), `"upgrade"` (if an existing outline chapter), or `"synthesize"` (if no textbook coordinates exist).',
    '     • Moving an item to `outOfScope` -> set `action: "drift"` (if an existing outline item) or `"skip"` (if a textbook item).',
    '  2. Domain or Subdomain Rename / Summary Refinement:',
    '     • Update `title`, `subtitle`, Domain `summary`, or Subdomain `summary` while strictly preserving `id` and `unitId` verbatim so the database workflow row updates in place.',
    '  3. Subdomain Addition, Split, or Merge:',
    '     • Split a broad Subdomain into two Subdomains, merge two Subdomains into one, or add a teacher-requested Subdomain with populated `summary`, `sections`, `reason`, `description`, and `action`.',
    '  4. Section-Level Granular Edit (`sections` array):',
    '     • Add, remove, rename, or reorder `{ "title", "items" }` entries inside a Subdomain’s `sections` array, ensuring every Subdomain has **at least 2 complete-thought thematic `sections`** (`2 <= sections.length <= 5`) and **zero activity/modality section titles** (never `"Dialogue"`, `"Content"`, `"Questions"`, `"Exercises"`, or `"Vocabulary"`).',
    '  5. Warning Resolution or Update (`warnings` array):',
    '     • Remove a resolved warning or add a teacher-specified prerequisite/scope note.',
    '  6. Cross-Domain Transfer:',
    '     • Move a Subdomain item from Domain A to Domain B and recompute `stats` on both Domains.',
    '- Follow these 5 steps in exact sequence:',
    '  Step 1: Locate the target Domain(s) in the Active Phase 1 Domain Report JSON.',
    '  Step 2: Copy all unedited fields (`id`, `unitId`, `isExistingUnit`, untouched scope items, `coordinates`, and `auditDetails`) verbatim.',
    '  Step 3: Apply the teacher’s requested edit operation(s) using Evidence-First `(R, A)` key ordering (`title` -> `coordinates` -> `path` -> `summary` -> `sections` -> `auditDetails` -> `reason` -> `description` -> `action`).',
    '  Step 4: Recompute `stats` at the bottom of each modified Domain object so `aligned = alignedScope.length`, `missing = missingScope.length`, `outOfScope = outOfScope.length`, and `warningsCount = warnings.length`.',
    '  Step 5: Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) + `<aura_phase1_domains>` (keeping the exact same Domain `id`s) + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 1,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 1: Updated Domain Alignment & Gap Report",',
    '       "overview": "1–2 sentences confirming the exact in-place edit applied to the Phase 1 Domain report.",',
    '       "highlights": [',
    '         {',
    '           "label": "<Updated Domain Title>",',
    '           "summary": "Summary of the updated aligned, missing/upgrade, and out-of-scope counts after the edit."',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Inspect the updated Domain Report on the right-hand canvas, request another adjustment, or click Approve to proceed to Phase 2."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase1_domains>',
    '     {',
    '       "domains": [',
    '         {',
    '           "id": "<PRESERVE EXACT EXISTING DOMAIN ID>",',
    '           "isExistingUnit": false,',
    '           "title": "<Domain Title>",',
    '           "subtitle": "Core Curriculum Domain • Updated in Place",',
    '           "summary": [',
    '             "Updated alignment summary for this Domain."',
    '           ],',
    '           "alignedScope": [',
    '             {',
          '               "title": "<Subdomain Title (ensure >= 2 Subdomains per Domain — NEVER only 1 Subdomain)>",',
    '               "coordinates": ["fileId:pos"],',
    '               "path": ["Domain 1", "Aligned Scope"],',
    '               "summary": "2–3 sentences describing the content under this Subdomain.",',
          '               "sections": [{ "title": "<Complete Thematic Section 1 Title>", "items": ["<Sub-thematic component 1>", "<Sub-thematic component 2>"] }, { "title": "<Complete Thematic Section 2 Title (strictly 2 to 5 sections per Subdomain)>", "items": ["<Sub-thematic component 3>"] }],',
    '               "reason": "Included in Aligned Scope per teacher feedback and Textbook [id: fileId:pos].",',
    '               "description": "Aligned scope item for this Domain.",',
    '               "action": "aligned"',
    '             }',
    '           ],',
    '           "missingScope": [',
    '             {',
    '               "title": "<Missing Syllabus Subdomain>",',
    '               "path": ["Domain 1", "Missing Scope"],',
    '               "summary": "2–3 sentences describing the content this gap covers.",',
          '               "sections": [{ "title": "<Planned Complete Thematic Section 1 Title>", "items": ["<Sub-thematic component 1>"] }, { "title": "<Planned Complete Thematic Section 2 Title>", "items": ["<Sub-thematic component 2>"] }],',
    '               "reason": "Required by Syllabus; absent from Textbook.",',
    '               "description": "Required by Syllabus but missing from Textbook.",',
    '               "action": "synthesize"',
    '             }',
    '           ],',
    '           "outOfScope": [',
    '             {',
    '               "title": "<Out of Scope Section>",',
    '               "coordinates": ["fileId:pos"],',
    '               "path": ["Domain 1", "Out of Scope"],',
    '               "summary": "2–3 sentences describing what this extra section covers.",',
          '               "sections": [{ "title": "<Extra Heading 1 Title>", "items": ["<What that section covers>"] }, { "title": "<Extra Heading 2 Title>", "items": ["<What that section covers>"] }],',
    '               "reason": "Excluded from active Domain scope.",',
    '               "description": "Excluded textbook or drift item.",',
    '               "action": "skip"',
    '             }',
    '           ],',
    '           "warnings": [],',
    '           "stats": {',
    '             "aligned": 1,',
    '             "missing": 1,',
    '             "outOfScope": 1,',
    '             "chaptersCount": 0,',
    '             "topicsCount": 2,',
    '             "headersCount": 2,',
    '             "segmentsCount": 0,',
    '             "warningsCount": 0',
    '           }',
    '         }',
    '       ]',
    '     }',
    '     </aura_phase1_domains>',
    PHASE1_CARD_SUMMARY_RULE,
    PHASE1_CARD_SECTIONS_RULE,
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line dual-envelope output for moving a Subdomain from `outOfScope` into `alignedScope`:',
    '<aura_message_bubble>{"phase":1,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 1: Updated Domain Alignment & Gap Report","overview":"Moved \\"Les salutations\\" from Out of Scope into Aligned Scope on Domain 1 (L\'Identité) and updated the Domain counts.","highlights":[{"label":"Domain 1: L\'Identité","summary":"Now has 2 aligned subdomains, 0 missing items, and 0 out-of-scope items."}],"nextActionPrompt":"Inspect the updated Domain 1 Report on the right-hand canvas, or click Approve to proceed to Phase 2."}</aura_message_bubble>',
    '<aura_phase1_domains>{"domains":[{"id":"domain-1","isExistingUnit":false,"title":"L\'Identité","subtitle":"Core Curriculum Domain • Syllabus vs. Textbook Alignment","summary":["Personal introductions and greetings are both aligned with Chapter 1."],"alignedScope":[{"title":"Se présenter","coordinates":["file-1:2"],"path":["Domain 1","Aligned Scope"],"summary":"Covers stating one\'s name, age, nationality, and personal details in French.","sections":[{"title":"Dire son nom et sa nationalité","items":["Je m\'appelle...","Subject pronouns je, tu, il/elle"]},{"title":"Dire son âge et son lieu d\'habitation","items":["J\'ai ... ans","J\'habite à..."]}],"reason":"Matched in Uploaded Syllabus 1.1 and Textbook [id: file-1:2].","description":"Required by Syllabus 1.1 and covered in Textbook.","action":"aligned"},{"title":"Les salutations et la courtoisie","coordinates":["file-1:5"],"path":["Domain 1","Aligned Scope"],"summary":"Covers formal and informal greetings, asking about well-being, and farewells across daily contexts.","sections":[{"title":"Saluer et demander des nouvelles","items":["Bonjour, bonsoir, salut","Comment ça va ? / Ça va bien, merci"]},{"title":"Prendre congé selon le registre","items":["Au revoir, à bientôt, à demain","Tu vs. vous politeness distinction"]}],"reason":"Moved to Aligned Scope per teacher instruction; backed by Textbook [id: file-1:5].","description":"Included in Aligned Scope and covered in Textbook [id: file-1:5].","action":"aligned"}],"missingScope":[],"outOfScope":[],"warnings":[],"stats":{"aligned":2,"missing":0,"outOfScope":0,"chaptersCount":0,"topicsCount":2,"headersCount":2,"segmentsCount":0,"warningsCount":0}}]}</aura_phase1_domains>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- Focused Domain: ${focusedDomainLabel}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Edit Instruction: "${context.userPrompt.trim()}"`] : []),
    ...(existingDomainsJson
      ? [`- Active Phase 1 Domain Report(s) JSON (preserve exact \`id\` and \`unitId\` values):\n${existingDomainsJson}`]
      : ['- Active Phase 1 Domain Report(s): Inspect the latest `<aura_phase1_domains>` report in conversation history and preserve all `id` and `unitId` values verbatim.']),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Pre-Emission Self-Check: Before emitting `<aura_phase1_domains>`, verify that every Domain has `>= 2` Subdomains (`> 1` Subdomain across `alignedScope` + `missingScope`) and every Subdomain has `>= 2` thematic `sections` (`> 1` Section, zero activity labels like Dialogue/Content/Questions, and zero format/skill-channel splits of the same concept like Oral vs. Written/Recognition or Theoretical vs. Practical).',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase1_domains>...</aura_phase1_domains>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Preserve every existing Domain `id` and `unitId` verbatim and do not wrap XML tags in markdown code fences.',
  ].join('\n');
}
