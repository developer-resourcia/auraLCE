import React, { createContext, useContext } from 'react';
import { ArrowRight, Check, RotateCw, X } from 'lucide-react';
import {
  extractStrictSingleSubtitle,
  sanitizeBubbleTextNoEmDash,
  splitScopeHeader,
  stripCountsFromBubbleHeading,
} from '../../../utils/structuredMessageBubble';
import { ChatText, renderChatInline } from './MarkedDocView';

export type AuraMessagePillTone = 'cyan' | 'amber' | 'red' | 'slate';

/** Thematic card accent: Aura cyan by default, Mediator violet inside Mediator bubbles. */
export type AuraMessageAccent = 'cyan' | 'violet';

const AuraMessageAccentContext = createContext<AuraMessageAccent>('cyan');

/** Recolors every thematic accent of the cards inside it (the `cyan` pill tone included). */
export const AuraMessageAccentProvider = AuraMessageAccentContext.Provider;

const ACCENT_CLASSES: Record<
  AuraMessageAccent,
  {
    pill: string;
    subtitle: string;
    proposalLead: string;
    keycapBorder: string;
    keycapText: string;
    bullet: string;
    statValue: string;
    rowNumberBorder: string;
    rowNumberText: string;
    sublabel: string;
    nextStep: string;
    nextStepRing: string;
  }
> = {
  cyan: {
    pill: 'border-cyan-400/35 text-cyan-300',
    subtitle: 'text-cyan-300/90',
    proposalLead: 'text-blue-400',
    keycapBorder: 'border-cyan-400/35',
    keycapText: 'text-cyan-200',
    bullet: 'bg-cyan-400/80',
    statValue: 'text-cyan-300',
    rowNumberBorder: 'border-cyan-400/30',
    rowNumberText: 'text-cyan-300',
    sublabel: 'text-sky-400',
    nextStep: 'text-cyan-300',
    nextStepRing: 'border-cyan-400/80',
  },
  violet: {
    pill: 'border-violet-400/40 text-violet-300',
    subtitle: 'text-violet-300/90',
    proposalLead: 'text-violet-400',
    keycapBorder: 'border-violet-400/40',
    keycapText: 'text-violet-200',
    bullet: 'bg-violet-400/80',
    statValue: 'text-violet-300',
    rowNumberBorder: 'border-violet-400/35',
    rowNumberText: 'text-violet-300',
    sublabel: 'text-violet-400',
    nextStep: 'text-violet-300',
    nextStepRing: 'border-violet-400/80',
  },
};

export interface AuraMessageStatCell {
  label: string;
  value: string;
}

export interface AuraMessageBreakdownRow {
  label: string;
  sublabel?: string;
  detail?: string;
  bullets?: string[];
}

export interface AuraMessageActionTaken {
  status: 'approved' | 'declined' | 'cancelled' | 'superseded';
  label: string;
  nextStep?: string;
}

export interface AuraMessageSummaryBlock {
  keycap?: string;
  badge?: string;
  title?: string;
  text: string;
}

export interface AuraMessageCardModel {
  /** 1. Pill: border-only (`bg-transparent`) stage/status pill */
  pill?: {
    label: string;
    tone?: AuraMessagePillTone;
  };
  /** 2. Title: concise phase/action name ONLY (zero counts, zero em-dashes) */
  title: string;
  /** 3. Subtitle: single strict leaf target ONLY (never a breadcrumb chain or count) */
  subtitle?: string;
  /** Optional stage hint for deterministic title count stripping */
  stageHint?: string;
  /** 4. Introduction: strictly ONE clean paragraph sentence (zero bullets, zero em-dashes) */
  introduction?: {
    lead?: string;
    /** Legacy points if passed are automatically promoted out of Introduction into Summary bullets */
    points?: string[];
  };
  /** 5. Summary: divided `SUMMARY` section rendered strictly as 2+ short scannable bullet sentences */
  summary?: string | string[] | AuraMessageSummaryBlock;
  /** 6. Stats: divided `STATS` section rendered as a compact 2-column border-only grid */
  stats?: AuraMessageStatCell[];
  /** 7. Breakdown: divided `BREAKDOWN` section with numbered [1] [2] rows */
  breakdown?: AuraMessageBreakdownRow[];
  /** Optional custom interactive content inside Breakdown (e.g. Save-Files checkboxes, Option A/B/C buttons) */
  customBreakdownNode?: React.ReactNode;
  /** Optional preserved fenced code blocks or Markdown tables */
  extraMarkdown?: string;
  /** 8. Footer Instruction: muted guidance text below divider — replaced when `actionTaken` is set */
  footerInstruction?: string;
  /** 9. Action Taken: replaces `footerInstruction` once decided */
  actionTaken?: AuraMessageActionTaken;
}

