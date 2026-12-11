import React from 'react';
import type { OutlinePhaseApprovalSummary } from '../../../utils/outlineApprovalBubble';
import { sanitizeBubbleTextNoEmDash, splitScopeHeader } from '../../../utils/structuredMessageBubble';
import { AuraMessageCard, parseStatsFromCountLabel } from './AuraMessageCard';

export const OutlinePhaseApprovalBubble: React.FC<{
  approval: OutlinePhaseApprovalSummary;
}> = ({ approval }) => {
  const stageHint = approval.phaseBadge?.split(/\s*·\s*/)[0]?.trim() || 'Outline';
  const splitHdr = splitScopeHeader(approval.heading, approval.subtitle, stageHint);
  const cleanOverview = approval.overview ? sanitizeBubbleTextNoEmDash(approval.overview) : '';
  const stats = parseStatsFromCountLabel(approval.scopeCountLabel);

  return (
    <AuraMessageCard
      rootDataAttrs={{ 'data-engine-phase-approval-bubble': approval.approvedPhase }}
      pillDataAttr="data-engine-phase-approval-badge"
      titleDataAttr="data-engine-phase-approval-title"
      subtitleDataAttr="data-engine-phase-approval-subtitle"
      statsDataAttr="data-engine-phase-approval-scope-count"
      model={{
        pill: { label: approval.phaseBadge, tone: 'cyan' },
        title: splitHdr.title,
        ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
        stageHint,
        introduction: { lead: cleanOverview },
        ...(approval.optionInfo
          ? {
              summary: {
                keycap: approval.optionInfo.letter,
                badge: approval.optionInfo.badge,
                title: approval.optionInfo.title,
                text: approval.optionInfo.detail.replace(/\s*·\s*/g, ', '),
              },
            }
          : {}),
        ...(stats.length > 0 ? { stats } : {}),
        breakdown: approval.scopeTree.map(node => ({
          label: node.label,
          ...(node.sublabel ? { sublabel: node.sublabel } : {}),
          ...(node.detail ? { detail: node.detail } : {}),
          ...(node.children && node.children.length > 0 ? { bullets: node.children } : {}),
        })),
        actionTaken: {
          status: 'approved',
          label: approval.phaseBadge,
          ...(approval.nextPhaseBadge ? { nextStep: approval.nextPhaseBadge } : {}),
        },
      }}
    />
  );
};
