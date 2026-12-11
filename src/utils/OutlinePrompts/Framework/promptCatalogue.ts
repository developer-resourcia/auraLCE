export type OutlinePromptId =
  | 'PhasesMode/Input/Empty/Phase1_Prompt'
  | 'PhasesMode/Input/Existing/Phase1_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase2_Prompt'
  | 'PhasesMode/Input/Existing/Phase2_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase3_Prompt'
  | 'PhasesMode/Input/Existing/Phase3_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase4_Prompt'
  | 'PhasesMode/Input/Existing/Phase4_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase5_Prompt'
  | 'PhasesMode/Input/Existing/Phase5_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase6_Prompt'
  | 'PhasesMode/Input/Existing/Phase6_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt'
  | 'SurgicalMode/Unit_Surgical_Prompt'
  | 'SurgicalMode/Chapter_Surgical_Prompt'
  | 'SurgicalMode/Topic_Surgical_Prompt'
  | 'SurgicalMode/Segment_Surgical_Prompt';

export interface OutlinePromptCatalogueEntry {
  id: OutlinePromptId;
  filePath: string;
  mode: 'PhasesMode' | 'SurgicalMode';
  subMode: 'InputEmpty' | 'InputExisting' | 'FeedbackEdit' | 'FeedbackChat' | 'Surgical';
  phase: 1 | 2 | 3 | 4 | 5 | 6 | null;
  targetLevel: 'Domain' | 'Course' | 'Unit' | 'Chapter' | 'Topic' | 'Header' | 'Segment' | null;
  mutatesReportInPlace: boolean;
  emitsPhase1DomainsTag: boolean;
  emitsPhase2StructureTag?: boolean;
  emitsPhase3ContentsTag?: boolean;
  emitsPhase4MappingTag?: boolean;
  emitsPhase5SegmentationTag?: boolean;
  emitsPhase6ConfirmGeneration?: boolean;
  emitsSurgicalConfirmGeneration?: boolean;
  requiresUploadedSyllabus: boolean;
  requiresApprovedTextbook: boolean;
  requiresExistingOutline: boolean | null;
  requiresActivePhaseReport: boolean;
  description: string;
  whenToUse: string[];
  positiveTriggerPatterns: string[];
}

