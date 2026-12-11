import ISO6391Module from 'iso-639-1';

const ISO6391: typeof ISO6391Module = (ISO6391Module as any).default ?? ISO6391Module;

export const SAME_AS_CONTENT_LANGUAGE = 'Same as Content' as const;

export interface QuestionLanguageOption {
  code: string;
  name: string;
  nativeName?: string;
  pinned?: boolean;
}

export interface EngineAssessmentQuestionSample {
  name: string;
  excerpt: string;
}

const PINNED_ISO_CODES = ['en', 'fr', 'es', 'ar', 'de', 'pt', 'zh', 'it', 'sw', 'ha', 'yo', 'ak', 'ee'] as const;

/**
 * Resolves the active webapp UI language name using `<html lang="...">` via `iso-639-1`
 * when present on the document, defaulting to `"English"`.
 */
export function resolveWebappLanguage(explicitLocale?: string | null): string {
  const rawLocale =
    explicitLocale?.trim() ||
    (typeof document !== 'undefined' ? document.documentElement?.lang?.trim() : '') ||
    'en';
  const baseCode = rawLocale.split(/[-_]/)[0].toLowerCase();
  return ISO6391.getName(baseCode) || 'English';
}

/**
 * Universal guardrail ensuring EVERY chat message bubble (`<aura_message_bubble>`, conversational
 * prose, `proposal.*` fields, and Phase report analytical descriptions) is strictly written in the
 * webapp's UI language — even when the curriculum textbook or selected question language is French,
 * Spanish, Arabic, etc.
 */
export function buildWebappBubbleLanguageMandate(explicitLocale?: string | null): string {
  const webappLanguage = resolveWebappLanguage(explicitLocale);
  return `STRICT WEBAPP MESSAGE BUBBLE LANGUAGE MANDATE (\`${webappLanguage}\`): Write ALL chat message bubbles (\`<aura_message_bubble>\` \`heading\`, \`subtitle\`, \`overview\`, \`highlights\`, \`domainsTree\`, \`unitsTree\`, \`chaptersTree\`, \`compilationHighlights\`, \`surgicalHighlights\`, and \`nextActionPrompt\`), ALL conversational replies, ALL \`proposal\` fields (\`title\`, \`subtitle\`, \`summary\`, \`objective\`, \`breakdown\`, \`approach\`), and ALL analytical report prose (\`description\`, \`whatIsAssessed\`, \`understandingProbed\`, \`summary\`, \`warnings\`) **strictly in ${webappLanguage}** (the webapp’s interface language), splitting scope headers into \`heading\` + \`subtitle\` with ZERO em-dashes (\`—\`) and ZERO cramped inline \`·\`/\`→\` chains. NEVER switch message bubbles into a foreign textbook or question language (quote foreign-language chapter/topic titles or vocabulary inline where needed while keeping every bubble sentence in ${webappLanguage}).`;
}

