export type AttachmentRole =
  | 'content_source'
  | 'question_import_source'
  | 'visual_asset'
  | 'pedagogical_reference'
  | 'structure_reference';

export type AttachmentSourceRelationship = 'supplement' | 'override_focus';

export type AttachmentReuseScope = 'message_only' | 'session_reference' | 'saved_engine_file';

export interface AttachmentInterpretation {
  role: AttachmentRole;
  roleLabel: string;
  sourceRelationship: AttachmentSourceRelationship;
  sourceRelationshipLabel: string;
  reuseScope: AttachmentReuseScope;
  reuseScopeLabel: string;
  guidance: string;
}

export interface InferAttachmentInterpretationInput {
  stage?: string | null;
  fileName?: string | null;
  ext?: string | null;
  mimeType?: string | null;
  isImage?: boolean;
  kind?: 'upload' | 'source' | null;
  userPrompt?: string | null;
  isSavedInLibrary?: boolean;
  isSessionReference?: boolean;
  explicitRole?: AttachmentRole | null;
  explicitSourceRelationship?: AttachmentSourceRelationship | null;
}

const IMAGE_EXT_RE = /^(png|jpe?g|webp|gif|svg)$/i;
const QUESTION_PROMPT_RE =
  /\b(questions?|mcqs?|quiz(?:zes)?|worksheets?|exams?|tests?|assessments?|problems?\s+set|convert\s+questions|extract\s+questions|import\s+questions)\b/i;
const STRUCTURE_PROMPT_RE =
  /\b(syllabus|table\s+of\s+contents|toc|curriculum\s+map|chapter\s+list|unit\s+structure|outline\s+structure)\b/i;
const PEDAGOGICAL_PROMPT_RE =
  /\b(style\s+guide|rubric|template|pedagog(?:y|ical)|tone\s+reference|like\s+this\s+style|follow\s+this\s+format|example\s+format)\b/i;
const VISUAL_PROMPT_RE =
  /\b(diagram|figure|illustration|chart|slide\s+visual|caption|image\s+reference|screenshot)\b/i;
const OVERRIDE_FOCUS_PROMPT_RE =
  /\b(only\s+(?:use|from)\s+(?:this|the\s+attached)|exclusively\s+from\s+(?:this|the\s+attached)|based\s+(?:solely|only)\s+on\s+(?:this|the\s+attached)|use\s+this\s+(?:file|pdf|docx|worksheet|document)\s+instead|from\s+this\s+worksheet)\b/i;

export const ATTACHMENT_ROLE_LABELS: Record<AttachmentRole, string> = {
  content_source: 'Content Source',
  question_import_source: 'Question / Assessment Import Source',
  visual_asset: 'Visual / Diagram Asset',
  pedagogical_reference: 'Pedagogical / Style Reference',
  structure_reference: 'Curriculum / Structure Reference',
};

export const ATTACHMENT_RELATIONSHIP_LABELS: Record<AttachmentSourceRelationship, string> = {
  supplement: 'Supplement to Workspace Source',
  override_focus: 'Primary Task Focus (subordinate to workspace curriculum & stage schema)',
};

export const ATTACHMENT_SCOPE_LABELS: Record<AttachmentReuseScope, string> = {
  message_only: 'Current Message Only',
  session_reference: 'Active Chat Session Reference',
  saved_engine_file: 'Saved Workspace Engine File',
};

