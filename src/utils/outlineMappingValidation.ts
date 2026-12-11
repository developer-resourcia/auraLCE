import type { EngineOutlinePhase4Topic } from './engineRequestHandler';

export const META_SUMMARY_COLLAPSE_RE =
  /^(?:this\s+(?:section|topic|header|passage|chapter|excerpt|unit|lesson)\s+(?:covers|introduces|explains|discusses|teaches|describes|focuses\s+on|presents|outlines)|in\s+this\s+(?:section|topic|lesson|chapter|passage)\s*,?\s*(?:students|learners|pupils)\s+(?:will\s+)?(?:learn|study|explore|practice|discover)|(?:students|learners|pupils)\s+(?:learn|are\s+introduced\s+to)\s+how\s+to\b|the\s+(?:passage|text|excerpt|section)\s+(?:explains|describes|introduces|covers)\b|(?:covers|introduces|explains|discusses|teaches|describes|focuses\s+on|outlines|presents|examines|explores)\s+(?:how\s+to|the\s+|basic\s+|formal\s+|informal\s+|various\s+|key\s+|core\s+|french\s+)|(?:ce\s+(?:chapitre|texte|passage|cours|sujet|thème)|cette\s+(?:section|leçon|partie|unité))\s+(?:présente|couvre|explique|introduit|aborde|porte\s+sur|traite\s+de)|dans\s+ce(?:tte)?\s+(?:chapitre|section|leçon|partie)\s*,\s*(?:les\s+(?:élèves|apprenants)\s+apprennent|on\s+(?:résume|aborde|étudie))|(?:présentation|étude|résumé|aperçu|introduction)\s+(?:des|de\s+la|du|de\s+l['’])\s+|résumé\s+générique)/i;

export function hasIncompletePhase4TrailingSentence(content: string): boolean {
  const cleaned = String(content ?? '').trim();
  if (!cleaned) return false;
  const finalBlock = cleaned.split(/\n{2,}/).at(-1)?.trim() ?? '';
  const finalLine = finalBlock.split('\n').at(-1)?.trim() ?? '';
  if (!finalLine) return false;
  // Strip trailing closing quotes/brackets so sentences ending with `."` or `.)` are recognized cleanly.
  const unwrappedEnd = finalLine.replace(/['"”’»)\]}]+\s*$/u, '').trim();
  if (!unwrappedEnd) return false;
  // Catch explicit cut-offs ending in a comma or hyphen/dash.
  if (/[,–—-]$/.test(unwrappedEnd)) return true;
  // Complete terminal punctuation (`.`, `!`, `?`, `…`, `:`, `;`) or symbolic/numeric formula endings (`= 2.0 m/s`, `%`).
  if (/[.!?…:;]$/.test(unwrappedEnd)) return false;
  if (/[=+\-*/^→]|(?:\d\s*(?:%|°|[a-zA-Z]{1,4}(?:\/[a-zA-Z0-9^]+)?))$/.test(unwrappedEnd)) {
    return false;
  }
  if (/^[A-ZÀ-ÖØ-Þ][\p{L}\p{N}'’ -]{1,28}$/u.test(finalLine)) return false;
  if (
    /\b(?:and|or|but|because|which|that|for|with|from|into|to|of|in|on|at|by|as|the|a|an|is|are|was|were|et|ou|mais|dans|pour|avec|sur|de|du|des|la|le|les)\s*$/iu.test(
      unwrappedEnd,
    )
  ) {
    return true;
  }
  const words = unwrappedEnd.match(/\p{L}+/gu) ?? [];
  const distinctWords = new Set(words.map(w => w.toLowerCase())).size;
  if (words.length < 4 || distinctWords < 3) return false;
  // If earlier prose already used sentence punctuation, a multi-word trailing clause without terminal punctuation is cut off.
  const hasPriorPunctuatedSentence = /[.!?]\s+\S/u.test(cleaned);
  if (hasPriorPunctuatedSentence && !/\s—\s/.test(finalLine)) {
    return true;
  }
  return false;
}

/**
 * Structural/content readiness, not a semantic fact checker. Actual textbook passage,
 * topic, and refinement matching is required separately by the live mapping merge.
 */
export function getOutlinePhase4TopicIncompleteReason(
  topic: EngineOutlinePhase4Topic | null | undefined,
): string | null {
  if (!topic || !Array.isArray(topic.headers) || !topic.headers.length) {
    return 'No source content was mapped. Retry this topic with its source passage.';
  }
  for (const header of topic.headers) {
    if (!header) return 'An invalid source header was returned. Retry this topic.';
    const content = String(header.content ?? '').trim();
    if (!content) return `Header "${header.title}" is missing instructional content. Retry this topic.`;
    if (META_SUMMARY_COLLAPSE_RE.test(content) || /^covers\b/i.test(content)) {
      return `Header "${header.title}" contains a scope summary instead of instructional content. Retry this topic with its source passage.`;
    }
    if (hasIncompletePhase4TrailingSentence(content)) {
      return `Header "${header.title}" ends with an incomplete or truncated sentence. Retry this topic and return polished, grammatically complete instructional prose.`;
    }
    const directives = [header.comment, ...Object.values(header.commentParts ?? {})];
    if (!directives.some(value => String(value ?? '').replace(/[*#`\s]/g, '').length > 0)) {
      return `Header "${header.title}" is missing a downstream-AI generation directive. Retry this topic.`;
    }
  }
  return null;
}

export function isOutlinePhase4TopicComplete(
  topic: EngineOutlinePhase4Topic | null | undefined,
): boolean {
  return getOutlinePhase4TopicIncompleteReason(topic) === null;
}
