import type {
  Phase2StructureOptionMode,
  Phase3TopicOptionMode,
  Phase5SegmentOptionMode,
} from './shared';

const phase2Rules: Record<Phase2StructureOptionMode, string> = {
  suggested: 'Propose one cohesive Unit with Chapters ordered from simple prerequisites to dependent ideas. Group approved scope into Chapters with 2 to 5 source-supported sections; split overloaded scope and integrate related gaps.',
  direct: 'Keep the approved Domain title as unitTitle. Map its approved alignedScope and missingScope Subdomains 1-to-1 to Chapters, retaining sections, coordinates, alignedItems, and integratedGaps.',
  subdomains_sections: 'Create one Unit per approved Subdomain and use its Sections as that Unit’s ordered Chapters. Emit multiple Unit objects inside "units": [ ... ] in <aura_phase2b_structure>; preserve all approved scope and source coordinates.',
  custom: 'Use the teacher’s supplied Unit titles and Chapter list. Map approved scope, source coordinates, and integrated gaps into those Chapters. If the requested structure is missing, ask for it rather than choosing a different structure.',
  other: 'Apply only the teacher’s freeform structural instructions while conserving approved scope and source coordinates. Ask for clarification if those instructions do not determine a structure.',
};

const phase3Rules: Record<Phase3TopicOptionMode, string> = {
  suggested: 'Derive 2 to 5 ordered conceptual Topics per Chapter from its confirmed Phase 2 sections, alignedItems, integratedGaps, and coordinates. Sequence prerequisites before dependent ideas.',
  sections: 'Use the confirmed Chapter Sections directly 1-to-1 as Topic titles. Keep their source coordinates and gap coverage. Consolidate only when there are more than 5 sections; if fewer than 2 are supported, request the missing evidence instead of inventing a split.',
  custom: 'Use the teacher’s supplied Topic titles for each Chapter. Map coordinates, sourceType, scopeNote, and alignedObjectives to those titles while maintaining 2 to 5 Topics. Request any missing custom list rather than reverting to suggested Topics.',
  other: 'Follow the teacher’s freeform Topic-structuring instructions, preserving the confirmed Unit and Chapter skeleton, 2 to 5 Topics per Chapter, and evidence-based objective alignment.',
};

const phase5Rules: Record<Phase5SegmentOptionMode, string> = {
  planned: 'Use the confirmed Phase 4 plannedSegments and their analysis as the segmentation plan. Preserve segment IDs, sourceHeaderIds, order, and conceptual scope. Keep valid titles unchanged; refine invalid wording under the shared title policy.',
  objectives: 'Use the Topic’s alignedObjectives indices to retrieve the actual Chapter objectives from Phase 3. Select the matching concepts from Phase 4 content; turn each full objective into a noun-phrase title, removing learner framing and action clauses anywhere in it. Example: "Environmental Protection and Sustainability". Keep the full objective in analysis and the English directive. Combine related objectives only as needed to stay within 1 to 3 supported segments; do not invent missing objective text.',
  sections: 'Use the confirmed Topic sections as the segment plan and partition the matching Phase 4 content. Preserve their conceptual scope and refine invalid title wording. If there are more than 3 sections, combine related sections without losing coverage; ask if the selected sections are missing.',
  headers: 'Use the Topic’s mapped Source Headings as the segment plan. Carry each matching header’s content and English comment forward and preserve its sourceHeaderIds. Refine invalid title wording. Combine related headers only as needed for the 3-segment cap; ask if mapped headings are missing.',
  custom: 'Use the teacher’s supplied segment concepts and order, keeping valid title wording and refining invalid wording. Partition the matching Phase 4 content into 1 to 3 segments. Ask for missing custom titles rather than substituting a different segmentation plan.',
  other: 'Follow the teacher’s freeform segmentation instructions while retaining the Phase 4 content, source links, and 1 to 3 segments per Topic. Ask for clarification if the requested partition cannot be determined.',
};

export function buildPhase2SelectedOptionRule(mode: Phase2StructureOptionMode): string {
  return `SELECTED PHASE 2 OPTION: ${mode}\n${phase2Rules[mode]}\nExecute this selection only; do not apply another option.`;
}

export function buildPhase3SelectedOptionRule(mode: Phase3TopicOptionMode): string {
  return `SELECTED PHASE 3 OPTION: ${mode}\n${phase3Rules[mode]}\nExecute this selection only; do not apply another option.`;
}

export function buildPhase5SelectedOptionRule(mode: Phase5SegmentOptionMode): string {
  return `SELECTED PHASE 5 OPTION: ${mode}\n${phase5Rules[mode]}\nExecute this selection only; do not apply another option.`;
}
