import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import {
  PHASE1_CARD_SECTIONS_RULE,
  PHASE1_CARD_SUMMARY_RULE,
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
} from '../OutlinePrompts/Framework/shared';
import {
  buildOutlinePhase1PromptForTarget,
  buildOutlinePhase2PromptForTarget,
  buildOutlinePhase3PromptForTarget,
  buildOutlinePhase4PromptForTarget,
  buildOutlinePhase5PromptForTarget,
  buildOutlinePhase6PromptForTarget,
  buildOutlineSurgicalPromptForTarget,
  isOutlineSurgicalModeActive,
} from '../OutlinePrompts/Framework/OutlineHandler_Prompt';

export {
  PHASE1_CARD_SUMMARY_RULE,
  PHASE1_CARD_SECTIONS_RULE,
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  buildOutlinePhase1PromptForTarget,
  buildOutlinePhase2PromptForTarget,
  buildOutlinePhase3PromptForTarget,
  buildOutlinePhase4PromptForTarget,
  buildOutlinePhase5PromptForTarget,
  buildOutlinePhase6PromptForTarget,
  buildOutlineSurgicalPromptForTarget,
};

export function buildOutlineAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const unitHint =
    typeof targetSnapshot?.unitTitle === 'string' && targetSnapshot.unitTitle.trim()
      ? `Active Unit: "${targetSnapshot.unitTitle.trim()}"`
      : 'Active Unit: Full Subject Outline';
  const chapterHint =
    typeof targetSnapshot?.chapterTitle === 'string' && targetSnapshot.chapterTitle.trim()
      ? `Active Chapter: "${targetSnapshot.chapterTitle.trim()}"`
      : 'Active Chapter: All chapters in scope';

  const status = targetSnapshot?.outlineSourceStatus;
  const phase1DirectiveLines: string[] = [];
  let isSurgicalTurn = false;
  let isPhase2Turn = false;
  let isPhase3Turn = false;
  let isPhase4Turn = false;
  let isPhase5Turn = false;
  let isPhase6Turn = false;

  if (isOutlineSurgicalModeActive(targetSnapshot)) {
    isSurgicalTurn = true;
    phase1DirectiveLines.push(buildOutlineSurgicalPromptForTarget(targetSnapshot), '');
  } else if (status) {
    const isPhase1GateOrInput =
      !status.hasUploadedSyllabus ||
      (status.markedDocCount === 0 && status.sourceDocCount > 0 && !status.sourceDocApproved) ||
      (status.markedDocCount === 0 && status.sourceDocCount === 0) ||
      !status.phase1Completed ||
      status.phase1FeedbackMode === 'edit' ||
      status.phase1FeedbackMode === 'chat';
    const isPhase2InputOrFeedback =
      !isPhase1GateOrInput &&
      ((!status.phase2BCompleted && !status.phase2Completed) ||
        status.phase2FeedbackMode === 'edit' ||
        status.phase2FeedbackMode === 'chat');
    const isPhase3InputOrFeedback =
      !isPhase1GateOrInput &&
      !isPhase2InputOrFeedback &&
      (!status.phase3Completed ||
        status.phase3FeedbackMode === 'edit' ||
        status.phase3FeedbackMode === 'chat');
    const isPhase4InputOrFeedback =
      !isPhase1GateOrInput &&
      !isPhase2InputOrFeedback &&
      !isPhase3InputOrFeedback &&
      (!status.phase4Completed ||
        status.phase4FeedbackMode === 'edit' ||
        status.phase4FeedbackMode === 'chat');
    const isPhase5InputOrFeedback =
      !isPhase1GateOrInput &&
      !isPhase2InputOrFeedback &&
      !isPhase3InputOrFeedback &&
      !isPhase4InputOrFeedback &&
      (!status.phase5Completed ||
        status.phase5FeedbackMode === 'edit' ||
        status.phase5FeedbackMode === 'chat');

    if (isPhase1GateOrInput) {
      phase1DirectiveLines.push(buildOutlinePhase1PromptForTarget(targetSnapshot));
    } else if (isPhase2InputOrFeedback) {
      isPhase2Turn = true;
      phase1DirectiveLines.push(buildOutlinePhase2PromptForTarget(targetSnapshot));
    } else if (isPhase3InputOrFeedback) {
      isPhase3Turn = true;
      phase1DirectiveLines.push(buildOutlinePhase3PromptForTarget(targetSnapshot));
    } else if (isPhase4InputOrFeedback) {
      isPhase4Turn = true;
      phase1DirectiveLines.push(buildOutlinePhase4PromptForTarget(targetSnapshot));
    } else if (isPhase5InputOrFeedback) {
      isPhase5Turn = true;
      phase1DirectiveLines.push(buildOutlinePhase5PromptForTarget(targetSnapshot));
    } else {
      isPhase6Turn = true;
      phase1DirectiveLines.push(buildOutlinePhase6PromptForTarget(targetSnapshot));
    }
    phase1DirectiveLines.push('');
  } else {
    phase1DirectiveLines.push(buildOutlinePhase1PromptForTarget(targetSnapshot), '');
  }

  if (isSurgicalTurn) {
    return [
      `STAGE: OUTLINE (Surgical Mode — Non-Destructive ${status?.surgicalTargetLevel ?? 'Unit'}-Level Outline Modification)`,
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  if (isPhase2Turn) {
    return [
      'STAGE: OUTLINE (Curriculum Structure & Phase 2 Course Structure — Units, Chapters & Provisional Sections)',
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  if (isPhase3Turn) {
    return [
      'STAGE: OUTLINE (Curriculum Structure & Phase 3 Chapter Pedagogical Contents — Descriptions, Prerequisites, 4 Bloom Objectives & Constructively Aligned Topics)',
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  if (isPhase4Turn) {
    return [
      'STAGE: OUTLINE (Curriculum Structure & Phase 4 Mapping Contents — Source-Language Content, 5-Part PCK Directives & Planned Segments)',
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  if (isPhase5Turn) {
    return [
      'STAGE: OUTLINE (Curriculum Structure & Phase 5 Segmentation — Source-Language Content Slicing & Single-Paragraph English Downstream-AI Directives)',
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  if (isPhase6Turn) {
    return [
      'STAGE: OUTLINE (Curriculum Structure & Phase 6 Schema Compilation — Translate Confirmed Phases 1–5 Curriculum into Strict Aura_Source.final_structure JSON Proposal)',
      `Context Scope: ${unitHint} | ${chapterHint}`,
      '',
      ...phase1DirectiveLines,
    ].join('\n');
  }

  return [
    'STAGE: OUTLINE (Curriculum Structure & Phase 1 Domain Alignment — Syllabus vs. Textbook & Existing Outline Reconciliation)',
    `Context Scope: ${unitHint} | ${chapterHint}`,
    '',
    ...phase1DirectiveLines,
  ].join('\n');
}
