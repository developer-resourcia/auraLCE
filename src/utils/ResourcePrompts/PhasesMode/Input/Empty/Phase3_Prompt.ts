import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { normalizeResourceCartridge } from '../../../Framework/shared';
import { buildCartridgePhase3BlueprintPrompt } from '../../../Phase3Mode';

export function buildResourcePhase3EmptyPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const cartridge =
    normalizeResourceCartridge(status?.selectedCartridge) ??
    normalizeResourceCartridge(status?.existingCartridge) ??
    'tree-stepwise';
  return buildCartridgePhase3BlueprintPrompt(cartridge, {
    className: targetSnapshot?.className,
    subjectName: targetSnapshot?.subjectName,
    chapterId: status?.chapterId || targetSnapshot?.chapterId || 'chapter-1',
    chapterTitle: status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter',
    chapterDescription: status?.chapterDescription,
    chapterObjectives: status?.chapterObjectives,
    contentLanguage: status?.contentLanguage,
    topicsSource: status?.chapterTopicsSource ?? [],
    imageTopics: status?.imageStepwiseTopics,
  });
}