export interface AuraMessageCardProps {
  model: AuraMessageCardModel;
  /** If true, renders outer bubble card chrome (`rounded-2xl rounded-tl-md bg-white/[0.06] px-3.5 py-3`) */
  withChrome?: boolean;
  className?: string;
  rootDataAttrs?: Record<string, string | boolean | undefined>;
  pillDataAttr?: string;
  titleDataAttr?: string;
  subtitleDataAttr?: string;
  introDataAttr?: string;
  introPointsDataAttr?: string;
  statsDataAttr?: string;
}

function renderPrefixedRowLabel(label: string, emphasizeTitle = true): React.ReactNode {
  const match = label.match(
    /^((?:Examinable Domain|Domain|Subdomain|Unit|Chapter|Section|Topic|Segment|Slide|Step)\s+\d+(?:\.\d+)*\s*:)\s*(.+)$/i,
  );
  if (!match) {
    return (
      <span className={emphasizeTitle ? 'font-semibold text-slate-100' : 'text-slate-200'}>
        {renderChatInline(label)}
      </span>
    );
  }
  return (
    <>
      <span className="font-medium text-slate-400">{match[1]}</span>{' '}
      <span className={emphasizeTitle ? 'font-semibold text-slate-100' : 'text-slate-200'}>
        {renderChatInline(match[2])}
      </span>
    </>
  );
}

/**
 * Converts shorthand count strings (e.g. `"2 Domains, 12 Total Qs (Same as Content)"`,
 * `"1 Unit, 2 Chapters"`, `"8 Questions (French)"`, `"2 Slides, 3 Checkpoints"`) into
 * structured `{ label, value }` cells for the 2-column border-only `Stats` grid.
 */
export function parseStatsFromCountLabel(rawCountLabel?: string | null): AuraMessageStatCell[] {
  const raw = sanitizeBubbleTextNoEmDash(String(rawCountLabel ?? '')).trim();
  if (!raw) return [];

  let working = raw;
  const trailingParenMatch = working.match(/\(([^()]+)\)\s*$/);
  let trailingLangOrTag = '';
  if (trailingParenMatch) {
    trailingLangOrTag = trailingParenMatch[1].trim();
    working = working.slice(0, trailingParenMatch.index).trim();
  }

  const parts = working
    .split(/\s*(?:,|·|•|;)\s*/)
    .map(p => p.trim())
    .filter(Boolean);

  const cells: AuraMessageStatCell[] = [];
  for (const part of parts) {
    const colonPair = part.match(/^([^:]{2,32}):\s*(.+)$/);
    if (colonPair) {
      cells.push({ label: colonPair[1].trim(), value: colonPair[2].trim() });
      continue;
    }
    const numNoun = part.match(/^(\d+(?:\s*(?:\/|of)\s*\d+)?)\s+(.+)$/i);
    if (numNoun) {
      const numVal = numNoun[1].trim();
      const nounRaw = numNoun[2]
        .trim()
        .replace(/\bQs\b/i, 'Questions')
        .replace(/^Total\s+/i, 'Total ');
      const pluralizedLabel =
        /^(?:total\s+)/i.test(nounRaw) || /s$/i.test(nounRaw) || /media/i.test(nounRaw)
          ? nounRaw
          : `${nounRaw}s`;
      cells.push({ label: pluralizedLabel, value: numVal });
      continue;
    }
    if (part) {
      cells.push({ label: 'Scope', value: part });
    }
  }

  if (trailingLangOrTag) {
    cells.push({
      label: 'Language',
      value: trailingLangOrTag,
    });
  }

  return cells;
}