export const OUTLINE_PROMPT_CATALOGUE: readonly OutlinePromptCatalogueEntry[] = [
  {
    id: 'PhasesMode/Input/Empty/Phase1_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 1,
    targetLevel: 'Domain',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 1 Syllabus-to-Textbook alignment and gap analysis organizing the curriculum into 3–8 Core Domains, Subdomains, and Sections.',
    whenToUse: [
      'No existing outline exists in Aura_Source.final_structure (`hasExistingOutline === false`).',
      'Official Syllabus is uploaded and Marked/Approved Source Textbook is ready.',
      'Phase 1 Domain Cards have not been generated yet or the teacher requested a full Phase 1 re-run.',
    ],
    positiveTriggerPatterns: [
      'start phase 1',
      'align the syllabus with the textbook',
      'create the outline from the syllabus',
      'run gap analysis',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase1_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 1,
    targetLevel: 'Domain',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Phase 1 Tri-Source Curriculum Reconciliation & Audit across Uploaded Syllabus, Textbook, and Aura_Source.final_structure with 6-point chapter auditDetails.',
    whenToUse: [
      'An existing outline already exists in Aura_Source.final_structure (`hasExistingOutline === true`).',
      'Official Syllabus is uploaded and Marked/Approved Source Textbook is ready.',
      'Phase 1 Domain Cards have not been generated yet or the teacher requested a full Phase 1 re-audit.',
    ],
    positiveTriggerPatterns: [
      'audit our existing outline',
      'reconcile outline with syllabus and textbook',
      'run tri-source audit',
      'update our outline with this syllabus',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 1,
    targetLevel: 'Domain',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 1 Domain report editor that applies teacher feedback (reclassifying items between alignedScope, missingScope, and outOfScope, renaming Domains/Subdomains, editing sections, or resolving warnings) while preserving Domain IDs.',
    whenToUse: [
      'Phase 1 Domain report cards already exist in the session.',
      'Teacher requests a scope move, rename, addition, removal, split, merge, or summary/section edit on a Phase 1 Domain report.',
    ],
    positiveTriggerPatterns: [
      'move from out of scope to aligned scope',
      'include this topic in domain 1',
      'skip this chapter',
      'rename domain',
      'merge subdomains',
      'split this subdomain',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 1,
    targetLevel: 'Domain',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 1 Domain report diagnostic prober that answers teacher questions about classification rationale, textbook coordinates, auditDetails deficits, and curriculum tradeoffs without mutating the Phase 1 report.',
    whenToUse: [
      'Phase 1 Domain report cards already exist in the session.',
      'Teacher asks an explanatory or diagnostic question ("Why is X out of scope?", "Which textbook sections cover Domain 2?") with no mutation directive.',
    ],
    positiveTriggerPatterns: [
      'why is this marked as out of scope',
      'which textbook sections cover',
      'explain why this chapter needs an upgrade',
      'what does the syllabus say about',
    ],
  },
  {
    id: 'PhasesMode/Input/Empty/Phase2_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 2,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 2 Course Structure (Units & Chapters) generator that transforms an approved Phase 1 Domain into 1 cohesive Unit with ordered Chapters (Options A/B/D/E) or multiple sibling Units (Option C) while conserving 100% of alignedScope and missingScope.',
    whenToUse: [
      'Phase 1 Domain is approved (`phase1Completed === true`) and `hasExistingOutline === false`.',
      'Teacher selected Option A (`suggested`), Option B (`direct` 1-to-1), Option C (`subdomains_sections` multi-unit), or Option D/E (`custom`/`other`).',
    ],
    positiveTriggerPatterns: [
      'approved domain',
      'proceed to phase 2',
      'suggested unit & chapter sequence',
      'adopt the domain as the unit',
      'use the subdomains as units and their sections as chapters',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase2_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase2_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 2,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Phase 2 Course Structure reconciler that locks the Unit & Chapter skeleton while preserving permanent `unitId`, `existingChapterId`, and `existingChapterTitle` links and folding upgrades/gaps into `integratedGaps`.',
    whenToUse: [
      'Phase 1 Existing-Unit/Domain audit is approved and `hasExistingOutline === true`.',
      'Teacher selected Option A, B, C, D, or E for structuring the existing Unit.',
    ],
    positiveTriggerPatterns: [
      'approved domain',
      'proceed to phase 2',
      'reconcile unit and chapter structure',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 2,
    targetLevel: 'Unit',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 2 Unit & Chapter structure editor supporting Unit/Chapter renames, chapter merges, chapter splits, chapter reordering, section/coordinate moves, and multi-unit sibling preservation.',
    whenToUse: [
      'Phase 2 Unit & Chapter report already exists for the active Domain.',
      'Teacher requests renaming a Unit or Chapter, merging/splitting/reordering Chapters, or moving sections/gaps between Chapters.',
    ],
    positiveTriggerPatterns: [
      'rename the unit',
      'rename chapter',
      'merge chapter 1 and chapter 2',
      'split chapter 2 into two chapters',
      'move chapter 3 before chapter 2',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 2,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 2 Course Structure diagnostic prober that explains chapter sequencing rationale, textbook coordinate load per chapter, integrated gap placement, and existing-chapter mappings without mutating the Phase 2 report.',
    whenToUse: [
      'Phase 2 Unit & Chapter report already exists for the active Domain.',
      'Teacher asks an explanatory or diagnostic question about the Unit/Chapter structure with zero mutation directives.',
    ],
    positiveTriggerPatterns: [
      'why are these chapters ordered this way',
      'how much textbook material is in chapter 2',
      'where is the syllabus gap placed',
      'is chapter 3 overloaded',
    ],
  },
  {
    id: 'PhasesMode/Input/Empty/Phase3_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase3_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 3,
    targetLevel: 'Chapter',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 3 Chapter Pedagogical Contents generator that authors conceptual descriptions, 4 progressive Bloom objectives ("You will be able to..."), "I know..." prerequisites, and 2–5 constructively aligned Topics per Chapter (Options A–D).',
    whenToUse: [
      'Phase 2 Unit & Chapter structure is approved for the active Unit and `hasExistingOutline === false`.',
      'Teacher selects Option A (suggested Topics), Option B (Chapter Sections as Topics), Option C (custom Topic titles), or Option D (custom instructions) to enter Phase 3.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 3',
      'confirmed course structure for unit',
      'draft a suggested topic list',
      'use the chapter sections directly as the topic titles',
      'custom topic titles for each chapter',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase3_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase3_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 3,
    targetLevel: 'Chapter',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Tri-Source Phase 3 Chapter Pedagogical Contents reconciliation and upgrade prompt that preserves permanent unitId, existingChapterId, and existingTopicId values while upgrading objectives to 4 Bloom rungs, prerequisites to "I know...", and topics to 2–5 per Chapter.',
    whenToUse: [
      'Phase 2 Unit & Chapter structure is approved and `hasExistingOutline === true`.',
      'Teacher advances to Phase 3 or switches Phase 3 Topic structuring option (Options A–D) for an existing Unit.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 3 for existing unit',
      'reconcile chapter pedagogical contents',
      'upgrade chapter objectives and topics in phase 3',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 3,
    targetLevel: 'Chapter',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 3 Chapter Pedagogical Contents editor that renames, merges, splits, adds, removes, or reorders Topics (keeping 2–5 per Chapter), rewrites Bloom objectives or "I know..." prerequisites, and updates alignedObjectives without dropping untouched Chapters.',
    whenToUse: [
      'Phase 3 Chapter Pedagogical Contents report already exists for the active Unit.',
      'Teacher requests a Topic, Objective, Prerequisite, or Chapter description modification (including polite modal requests).',
    ],
    positiveTriggerPatterns: [
      'rename topic',
      'merge topic 1 and topic 2',
      'split topic 2 into two topics',
      'rewrite objective 3',
      'add a prerequisite',
      'align topic 2 with objective 4',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 3,
    targetLevel: 'Chapter',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 3 Pedagogical & Constructive Alignment consultation prompt that explains Bloom progression, Topic-to-Objective coverage, textbook coordinate mapping, and prerequisite readiness without mutating the Phase 3 report.',
    whenToUse: [
      'Phase 3 Chapter Pedagogical Contents report already exists for the active Unit.',
      'Teacher asks a diagnostic or explanatory question about Topics, Objectives, or Prerequisites with zero mutation directives.',
    ],
    positiveTriggerPatterns: [
      'why are there 3 topics in chapter 1',
      'which topic covers objective 4',
      'how do these objectives progress across bloom levels',
      'why was this prerequisite included',
    ],
  },
  {
    id: 'PhasesMode/Input/Empty/Phase4_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 4,
    targetLevel: 'Header',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 4 Content Mapping & Micro-Objective Segmenting generator that maps source-language textbook/synthesized prose, authors 5-part English PCK commentParts and a single-paragraph English downstream-AI directive, and segments each Topic into 1–3 teachable parts (plannedSegments).',
    whenToUse: [
      'Phase 3 Chapter Pedagogical Contents are confirmed for the active Unit and `hasExistingOutline === false`.',
      'Teacher enters Phase 4, resumes Phase 4, or executes single-topic sequential mapping.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 4',
      'confirmed chapter pedagogical contents',
      'resume phase 4',
      'map textbook content for topics',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase4_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase4_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 4,
    targetLevel: 'Header',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Tri-Source Phase 4 Content Mapping & Upgrade prompt that preserves permanent unitId, existingChapterId, existingTopicId, existingHeaderId, and existingSegmentId values while refining source-language content, authoring 5-part English downstream-AI directives, and planning 1–3 segments per Topic.',
    whenToUse: [
      'Phase 3 Chapter Pedagogical Contents are confirmed and `hasExistingOutline === true`.',
      'Teacher enters or resumes Phase 4 for an existing Unit.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 4 for existing unit',
      'reconcile phase 4 content mapping',
      'upgrade existing headers and comments in phase 4',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 4,
    targetLevel: 'Header',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 4 Content Mapping editor that refines mapped source-language content, updates 5-part English commentParts and single-paragraph downstream-AI directives, or merges/splits/renames plannedSegments (1–3 max per Topic) without dropping untouched Topics or Chapters.',
    whenToUse: [
      'Phase 4 Content Mapping report already exists for the active Unit.',
      'Teacher requests an edit to a Topic’s mapped content, 5-part downstream-AI directive, or plannedSegments (including polite modal requests).',
    ],
    positiveTriggerPatterns: [
      'refine header 1.2',
      'add an analogy to topic 1.1',
      'combine the 2 planned segments in topic 1.2',
      'split topic 1.1 into 2 segments',
      'update the downstream-ai comment',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 4,
    targetLevel: 'Header',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 4 Content Mapping, 5-Part Downstream-AI Directive & Segmenting consultation prompt that explains mapped textbook coordinates, source-language preservation, 5-part PCK directives, and planned segment splits without mutating the Phase 4 report.',
    whenToUse: [
      'Phase 4 Content Mapping report already exists for the active Unit.',
      'Teacher asks a diagnostic or explanatory question about mapped content, comments, or planned segments with zero mutation directives.',
    ],
    positiveTriggerPatterns: [
      'why was topic 1.2 kept as 1 segment',
      'which textbook coordinates are mapped to topic 1.1',
      'explain the downstream-ai directive for header 1.1',
      'how many planned segments are in chapter 1',
    ],
  },
  {
    id: 'PhasesMode/Input/Empty/Phase5_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase5_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 5,
    targetLevel: 'Segment',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 5 Segmentation generator that splits each Topic’s Phase 4 mapped content across its 1–3 planned micro-objective segments (Options A–F), preserving source language in content and authoring a single-paragraph English downstream-AI generation directive in comment.',
    whenToUse: [
      'Phase 4 Content Mapping is confirmed for the active Unit and `hasExistingOutline === false`.',
      'Teacher selects Option A (planned segments), Option B (aligned objectives), Option C (Topic sections), Option D (mapped source headings), Option E (custom segment titles), or Option F (custom instructions) to enter Phase 5.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 5',
      'confirmed content mapping for unit',
      'use the planned micro-objective segment titles',
      'use the sections under the topics as the segment titles',
      'use the mapped source headings under each topic as the segment titles',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase5_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase5_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 5,
    targetLevel: 'Segment',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Tri-Source Phase 5 Segmentation & Upgrade prompt that preserves permanent unitId, existingChapterId, existingTopicId, existingSegmentId, and sourceHeaderIds while splitting Phase 4 source-language content and authoring single-paragraph English downstream-AI directives.',
    whenToUse: [
      'Phase 4 Content Mapping is confirmed and `hasExistingOutline === true`.',
      'Teacher enters, resumes, or switches Phase 5 option mode (Options A–E) for an existing Unit.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 5 for existing unit',
      'reconcile phase 5 segmentation',
      'upgrade existing segments in phase 5',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 5,
    targetLevel: 'Segment',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 5 Segmentation editor that refines segment source-language content, updates the single-paragraph English downstream-AI directive, or splits/merges/renames segments (1–3 max per Topic) without dropping untouched Segments, Topics, or Chapters.',
    whenToUse: [
      'Phase 5 Segmentation report already exists for the active Unit.',
      'Teacher requests an edit to a Segment’s title, source-language content, or English downstream-AI directive (including polite modal requests).',
    ],
    positiveTriggerPatterns: [
      'refine segment 1.1.1',
      'split scene 1.1.2 into two segments',
      'merge segment 1.1.1 and 1.1.2',
      'update the comment for segment 1.2.1',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 5,
    targetLevel: 'Segment',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 5 Segmentation, Source-Language Slicing & Downstream-AI Directive consultation prompt that explains how Topic content was partitioned across segments and how each segment’s English directive guides downstream generation without mutating the Phase 5 report.',
    whenToUse: [
      'Phase 5 Segmentation report already exists for the active Unit.',
      'Teacher asks a diagnostic or explanatory question about segments, content slicing, or directives with zero mutation directives.',
    ],
    positiveTriggerPatterns: [
      'why was topic 1.1 split into 2 segments',
      'what is the downstream-ai directive for segment 1.1.1',
      'which header coordinates are linked to segment 1.2.1',
    ],
  },
  {
    id: 'PhasesMode/Input/Empty/Phase6_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase6_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputEmpty',
    phase: 6,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: false,
    emitsPhase6ConfirmGeneration: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: false,
    requiresActivePhaseReport: false,
    description:
      'Greenfield Phase 6 Schema Compilation Proposal generator that translates the confirmed Phases 1–5 curriculum into a 5-step confirm_generation proposal card ready to compile into Aura_Source.final_structure and the Review sandbox.',
    whenToUse: [
      'All 5 curriculum design phases (1 → 2 → 3 → 4 → 5) are confirmed for the active Unit and `hasExistingOutline === false`.',
      'Teacher approves Phase 5 Segmentation and proceeds to Phase 6 Schema Compilation.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 6',
      'confirmed segmentation for unit',
      'compile phase 6 schema',
      'generate the final outline structure',
    ],
  },
  {
    id: 'PhasesMode/Input/Existing/Phase6_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase6_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'InputExisting',
    phase: 6,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: false,
    emitsPhase6ConfirmGeneration: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Existing-Outline Phase 6 Non-Destructive Schema Compilation Proposal generator that compiles the confirmed Phases 1–5 Unit while preserving all permanent unitId, existingChapterId, existingTopicId, existingHeaderId, and existingSegmentId values and all untouched Units in Aura_Source.final_structure.',
    whenToUse: [
      'All 5 curriculum design phases (1 → 2 → 3 → 4 → 5) are confirmed for an existing Unit (`hasExistingOutline === true`).',
      'Teacher advances to Phase 6 Schema Compilation for an existing Outline.',
    ],
    positiveTriggerPatterns: [
      'proceed to phase 6 for existing unit',
      'compile upgraded unit into existing outline',
      'merge phase 6 into final_structure',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackEdit',
    phase: 6,
    targetLevel: 'Unit',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: false,
    emitsPhase6ConfirmGeneration: true,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'In-place Phase 6 Schema Compilation Proposal editor that refines the pending compilation proposal (summary, objective, 5-step breakdown, approach, and refinedPrompt) and re-emits confirm_generation ready for immediate Approve & Generate.',
    whenToUse: [
      'A Phase 6 Schema Compilation Proposal is active/pending for the focused Unit.',
      'Teacher requests an adjustment or constraint on the Phase 6 compilation proposal before clicking Approve & Generate.',
    ],
    positiveTriggerPatterns: [
      'update the compilation proposal',
      'preserve custom bibliography content during compilation',
      'refine the phase 6 proposal summary',
    ],
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt',
    filePath: 'src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt.ts',
    mode: 'PhasesMode',
    subMode: 'FeedbackChat',
    phase: 6,
    targetLevel: 'Unit',
    mutatesReportInPlace: false,
    emitsPhase1DomainsTag: false,
    emitsPhase2StructureTag: false,
    emitsPhase3ContentsTag: false,
    emitsPhase4MappingTag: false,
    emitsPhase5SegmentationTag: false,
    emitsPhase6ConfirmGeneration: false,
    requiresUploadedSyllabus: true,
    requiresApprovedTextbook: true,
    requiresExistingOutline: null,
    requiresActivePhaseReport: true,
    description:
      'Read-only Phase 6 Schema Compilation & Audit consultation prompt that answers questions about the compiled Unit structure, Aura_Bibliography.content syncing, or permanent ID preservation without replacing the pending compilation proposal.',
    whenToUse: [
      'Phase 6 is active for the focused Unit.',
      'Teacher asks a read-only question about what Phase 6 will compile or how Aura_Source.final_structure / Aura_Bibliography.content will be updated.',
    ],
    positiveTriggerPatterns: [
      'what gets written to aura_bibliography on approval',
      'how many chapters and segments will be compiled',
      'will existing units be preserved when i approve',
    ],
  },
  {
    id: 'SurgicalMode/Unit_Surgical_Prompt',
    filePath: 'src/utils/OutlinePrompts/SurgicalMode/Unit_Surgical_Prompt.ts',
    mode: 'SurgicalMode',
    subMode: 'Surgical',
    phase: null,
    targetLevel: 'Unit',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsSurgicalConfirmGeneration: true,
    requiresUploadedSyllabus: false,
    requiresApprovedTextbook: false,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Direct surgical Unit-level outline editor that renames a Unit, reorders Chapters within a Unit, or adds/removes/merges Unit structure while preserving all permanent IDs and untouched Units in Aura_Source.final_structure.',
    whenToUse: [
      'An existing outline is present in Aura_Source.final_structure (`hasExistingOutline === true`).',
      'Teacher requests a direct surgical modification to a Unit outside the 6-phase curriculum workflow.',
    ],
    positiveTriggerPatterns: [
      'surgically update unit',
      'surgically rename unit',
      'reorder chapters in unit',
      'surgically edit unit',
    ],
  },
  {
    id: 'SurgicalMode/Chapter_Surgical_Prompt',
    filePath: 'src/utils/OutlinePrompts/SurgicalMode/Chapter_Surgical_Prompt.ts',
    mode: 'SurgicalMode',
    subMode: 'Surgical',
    phase: null,
    targetLevel: 'Chapter',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsSurgicalConfirmGeneration: true,
    requiresUploadedSyllabus: false,
    requiresApprovedTextbook: false,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Direct surgical Chapter-level outline editor that updates a Chapter’s title, 2–3 sentence conceptual description, 4 progressive "You will be able to..." Bloom objectives, or 3–5 "I know..." prerequisites while preserving all Topic headers and segments verbatim.',
    whenToUse: [
      'An existing outline is present in Aura_Source.final_structure (`hasExistingOutline === true`).',
      'Teacher requests a direct surgical modification to a Chapter’s title, description, objectives, or prerequisites.',
    ],
    positiveTriggerPatterns: [
      'surgically update chapter',
      'surgically edit chapter objectives',
      'update chapter description and prerequisites',
      'rename chapter in existing outline',
    ],
  },
  {
    id: 'SurgicalMode/Topic_Surgical_Prompt',
    filePath: 'src/utils/OutlinePrompts/SurgicalMode/Topic_Surgical_Prompt.ts',
    mode: 'SurgicalMode',
    subMode: 'Surgical',
    phase: null,
    targetLevel: 'Topic',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsSurgicalConfirmGeneration: true,
    requiresUploadedSyllabus: false,
    requiresApprovedTextbook: false,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Direct surgical Topic & Header (data) outline editor that renames, adds, removes, merges, splits, or reorders Topics within a Chapter or updates a Topic’s mapped source-language header content and English downstream-AI directive while keeping all untouched nodes verbatim.',
    whenToUse: [
      'An existing outline is present in Aura_Source.final_structure (`hasExistingOutline === true`).',
      'Teacher requests a direct surgical modification to a Topic or its mapped source headers (`data`).',
    ],
    positiveTriggerPatterns: [
      'surgically update topic',
      'surgically edit topic headers',
      'add a topic to chapter',
      'update header content or comment in topic',
    ],
  },
  {
    id: 'SurgicalMode/Segment_Surgical_Prompt',
    filePath: 'src/utils/OutlinePrompts/SurgicalMode/Segment_Surgical_Prompt.ts',
    mode: 'SurgicalMode',
    subMode: 'Surgical',
    phase: null,
    targetLevel: 'Segment',
    mutatesReportInPlace: true,
    emitsPhase1DomainsTag: false,
    emitsSurgicalConfirmGeneration: true,
    requiresUploadedSyllabus: false,
    requiresApprovedTextbook: false,
    requiresExistingOutline: true,
    requiresActivePhaseReport: false,
    description:
      'Direct surgical Segment-level outline editor that refines, splits, merges, renames, or reorders a Topic’s 1–3 chronological segments, updating source-language content and/or the single-paragraph English downstream-AI directive while preserving all untouched nodes verbatim.',
    whenToUse: [
      'An existing outline is present in Aura_Source.final_structure (`hasExistingOutline === true`).',
      'Teacher requests a direct surgical modification to a Segment’s title, content, or English directive.',
    ],
    positiveTriggerPatterns: [
      'surgically update segment',
      'surgically edit segment',
      'split segment in existing outline',
      'update segment content and comment',
    ],
  },
] as const;

export const OUTLINE_PROMPT_CATALOGUE_BY_ID: Readonly<Record<string, OutlinePromptCatalogueEntry>> =
  Object.fromEntries(OUTLINE_PROMPT_CATALOGUE.map(entry => [entry.id, entry]));

export function getOutlinePromptCatalogueEntry(
  id: OutlinePromptId,
): OutlinePromptCatalogueEntry | undefined {
  return OUTLINE_PROMPT_CATALOGUE_BY_ID[id];
}

export function getPhase1PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 1);
}

export function getPhase2PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 2);
}

export function getPhase3PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 3);
}

export function getPhase4PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 4);
}

export function getPhase5PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 5);
}

export function getPhase6PromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.phase === 6);
}

export function getSurgicalPromptCatalogueEntries(): readonly OutlinePromptCatalogueEntry[] {
  return OUTLINE_PROMPT_CATALOGUE.filter(entry => entry.mode === 'SurgicalMode');
}