function buildQuestionLanguageOptions(): QuestionLanguageOption[] {
  const pinnedSet = new Set<string>(PINNED_ISO_CODES);
  const pinnedOptions: QuestionLanguageOption[] = [
    {
      code: 'same_as_content',
      name: SAME_AS_CONTENT_LANGUAGE,
      nativeName: 'Matches chapter content language',
      pinned: true,
    },
    ...PINNED_ISO_CODES.flatMap(code => {
      const name = ISO6391.getName(code);
      if (!name) return [];
      const nativeName = ISO6391.getNativeName(code);
      return [
        {
          code,
          name,
          ...(nativeName && nativeName !== name ? { nativeName } : {}),
          pinned: true,
        },
      ];
    }),
  ];

  const otherOptions: QuestionLanguageOption[] = ISO6391.getAllCodes()
    .filter(code => !pinnedSet.has(code))
    .map(code => {
      const name = ISO6391.getName(code);
      const nativeName = ISO6391.getNativeName(code);
      return {
        code,
        name,
        ...(nativeName && nativeName !== name ? { nativeName } : {}),
      };
    })
    .filter(opt => Boolean(opt.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...pinnedOptions, ...otherOptions];
}

export const QUESTION_LANGUAGE_OPTIONS: ReadonlyArray<QuestionLanguageOption> =
  buildQuestionLanguageOptions();

const LANGUAGE_BY_LOWER_NAME = new Map<string, string>(
  QUESTION_LANGUAGE_OPTIONS.flatMap(opt => [
    [opt.name.toLowerCase(), opt.name],
    [opt.code.toLowerCase(), opt.name],
    ...(opt.nativeName ? [[opt.nativeName.toLowerCase(), opt.name] as [string, string]] : []),
  ]),
);

export function normalizeQuestionLanguage(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return SAME_AS_CONTENT_LANGUAGE;
  if (/^same(?:\s+as(?:\s+content)?)?$|^same_as_content$|^content(?:\s+language)?$/i.test(trimmed)) {
    return SAME_AS_CONTENT_LANGUAGE;
  }
  const matched = LANGUAGE_BY_LOWER_NAME.get(trimmed.toLowerCase());
  return matched || trimmed;
}

/**
 * Extracts an explicit question-language directive from a user message when present
 * (e.g., "(Question language: French)", "set 15 questions in English", "set 10 Spanish quiz questions").
 */
export function extractQuestionLanguageFromText(rawText: string): string | null {
  const text = String(rawText ?? '').trim();
  if (!text) return null;

  const explicitTag = text.match(/(?:Question\s+|Slide\s*(?:&|and)\s*Question\s+)?language\s*:\s*([^)\n.,·;|]+)/i);
  if (explicitTag?.[1]) {
    return normalizeQuestionLanguage(explicitTag[1]);
  }
  if (/\bsame\s+as\s+(?:the\s+)?content\b/i.test(text)) {
    return SAME_AS_CONTENT_LANGUAGE;
  }

  // Match "in <Language>" (e.g. "set 15 questions in French", "generate quiz in Spanish")
  const inLangMatch = text.match(
    /\b(?:questions?|items?|quiz|practice|set\s+\d+|generate\s+\d+)[^.\n]{0,40}?\bin\s+([A-Za-zÀ-ÿ]{3,24})\b/i,
  );
  if (inLangMatch?.[1]) {
    const candidate = inLangMatch[1].trim().toLowerCase();
    if (candidate !== 'total' && candidate !== 'chapter' && candidate !== 'domain') {
      const found = LANGUAGE_BY_LOWER_NAME.get(candidate);
      if (found && candidate.length >= 3 && ISO6391.getCode(found)) {
        return found;
      }
    }
  }

  // Match "<Language> questions / quiz" (e.g., "set 12 French questions")
  const adjMatch = text.match(
    /\b([A-Za-zÀ-ÿ]{4,24})\s+(?:practice\s+|quiz\s+|assessment\s+)?(?:questions?|items?|mcqs?)\b/i,
  );
  if (adjMatch?.[1]) {
    const candidate = adjMatch[1].trim().toLowerCase();
    const found = LANGUAGE_BY_LOWER_NAME.get(candidate);
    if (found && ISO6391.getCode(found)) {
      return found;
    }
  }

  return null;
}

export function resolveRequestedQuestionLanguage(
  currentUserPrompt: string,
  priorPendingUserTexts?: ReadonlyArray<string>,
  fallback?: string | null,
): string {
  const direct = extractQuestionLanguageFromText(currentUserPrompt);
  if (direct) return direct;
  if (Array.isArray(priorPendingUserTexts)) {
    for (let i = priorPendingUserTexts.length - 1; i >= 0; i--) {
      const found = extractQuestionLanguageFromText(priorPendingUserTexts[i]);
      if (found) return found;
    }
  }
  return normalizeQuestionLanguage(fallback);
}