function ensureShortSentencePeriod(line: string): string {
  const cleaned = sanitizeBubbleTextNoEmDash(
    line.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim(),
  ).replace(/\s*·\s*/g, ', ');
  if (!cleaned) return '';
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

function splitProseIntoSummaryBullets(rawText: string): string[] {
  const normalized = String(rawText ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const lines = normalized
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const line of lines) {
    const cleanedLine = line.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim();
    if (!cleanedLine) continue;
    const clauses = cleanedLine
      .split(/(?:(?<=[.!?])\s+(?=[A-Z0-9"“'*`])|\s*;\s+)/)
      .map(c => ensureShortSentencePeriod(c))
      .filter(Boolean);
    out.push(...clauses);
  }
  return out;
}

/**
 * Normalizes any `summary` input (array of short bullet strings, option block, or legacy prose)
 * plus any promoted introduction points into clean, non-duplicative bullet sentences.
 */
export function normalizeSummaryBulletsForCard(
  summary: AuraMessageCardModel['summary'],
  promotedIntroPoints: ReadonlyArray<string>,
  introLead: string,
): string[] {
  const candidates: string[] = [];

  if (Array.isArray(summary)) {
    for (const item of summary) {
      candidates.push(...splitProseIntoSummaryBullets(item));
    }
  } else if (typeof summary === 'string') {
    candidates.push(...splitProseIntoSummaryBullets(summary));
  } else if (summary && typeof summary === 'object') {
    const optPrefix = summary.badge || (summary.keycap ? `Option ${summary.keycap}` : '');
    if (optPrefix && summary.title) {
      candidates.push(ensureShortSentencePeriod(`Selected ${optPrefix}: ${summary.title}`));
    } else if (summary.title) {
      candidates.push(ensureShortSentencePeriod(summary.title));
    }
    if (summary.text) {
      candidates.push(...splitProseIntoSummaryBullets(summary.text));
    }
  }

  for (const pt of promotedIntroPoints) {
    candidates.push(...splitProseIntoSummaryBullets(pt));
  }

  const leadLower = introLead.trim().toLowerCase().replace(/[.!?]+$/, '');
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const rawC of candidates) {
    const c = ensureShortSentencePeriod(rawC);
    if (!c) continue;
    const key = c.toLowerCase().replace(/[.!?]+$/, '');
    if (!key || key === leadLower || seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  return deduped;
}

function resolvePillToneClasses(
  tone: AuraMessagePillTone | undefined,
  label: string,
  accent: AuraMessageAccent,
): string {
  const effectiveTone: AuraMessagePillTone =
    tone ??
    (/confirm delete|cancelled|declined/i.test(label)
      ? 'red'
      : /error|paused/i.test(label)
        ? 'amber'
        : /^you\s*·|^selected action$/i.test(label)
          ? 'slate'
          : 'cyan');
  switch (effectiveTone) {
    case 'red':
      return 'border-red-400/40 text-red-300';
    case 'amber':
      return 'border-amber-400/40 text-amber-300';
    case 'slate':
      return 'border-white/20 text-slate-300';
    default:
      return ACCENT_CLASSES[accent].pill;
  }
}

export const AuraMessageCard: React.FC<AuraMessageCardProps> = ({
  model,
  withChrome = false,
  className = '',
  rootDataAttrs,
  pillDataAttr,
  titleDataAttr = 'data-engine-bubble-title',
  subtitleDataAttr = 'data-engine-bubble-subtitle',
  introDataAttr,
  introPointsDataAttr,
  statsDataAttr,
}) => {
  const accent = useContext(AuraMessageAccentContext);
  const accentClasses = ACCENT_CLASSES[accent];
  const inferredStage =
    model.stageHint || model.pill?.label?.split(/\s*·\s*/)[0]?.trim() || undefined;
  const splitHdr = splitScopeHeader(model.title, model.subtitle, inferredStage);
  const cleanTitle =
    stripCountsFromBubbleHeading(splitHdr.title, inferredStage) ||
    sanitizeBubbleTextNoEmDash(model.title) ||
    'Aura Response';
  const cleanSubtitle = extractStrictSingleSubtitle(splitHdr.subtitle, cleanTitle);

  // Enforce 1-paragraph Introduction with ZERO bullets: extract any embedded `- ` lines out of lead
  const { introLead, promotedIntroPoints } = (() => {
    const rawLead = String(model.introduction?.lead ?? '').replace(/\r\n/g, '\n').trim();
    const lines = rawLead
      ? rawLead
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean)
      : [];
    const proseParts: string[] = [];
    const extraPts: string[] = [];
    for (const l of lines) {
      if (/^(?:[-*•]|\d+[.)])\s+/.test(l)) {
        extraPts.push(l.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim());
      } else if (extraPts.length === 0) {
        proseParts.push(l);
      } else {
        extraPts.push(l);
      }
    }
    for (const p of model.introduction?.points ?? []) {
      if (p?.trim()) extraPts.push(p.trim());
    }
    return {
      introLead: sanitizeBubbleTextNoEmDash(proseParts.join(' ')),
      promotedIntroPoints: extraPts,
    };
  })();

  const summaryBullets = normalizeSummaryBulletsForCard(
    model.summary,
    promotedIntroPoints,
    introLead,
  );
  const optionKeycap =
    model.summary && typeof model.summary === 'object' && !Array.isArray(model.summary)
      ? model.summary.keycap
      : undefined;

  const cleanStats = (model.stats ?? []).filter(
    s => Boolean(s?.label?.trim()) && Boolean(s?.value?.trim()),
  );
  const cleanBreakdown = model.breakdown ?? [];
  const hasBreakdown = cleanBreakdown.length > 0 || Boolean(model.customBreakdownNode);
  const cleanFooterInstruction =
    !model.actionTaken && model.footerInstruction
      ? sanitizeBubbleTextNoEmDash(model.footerInstruction)
      : '';

  const extraAttrs: Record<string, string> = {};
  if (rootDataAttrs) {
    for (const [k, v] of Object.entries(rootDataAttrs)) {
      if (v === undefined || v === false) continue;
      extraAttrs[k] = v === true ? 'true' : String(v);
    }
  }

  const pillAttrs = pillDataAttr ? { [pillDataAttr]: 'true' } : {};
  const titleAttrs = titleDataAttr ? { [titleDataAttr]: 'true' } : {};
  const subtitleAttrs = subtitleDataAttr ? { [subtitleDataAttr]: 'true' } : {};
  const introAttrs = introDataAttr ? { [introDataAttr]: 'true' } : {};
  const introPtsAttrs = introPointsDataAttr ? { [introPointsDataAttr]: 'true' } : {};
  const statsAttrs = statsDataAttr ? { [statsDataAttr]: 'true' } : {};

  const chromeClasses = withChrome
    ? 'block max-w-full rounded-2xl rounded-tl-md bg-white/[0.06] px-3.5 py-3 text-sm leading-relaxed text-slate-200'
    : 'w-full text-left';

  return (
    <div
      data-engine-aura-message-card="true"
      {...extraAttrs}
      className={`${chromeClasses}${className ? ` ${className}` : ''}`}
    >
      {/* 1. PILL */}
      {model.pill?.label && (
        <div className="mb-2.5">
          <span
            data-engine-card-pill="true"
            {...pillAttrs}
            className={`inline-flex items-center rounded-md border bg-transparent px-2 py-0.5 text-[10.5px] font-semibold tracking-wide ${resolvePillToneClasses(
              model.pill.tone,
              model.pill.label,
              accent,
            )}`}
          >
            {model.pill.label}
          </span>
        </div>
      )}

      {/* 2. TITLE */}
      <p
        {...titleAttrs}
        className="text-sm font-semibold leading-snug text-white"
      >
        {renderChatInline(cleanTitle)}
      </p>

      {/* 3. SUBTITLE */}
      {cleanSubtitle && (
        <p
          {...subtitleAttrs}
          className={`mt-0.5 text-xs font-medium leading-snug ${accentClasses.subtitle}`}
        >
          {renderChatInline(cleanSubtitle)}
        </p>
      )}

      {/* 4. INTRODUCTION (Strictly One Clean Paragraph, Zero Bullets) */}
      {introLead && (
        <div
          data-engine-card-introduction="true"
          {...introAttrs}
          className="mt-1.5 text-[13px] leading-relaxed text-slate-300"
        >
          {introLead.startsWith('This proposal') ? (
            <p className="text-slate-200">
              <span className={`font-medium ${accentClasses.proposalLead}`}>This proposal</span>
              {renderChatInline(introLead.slice('This proposal'.length))}
            </p>
          ) : (
            <p>{renderChatInline(introLead)}</p>
          )}
        </div>
      )}

      {/* 5. SUMMARY (Strictly Bulleted: 2+ Short Scannable Sentences) */}
      {summaryBullets.length >= 2 && (
        <div data-engine-card-summary="true" className="mt-2.5 border-t border-white/[0.07] pt-2.5">
          <div className="mb-1.5 flex items-center gap-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Summary
            </p>
            {optionKeycap && (
              <span
                className={`grid h-4 min-w-[16px] shrink-0 place-items-center rounded border ${accentClasses.keycapBorder} bg-transparent px-1 text-[9.5px] font-bold ${accentClasses.keycapText}`}
              >
                {optionKeycap}
              </span>
            )}
          </div>
          <ul
            data-engine-card-summary-bullets="true"
            {...introPtsAttrs}
            className="space-y-1 pl-1"
          >
            {summaryBullets.map((bullet, bIdx) => (
              <li
                key={`${bIdx}-${bullet}`}
                className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300"
              >
                <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${accentClasses.bullet}`} />
                <span className="min-w-0 flex-1">{renderChatInline(bullet)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6. STATS (Compact 2-Column Border-Only Grid) */}
      {cleanStats.length > 0 && (
        <div
          data-engine-card-stats="true"
          {...statsAttrs}
          className="mt-2.5 border-t border-white/[0.07] pt-2.5"
        >
          <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Stats
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {cleanStats.map((stat, sIdx) => (
              <div
                key={`${sIdx}-${stat.label}`}
                data-engine-card-stat-cell="true"
                className="rounded-lg border border-white/[0.08] bg-transparent px-2.5 py-1.5"
              >
                <p className="truncate text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {sanitizeBubbleTextNoEmDash(stat.label)}
                </p>
                <p className={`mt-0.5 truncate text-xs font-semibold tabular-nums ${accentClasses.statValue}`}>
                  {sanitizeBubbleTextNoEmDash(stat.value)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. BREAKDOWN */}
      {hasBreakdown && (
        <div data-engine-card-breakdown="true" className="mt-2.5 border-t border-white/[0.07] pt-2.5">
          <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Breakdown
          </p>
          {cleanBreakdown.length > 0 && (
            <div className="space-y-2.5">
              {cleanBreakdown.map((item, idx) => {
                const cleanLbl = sanitizeBubbleTextNoEmDash(item.label);
                const cleanSub = item.sublabel
                  ? sanitizeBubbleTextNoEmDash(item.sublabel).replace(/\s*·\s*/g, ', ')
                  : '';
                const rawBullets = (item.bullets ?? [])
                  .map(b => sanitizeBubbleTextNoEmDash(b))
                  .filter(Boolean);
                const singleDetail = item.detail
                  ? sanitizeBubbleTextNoEmDash(item.detail)
                  : rawBullets.length === 1
                    ? rawBullets[0]
                    : '';
                const multiBullets =
                  !item.detail && rawBullets.length === 1
                    ? []
                    : rawBullets.length >= 2
                      ? rawBullets
                      : [];

                return (
                  <div key={`${idx}-${cleanLbl}`}>
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded border ${accentClasses.rowNumberBorder} bg-transparent px-1 text-[10.5px] font-bold tabular-nums ${accentClasses.rowNumberText}`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-snug text-slate-100">
                          {renderPrefixedRowLabel(cleanLbl, true)}
                        </p>
                        {cleanSub && (
                          <p className={`mt-0.5 text-[11.5px] font-medium leading-snug ${accentClasses.sublabel}`}>
                            {renderChatInline(cleanSub)}
                          </p>
                        )}
                        {singleDetail && (
                          <p className="mt-1 text-[12.5px] leading-relaxed text-slate-300">
                            {renderPrefixedRowLabel(singleDetail, false)}
                          </p>
                        )}
                      </div>
                    </div>
                    {multiBullets.length >= 2 && (
                      <ul className="mt-1.5 space-y-1 pl-6">
                        {multiBullets.map((bullet, bIdx) => (
                          <li
                            key={`${bIdx}-${bullet}`}
                            className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300"
                          >
                            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${accentClasses.bullet}`} />
                            <span className="min-w-0 flex-1">
                              {renderPrefixedRowLabel(bullet, false)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {model.customBreakdownNode}
        </div>
      )}

      {/* Preserved Markdown Tables or Fenced Code Blocks */}
      {model.extraMarkdown && (
        <div className="mt-2.5 border-t border-white/[0.07] pt-2.5">
          <ChatText text={model.extraMarkdown} />
        </div>
      )}

      {/* 8 & 9. MUTUALLY EXCLUSIVE FOOTER: `Action Taken` REPLACES `Footer Instruction` */}
      {model.actionTaken ? (
        <div
          data-engine-card-action-taken={model.actionTaken.status}
          className="mt-2.5 space-y-1 border-t border-white/[0.07] pt-2"
        >
          {model.actionTaken.status === 'approved' ? (
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-400">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/80 bg-transparent">
                <Check size={10} strokeWidth={2.75} />
              </span>
              <span>{sanitizeBubbleTextNoEmDash(model.actionTaken.label)}</span>
            </div>
          ) : model.actionTaken.status === 'superseded' ? (
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-amber-300/90">
              <RotateCw size={12} className="w-4 shrink-0" />
              <span>{sanitizeBubbleTextNoEmDash(model.actionTaken.label)}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-400">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-white/25 bg-transparent">
                <X size={10} strokeWidth={2.5} />
              </span>
              <span>{sanitizeBubbleTextNoEmDash(model.actionTaken.label)}</span>
            </div>
          )}
          {model.actionTaken.nextStep && (
            <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${accentClasses.nextStep}`}>
              <span
                data-engine-card-next-step-icon="true"
                className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${accentClasses.nextStepRing} bg-transparent`}
              >
                <ArrowRight size={10} strokeWidth={2.75} />
              </span>
              <span>{sanitizeBubbleTextNoEmDash(model.actionTaken.nextStep)}</span>
            </div>
          )}
        </div>
      ) : cleanFooterInstruction ? (
        <div
          data-engine-card-footer-instruction="true"
          className="mt-2.5 border-t border-white/[0.07] pt-2"
        >
          <p className="text-[11.5px] leading-relaxed text-slate-400">
            {renderChatInline(cleanFooterInstruction)}
          </p>
        </div>
      ) : null}
    </div>
  );
};
