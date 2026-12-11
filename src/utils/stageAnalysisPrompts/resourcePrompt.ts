import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildStep1SourceAnalysisDirections } from '../sourceContentEngine';
import { buildStep1McqPlanningDirections } from '../mcqQualityEngine';
import { buildStep1QuestionFormatDirections } from '../questionFormatEngine';
import {
  buildCartridgeSpecificResourceDirections,
  buildResourcePhase1HandlerPrompt,
} from '../ResourcePrompts/Framework/promptCatalogue';

export function buildResourceAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const resStatus = targetSnapshot?.resourceSourceStatus;
  if (
    resStatus &&
    !resStatus.surgicalTargetKind &&
    (!resStatus.phase1Completed || !resStatus.phase2Completed || !resStatus.phase3Completed)
  ) {
    return buildResourcePhase1HandlerPrompt(targetSnapshot);
  }
  const chosenCartridge =
    resStatus?.selectedCartridge ?? resStatus?.existingCartridge ?? 'tree-stepwise';
  return [
    'STAGE: RESOURCES (Chapter Study Material — Cartridge-Driven Overview, Objectives, Introduction, Key Words, Step-by-Step Understanding, Exercise, Assignment & Section Checkpoints)',
    buildCartridgeSpecificResourceDirections(chosenCartridge, resStatus?.contentLanguage),
    buildStep1SourceAnalysisDirections('resources', targetSnapshot),
    buildStep1McqPlanningDirections('resources', targetSnapshot),
    buildStep1QuestionFormatDirections('resources', targetSnapshot),
    'STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR RESOURCES:',
    '- Inspect the active chapter resource sections and outline topics in the snapshot.',
    '- Propose which resource sections or topics will be generated or refined strictly matching the selected Cartridge (`Tree Stepwise Cartridge`, `Image Stepwise Cartridge`, `Concept Mapping Cartridge`, or `Legacy Cartridge`).',
    '- For Low-Level Section Checkpoints (`*.mcqs`): specify how each section’s 2–3 checkpoint MCQs will be derived strictly from that individual section’s own authored content.',
    '- For Mid-Level Chapter Assessments (`exercise` & `assignment`): specify the exact content-driven mix across `multiple_choice` (MCQs), `true_or_false`, `fill_in_the_blank`, and `open_ended` questions.',
    '- Lock the selected Cartridge, Content Language, target sections, topic mappings, and question quotas into `refinedPrompt`.',
  ].join('\n');
}
