import React from 'react';
import type { StructuredAssessmentChatView } from '../../../utils/AssessmentPrompts/Framework/shared';
import { normalizeStructuredChatView } from '../../../utils/structuredMessageBubble';
import { AuraMessageCard, parseStatsFromCountLabel } from './AuraMessageCard';

export const AssessmentPhaseMessageBubble: React.FC<{
  view: StructuredAssessmentChatView;
}> = ({ view }) => {
  const normalized = normalizeStructuredChatView(view);
  const derivedStats =
    normalized.stats && normalized.stats.length > 0
      ? normalized.stats
      : parseStatsFromCountLabel(normalized.sectionCountLabel);

  return (
    <AuraMessageCard
      rootDataAttrs={{ 'data-engine-assessment-structured-bubble': true }}
      pillDataAttr="data-engine-assessment-bubble-badge"
      titleDataAttr="data-engine-bubble-title"
      subtitleDataAttr="data-engine-bubble-subtitle"
      statsDataAttr="data-engine-bubble-section-count"
      model={{
        ...(normalized.badge ? { pill: { label: normalized.badge } } : {}),
        title: normalized.heading,
        ...(normalized.subtitle ? { subtitle: normalized.subtitle } : {}),
        introduction: {
          lead: normalized.overview,
          ...(normalized.introductionPoints ? { points: normalized.introductionPoints } : {}),
        },
        ...(normalized.summary ? { summary: normalized.summary } : {}),
        ...(derivedStats.length > 0 ? { stats: derivedStats } : {}),
        breakdown: normalized.items,
        ...(normalized.extraMarkdown ? { extraMarkdown: normalized.extraMarkdown } : {}),
        ...(normalized.nextActionPrompt
          ? { footerInstruction: normalized.nextActionPrompt }
          : {}),
        ...(normalized.actionTaken ? { actionTaken: normalized.actionTaken } : {}),
      }}
    />
  );
};