export function inferAttachmentInterpretation(
  input: InferAttachmentInterpretationInput,
): AttachmentInterpretation {
  const stage = String(input.stage || '').trim();
  const ext = String(input.ext || '').trim().toLowerCase();
  const mime = String(input.mimeType || '').trim().toLowerCase();
  const fileName = String(input.fileName || '').trim();
  const prompt = String(input.userPrompt || '').trim();
  const isImage =
    Boolean(input.isImage) || IMAGE_EXT_RE.test(ext) || mime.startsWith('image/');

  let role: AttachmentRole = 'content_source';
  if (input.explicitRole && ATTACHMENT_ROLE_LABELS[input.explicitRole]) {
    role = input.explicitRole;
  } else if (isImage) {
    role = 'visual_asset';
  } else if (stage === 'Outline' || STRUCTURE_PROMPT_RE.test(prompt) || /\b(syllabus|toc|outline)\b/i.test(fileName)) {
    role = 'structure_reference';
  } else if (
    stage === 'Practice' ||
    stage === 'Quiz' ||
    QUESTION_PROMPT_RE.test(prompt) ||
    /\b(worksheet|quiz|exam|test|questions|mcq)\b/i.test(fileName)
  ) {
    role = 'question_import_source';
  } else if (PEDAGOGICAL_PROMPT_RE.test(prompt) || /\b(rubric|template|style)\b/i.test(fileName)) {
    role = 'pedagogical_reference';
  } else if ((stage === 'Present' || stage === 'Lesson') && VISUAL_PROMPT_RE.test(prompt)) {
    role = 'visual_asset';
  } else {
    role = 'content_source';
  }

  let sourceRelationship: AttachmentSourceRelationship = 'supplement';
  if (
    input.explicitSourceRelationship === 'supplement' ||
    input.explicitSourceRelationship === 'override_focus'
  ) {
    sourceRelationship = input.explicitSourceRelationship;
  } else if (OVERRIDE_FOCUS_PROMPT_RE.test(prompt)) {
    sourceRelationship = 'override_focus';
  }

  let reuseScope: AttachmentReuseScope = 'message_only';
  if (input.isSavedInLibrary || input.kind === 'source') {
    reuseScope = 'saved_engine_file';
  } else if (input.isSessionReference) {
    reuseScope = 'session_reference';
  }

  const guidanceParts: string[] = [];
  if (role === 'question_import_source') {
    guidanceParts.push(
      'Extract or adapt assessment items from this file and normalize them into the active stage strict question schema (zero-based MCQ correctAnswer, required IDs).',
    );
  } else if (role === 'visual_asset') {
    guidanceParts.push(
      'Use visual details, labels, or diagrams from this asset to ground slide/lesson visuals, image descriptions, or annotations.',
    );
  } else if (role === 'structure_reference') {
    guidanceParts.push(
      'Use headings and sequence cues from this file to organize units, chapters, topics, or segments.',
    );
  } else if (role === 'pedagogical_reference') {
    guidanceParts.push(
      'Follow the pedagogical tone, scaffolding pattern, or formatting style shown in this reference without overriding canonical curriculum facts.',
    );
  } else {
    guidanceParts.push(
      'Use explanations, definitions, and worked examples from this file to enrich the target curriculum content.',
    );
  }

  if (sourceRelationship === 'override_focus') {
    guidanceParts.push(
      'Prioritize this attached file as the primary material for the requested task while strictly preserving the workspace target identity, immutable titles, and stage JSON schema.',
    );
  } else {
    guidanceParts.push(
      'Treat this file as supplementary to the canonical workspace curriculum (Aura_Source); never contradict canonical chapter scope or break stage schema.',
    );
  }

  return {
    role,
    roleLabel: ATTACHMENT_ROLE_LABELS[role],
    sourceRelationship,
    sourceRelationshipLabel: ATTACHMENT_RELATIONSHIP_LABELS[sourceRelationship],
    reuseScope,
    reuseScopeLabel: ATTACHMENT_SCOPE_LABELS[reuseScope],
    guidance: guidanceParts.join(' '),
  };
}

export function formatAttachmentControlHeader(interp: AttachmentInterpretation): string {
  return `[Attachment Control: Role=${interp.roleLabel} | Priority=${interp.sourceRelationshipLabel} | Scope=${interp.reuseScopeLabel}]\nGuidance: ${interp.guidance}`;
}