export function formatQuestionLanguageDirective(language?: string | null): string {
  const normalized = normalizeQuestionLanguage(language);
  const webappLanguage = resolveWebappLanguage();
  if (normalized === SAME_AS_CONTENT_LANGUAGE) {
    return [
      `STRICT SURGICAL QUESTION LANGUAGE RULE (\`Same as Content\` — STEMS & OPTIONS/DISTRACTORS ONLY):`,
      `  • **Question Stems & Options/Distractors ONLY**: Write ONLY \`sampleQuestions\` (in Phase 1) and \`"question"\` + \`"options"\` (the question sentence, correct option, and distractors in Phase 2) in the instructional language of the Chapter’s Topic \`content\`.`,
      `  • **STRICT ${webappLanguage.toUpperCase()} LOCK ON EXPLANATIONS, DOMAIN TITLES & REPORTS**: Write EVERY item’s \`"explanation"\` field, EVERY Examinable Domain \`title\`, EVERY Section \`title\` & \`items\`, EVERY report field (\`description\`, \`summary\`, \`formats\`, \`whatIsAssessed\`, \`understandingProbed\`, \`warnings\`), EVERY \`proposal\` field, and EVERY \`<aura_message_bubble>\` **strictly in ${webappLanguage}** — NEVER let the content language affect Domain titles, Report titles, reports, or \`"explanation"\`!`,
    ].join('\n');
  }
  return [
    `STRICT SURGICAL QUESTION LANGUAGE MANDATE (\`${normalized}\` — STEMS & OPTIONS/DISTRACTORS ONLY):`,
    `  • **Question Stems & Options/Distractors ONLY**: Write ONLY \`sampleQuestions\` (in Phase 1) and \`"question"\` + \`"options"\` (the question sentence, correct option, and distractors in Phase 2) strictly in **${normalized}** (preserving only explicit target-language quoted words/stimuli being tested when assessing a language-learning topic).`,
    `  • **STRICT ${webappLanguage.toUpperCase()} LOCK ON EXPLANATIONS, DOMAIN TITLES & REPORTS**: Write EVERY item’s \`"explanation"\` field, EVERY Examinable Domain \`title\`, EVERY Section \`title\` & \`items\`, EVERY report field (\`description\`, \`summary\`, \`formats\`, \`whatIsAssessed\`, \`understandingProbed\`, \`warnings\`), EVERY \`proposal\` field, and EVERY \`<aura_message_bubble>\` **strictly in ${webappLanguage}** — the selected Question Language (\`${normalized}\`) MUST NEVER affect Domain titles, Report titles, reports, or \`"explanation"\`!`,
  ].join('\n');
}

export function formatQuestionSamplesDirective(
  samples?: ReadonlyArray<EngineAssessmentQuestionSample> | null,
): string {
  const valid = (samples ?? []).filter(s => s && String(s.excerpt ?? '').trim().length > 0);
  if (valid.length === 0) return '';
  const blocks = valid.map((s, idx) => {
    const cleanName = String(s.name || `Sample ${idx + 1}`).trim();
    const cleanExcerpt = String(s.excerpt ?? '').trim().slice(0, 6000);
    return `  [Teacher Question Sample ${idx + 1}: "${cleanName}"]\n${cleanExcerpt}`;
  });
  return [
    'STRICT TEACHER QUESTION SAMPLE MANDATE (HIGHEST STYLE, FORMAT & FRAMING PRIORITY):',
    '- The teacher uploaded the following Question Sample(s) as the authoritative reference for how their questions MUST be set.',
    '- You MUST strictly mirror the sample questions’ stem phrasing style, sentence framing, cognitive demand, blank/dialogue/scenario conventions, option length/parallelism, and distractor construction style across all Phase 1 `sampleQuestions` / `formats` and all Phase 2 generated questions — while assessing the active Chapter/Domain concepts (never copy unrelated off-topic facts verbatim) and conforming to the required JSON schema (`id`, `index_id`, `type`, `question`, `options`, `correctAnswer`, `explanation` in English):',
    ...blocks,
  ].join('\n');
}
