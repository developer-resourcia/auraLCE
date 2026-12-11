import { sanitizeLlmJsonString, type GeneratableEngineStage, isGeneratableStage } from './engineRequestHandler';
import { normalizeQuestionBloomType } from './questionSchema';

export interface StageContextLookupQuery {
  stage: GeneratableEngineStage;
  chapterId?: string | null;
  chapterTitle?: string | null;
  reason?: string;
}

export interface ResolvedCrossStageDigest {
  stage: GeneratableEngineStage;
  chapterTitle: string;
  summary: string;
}

const MAX_ACTIVE_DIGEST_CHARS = 2400;
const MAX_CROSS_STAGE_DIGEST_CHARS = 2800;

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function truncateText(text: unknown, maxLen = 110): string {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function extractTextArrayPreview(val: unknown, maxItems = 3, maxItemChars = 90): string[] {
  if (typeof val === 'string') {
    const t = truncateText(val, maxItemChars);
    return t ? [t] : [];
  }
  if (Array.isArray(val)) {
    return val
      .map((entry) => {
        if (typeof entry === 'string') return truncateText(entry, maxItemChars);
        if (isPlainObject(entry)) {
          return truncateText(entry.text || entry.title || entry.sentence || '', maxItemChars);
        }
        return '';
      })
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (isPlainObject(val) && Array.isArray(val.text)) {
    return extractTextArrayPreview(val.text, maxItems, maxItemChars);
  }
  return [];
}

/**
 * Produces a compact, deterministic structural digest of a stage document so Step 1
 * (and Step 2 when referencing another stage) knows the exact existing items, headings,
 * key words, worked examples, and question stems.
 */
export function summarizeStageDocument(
  stage: GeneratableEngineStage,
  doc: unknown,
  maxChars = MAX_ACTIVE_DIGEST_CHARS,
): string {
  if (doc == null) return `No ${stage} content populated yet.`;

  let parsed: any = doc;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      const preview = truncateText(parsed, 240);
      return preview ? `${stage} text: ${preview}` : `No ${stage} content populated yet.`;
    }
  }

  const lines: string[] = [];

  if (stage === 'Practice' || stage === 'Quiz') {
    const questions = Array.isArray(parsed)
      ? parsed
      : isPlainObject(parsed) && Array.isArray(parsed.questions)
        ? parsed.questions
        : [];
    if (questions.length === 0) {
      return `0 ${stage} questions currently stored.`;
    }
    lines.push(`${questions.length} existing ${stage} question(s):`);
    questions.slice(0, 30).forEach((q: any, idx: number) => {
      const stem = truncateText(q?.question, 85) || 'Untitled question';
      const idTag = typeof q?.id === 'string' && q.id ? ` [${q.id}]` : '';
      const bloomType = normalizeQuestionBloomType(q?.type);
      const typeTag = bloomType ? ` [${bloomType}]` : '';
      const expPreview = truncateText(q?.explanation, 55);
      lines.push(
        `- Q${idx + 1}${idTag}${typeTag}: ${stem}${expPreview ? ` (Exp: ${expPreview})` : ''}`,
      );
    });
    if (questions.length > 30) {
      lines.push(`- …and ${questions.length - 30} more question(s).`);
    }
    return lines.join('\n').slice(0, maxChars);
  }

  if (stage === 'Resource' && isPlainObject(parsed)) {
    for (const sec of ['overview', 'objectives', 'introduction'] as const) {
      const val = parsed[sec];
      const previews = extractTextArrayPreview(val, 3, 95);
      const mcqsCount = isPlainObject(val) && Array.isArray(val.mcqs) ? val.mcqs.length : 0;
      if (previews.length > 0 || mcqsCount > 0) {
        lines.push(
          `${sec} (${previews.length} point(s)${mcqsCount ? `, ${mcqsCount} MCQ(s)` : ''}): ${previews.join(' | ')}`,
        );
      }
    }

    const kwRaw = parsed.key_words;
    const kwTerms = Array.isArray(kwRaw)
      ? kwRaw
      : isPlainObject(kwRaw) && Array.isArray(kwRaw.terms)
        ? kwRaw.terms
        : [];
    const kwMcqs = isPlainObject(kwRaw) && Array.isArray(kwRaw.mcqs) ? kwRaw.mcqs.length : 0;
    if (kwTerms.length > 0 || kwMcqs > 0) {
      const termList = kwTerms
        .slice(0, 10)
        .map((t: any) => {
          const w = truncateText(t?.word, 35);
          const d = truncateText(t?.definition, 65);
          return w && d ? `${w} (${d})` : w;
        })
        .filter(Boolean)
        .join('; ');
      lines.push(
        `key_words (${kwTerms.length} term(s)${kwMcqs ? `, ${kwMcqs} MCQ(s)` : ''}): ${termList}`,
      );
    }

    const steps = Array.isArray(parsed.step_by_step_understanding)
      ? parsed.step_by_step_understanding
      : [];
    if (steps.length > 0) {
      lines.push(`step_by_step_understanding (${steps.length} topic(s)):`);
      steps.slice(0, 8).forEach((s: any, idx: number) => {
        const heading = truncateText(s?.topic_heading, 75) || `Topic ${idx + 1}`;
        const bullets = Array.isArray(s?.bullet_points) ? s.bullet_points.length : 0;
        const mcqs = Array.isArray(s?.mcqs) ? s.mcqs.length : 0;
        const exList = Array.isArray(s?.example)
          ? s.example
          : isPlainObject(s?.example)
            ? [s.example]
            : Array.isArray(s?.examples)
              ? s.examples
              : [];
        const exTitles = exList
          .map((ex: any) => truncateText(ex?.title || ex?.question, 55))
          .filter(Boolean)
          .slice(0, 3);
        const exSummary =
          exTitles.length > 0
            ? `, examples: [${exTitles.join('; ')}]`
            : exList.length > 0
              ? `, ${exList.length} example(s)`
              : '';
        lines.push(`- Topic ${idx + 1}: "${heading}" (${bullets} bullet(s), ${mcqs} MCQ(s)${exSummary})`);
      });
    }

    if (isPlainObject(parsed.exercise)) {
      const ex = parsed.exercise;
      const mcCount = Array.isArray(ex.multiple_choice) ? ex.multiple_choice.length : 0;
      const tfCount = Array.isArray(ex.true_or_false) ? ex.true_or_false.length : 0;
      const fibCount = Array.isArray(ex.fill_in_the_blank?.questions)
        ? ex.fill_in_the_blank.questions.length
        : 0;
      const oeCount = Array.isArray(ex.open_ended) ? ex.open_ended.length : 0;
      const totalEx = mcCount + tfCount + fibCount + oeCount;
      if (totalEx > 0) {
        lines.push(
          `exercise (${totalEx} total: ${mcCount} MCQ, ${tfCount} T/F, ${fibCount} Fill-in, ${oeCount} Open-ended)`,
        );
      }
    }

    if (isPlainObject(parsed.assignment)) {
      const asg = parsed.assignment;
      const count =
        (Array.isArray(asg.multiple_choice) ? asg.multiple_choice.length : 0) +
        (Array.isArray(asg.true_or_false) ? asg.true_or_false.length : 0) +
        (Array.isArray(asg.open_ended) ? asg.open_ended.length : 0);
      if (count > 0) lines.push(`assignment (${count} question(s))`);
    }

    return lines.length > 0
      ? lines.join('\n').slice(0, maxChars)
      : 'Resource exists but all sections are currently empty.';
  }

  if (stage === 'Present' && isPlainObject(parsed)) {
    const notes = Array.isArray(parsed.notes) ? parsed.notes : [];
    const images = Array.isArray(parsed.images) ? parsed.images : [];
    const videos = Array.isArray(parsed.videos) ? parsed.videos : [];
    const embeds = Array.isArray(parsed.embeds) ? parsed.embeds : [];
    const pqs = Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [];

    if (notes.length > 0) {
      const noteSummaries = notes
        .slice(0, 6)
        .map((n: any, i: number) => {
          const title = truncateText(n?.title, 50) || `Note ${i + 1}`;
          const pts = extractTextArrayPreview(n?.points, 2, 60).join('; ');
          return pts ? `"${title}" (${pts})` : `"${title}"`;
        })
        .join(' | ');
      lines.push(`notes (${notes.length}): ${noteSummaries}`);
    }
    if (images.length > 0) {
      lines.push(
        `images (${images.length}): ${images
          .slice(0, 5)
          .map((img: any, i: number) => truncateText(img?.title, 45) || `Image ${i + 1}`)
          .join(', ')}`,
      );
    }
    if (videos.length > 0) lines.push(`videos (${videos.length})`);
    if (embeds.length > 0) lines.push(`embeds (${embeds.length})`);
    if (pqs.length > 0) {
      lines.push(
        `practiceQuestions (${pqs.length}): ${pqs
          .slice(0, 5)
          .map((q: any, i: number) => `Q${i + 1}: ${truncateText(q?.question, 70)}`)
          .join(' | ')}`,
      );
    }
    return lines.length > 0
      ? lines.join('\n').slice(0, maxChars)
      : 'Present segment is currently empty.';
  }

  if (stage === 'Lesson' && isPlainObject(parsed)) {
    const videos = Array.isArray(parsed.videos) ? parsed.videos : [];
    const read = Array.isArray(parsed.read) ? parsed.read : [];
    const embed = Array.isArray(parsed.embed) ? parsed.embed : [];
    const pqs = Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [];

    if (videos.length > 0) {
      const vDesc = videos
        .slice(0, 5)
        .map((v: any, i: number) => {
          const title = truncateText(v?.title, 45) || `Video ${i + 1}`;
          const qCount = Array.isArray(v?.questions) ? v.questions.length : 0;
          const hasTranscript = Boolean(v?.transcript && String(v.transcript).trim());
          return `"${title}" (${qCount} checkpoint(s)${hasTranscript ? ', has transcript' : ''})`;
        })
        .join(' | ');
      lines.push(`videos (${videos.length}): ${vDesc}`);
    }
    if (read.length > 0) {
      const rDesc = read
        .slice(0, 5)
        .map((r: any, i: number) => {
          const title = truncateText(r?.title, 45) || `Read ${i + 1}`;
          const annCount = Array.isArray(r?.annotations) ? r.annotations.length : 0;
          const qCount = Array.isArray(r?.questions) ? r.questions.length : 0;
          return `"${title}" (${annCount} annotation(s), ${qCount} question(s))`;
        })
        .join(' | ');
      lines.push(`read (${read.length}): ${rDesc}`);
    }
    if (embed.length > 0) lines.push(`embed (${embed.length})`);
    if (pqs.length > 0) {
      lines.push(
        `practiceQuestions (${pqs.length}): ${pqs
          .slice(0, 5)
          .map((q: any, i: number) => `Q${i + 1}: ${truncateText(q?.question, 70)}`)
          .join(' | ')}`,
      );
    }
    return lines.length > 0
      ? lines.join('\n').slice(0, maxChars)
      : 'Lesson part is currently empty.';
  }

  if (stage === 'Outline' && Array.isArray(parsed)) {
    const effectiveMax = Math.max(maxChars, 14000);
    let totalChapters = 0;
    let totalTopics = 0;
    let totalHeaders = 0;
    let totalSegments = 0;
    parsed.forEach((u: any) => {
      const chs = Array.isArray(u?.chapters) ? u.chapters : [];
      totalChapters += chs.length;
      chs.forEach((c: any) => {
        const tps = Array.isArray(c?.topics) ? c.topics : [];
        totalTopics += tps.length;
        tps.forEach((t: any) => {
          const hdrs = Array.isArray(t?.data) ? t.data : Array.isArray(t?.headings) ? t.headings : [];
          const segs = Array.isArray(t?.segments) ? t.segments : [];
          totalHeaders += hdrs.length;
          totalSegments += segs.length;
        });
      });
    });
    lines.push(
      `Existing Outline JSON Summary: ${parsed.length} unit(s), ${totalChapters} chapter(s), ${totalTopics} topic(s), ${totalHeaders} header(s), ${totalSegments} segment(s).`,
    );
    parsed.slice(0, 12).forEach((u: any, ui: number) => {
      const uTitle = truncateText(u?.title || u?.unit, 70) || `Unit ${ui + 1}`;
      const uId = typeof u?.id === 'string' && u.id.trim() ? ` [id:${u.id.trim()}]` : '';
      const chList = Array.isArray(u?.chapters) ? u.chapters : [];
      const chNames = chList
        .slice(0, 8)
        .map((c: any) => truncateText(c?.title || c?.chapter, 50))
        .filter(Boolean)
        .join(', ');
      lines.push(`Unit ${ui + 1}${uId} "${uTitle}" (${chList.length} chapter(s): ${chNames})`);
      chList.slice(0, 10).forEach((c: any, ci: number) => {
        const cTitle = truncateText(c?.title || c?.chapter, 60) || `Chapter ${ui + 1}.${ci + 1}`;
        const cId = typeof c?.id === 'string' && c.id.trim() ? ` [id:${c.id.trim()}]` : '';
        const descText = typeof c?.description === 'string' ? c.description.trim() : '';
        const hasDesc = Boolean(descText);
        const objs = Array.isArray(c?.objectives)
          ? c.objectives.map((o: any) => String(o ?? '').trim()).filter(Boolean)
          : [];
        const pres = Array.isArray(c?.prerequisites)
          ? c.prerequisites.map((p: any) => String(p ?? '').trim()).filter(Boolean)
          : [];
        const validIKnowCount = pres.filter((p: string) => /^i\s+know\b/i.test(p)).length;
        const topicList = Array.isArray(c?.topics) ? c.topics : [];
        const topicNames = topicList
          .slice(0, 8)
          .map((t: any) => truncateText(t?.title || t?.topic, 45))
          .filter(Boolean)
          .join(', ');
        lines.push(
          `  - Ch ${ui + 1}.${ci + 1}${cId} "${cTitle}": desc=${hasDesc ? 'yes' : 'empty'}, objectives=${objs.length}/4, prerequisites=${pres.length} (${validIKnowCount} "I know..."), topics=${topicList.length}${topicNames ? ` (${topicNames})` : ''}`,
        );
        if (hasDesc) {
          lines.push(`    Description: "${truncateText(descText, 180)}"`);
        }
        if (objs.length > 0) {
          lines.push(`    Objectives: ${objs.map((o: string, oi: number) => `(${oi + 1}) ${truncateText(o, 90)}`).join(' | ')}`);
        }
        if (pres.length > 0) {
          lines.push(`    Prerequisites: ${pres.map((p: string, pi: number) => `(${pi + 1}) ${truncateText(p, 75)}`).join(' | ')}`);
        }
        topicList.slice(0, 8).forEach((t: any, ti: number) => {
          const tTitle = truncateText(t?.title || t?.topic, 55) || `Topic ${ti + 1}`;
          const tId = typeof t?.id === 'string' && t.id.trim() ? ` [id:${t.id.trim()}]` : '';
          const hdrs = Array.isArray(t?.data) ? t.data : Array.isArray(t?.headings) ? t.headings : [];
          const coordIds = hdrs
            .map((h: any) => {
              const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
              return co?.fileId !== undefined && co?.position !== undefined && String(co.fileId).trim()
                ? `${co.fileId}:${co.position}`
                : typeof h?.id === 'string' && h.id.includes(':')
                  ? h.id
                  : '';
            })
            .filter(Boolean);
          const segs = Array.isArray(t?.segments) ? t.segments : [];
          const scriptedSegs = segs.filter(
            (s: any) => Boolean(typeof s?.content === 'string' && s.content.trim()) || Boolean(typeof s?.comment === 'string' && s.comment.trim()),
          ).length;
          lines.push(
            `    • Topic ${ti + 1}${tId} "${tTitle}": headers=${hdrs.length}${coordIds.length > 0 ? ` (coords: ${coordIds.slice(0, 4).join(', ')})` : ''}, segments=${segs.length} (${scriptedSegs} populated)`,
          );
          hdrs.slice(0, 6).forEach((h: any, hi: number) => {
            const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
            const hCoord =
              co?.fileId !== undefined && co?.position !== undefined && String(co.fileId).trim()
                ? `${co.fileId}:${co.position}`
                : typeof h?.id === 'string' && h.id.includes(':')
                  ? h.id
                  : 'no-coord';
            const hTitle = truncateText(co?.text ?? h?.text ?? h?.title, 50) || `Header ${hi + 1}`;
            const hContent = typeof h?.content === 'string' ? h.content.trim() : '';
            const rawComment = typeof h?.comment === 'string' ? h.comment : typeof h?.comment?.comment === 'string' ? h.comment.comment : '';
            const hComment = rawComment.trim();
            lines.push(
              `      [Header ${hi + 1} (${hCoord}) "${hTitle}"]: content=${hContent ? `${hContent.length}ch "${truncateText(hContent, 120)}"` : 'EMPTY'}, comment=${hComment ? `${hComment.length}ch "${truncateText(hComment, 120)}"` : 'EMPTY'}`,
            );
          });
          segs.slice(0, 8).forEach((s: any, si: number) => {
            const sId = typeof s?.id === 'string' && s.id.trim() ? ` [id:${s.id.trim()}]` : '';
            const sTitle = truncateText(s?.title, 50) || `Segment ${si + 1}`;
            const sContent = typeof s?.content === 'string' ? s.content.trim() : '';
            const sComment = typeof s?.comment === 'string' ? s.comment.trim() : '';
            lines.push(
              `      [Segment ${si + 1}${sId} "${sTitle}"]: content=${sContent ? `${sContent.length}ch "${truncateText(sContent, 110)}"` : 'EMPTY'}, comment=${sComment ? `${sComment.length}ch "${truncateText(sComment, 110)}"` : 'EMPTY'}`,
            );
          });
        });
      });
    });
    return lines.length > 0 ? lines.join('\n').slice(0, effectiveMax) : 'Outline is currently empty.';
  }

  return '';
}

/**
 * Summarizes the currently selected target item from `collChapter` (or `outlineUnits`).
 * For `Outline`, implements a Two-Tier Adaptive Context:
 * - Tier 1: Full structural + completeness + snippet digest across all Units (Domains).
 * - Tier 2: When `focusedUnitTitle` or `focusedUnitId` is provided, appends 100% unabridged
 *   header & segment content/comments for that specific Domain/Unit.
 */
export function summarizeActiveTargetFromChapter(input: {
  stage: string;
  chapter?: any;
  resourceIndex?: number;
  lessonPart?: any;
  segmentIndex?: number;
  outlineUnits?: any[];
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
}): string {
  const {
    stage,
    chapter,
    resourceIndex = 0,
    lessonPart,
    segmentIndex = -1,
    outlineUnits,
    focusedUnitId,
    focusedUnitTitle,
  } = input;
  if (!isGeneratableStage(stage)) return '';

  if (stage === 'Outline') {
    if (!Array.isArray(outlineUnits) || outlineUnits.length === 0) return '';
    const tier1 = summarizeStageDocument('Outline', outlineUnits, 14000);
    const wantId = typeof focusedUnitId === 'string' ? focusedUnitId.trim() : '';
    const wantTitle = typeof focusedUnitTitle === 'string' ? focusedUnitTitle.trim().toLowerCase() : '';
    if (!wantId && !wantTitle) return tier1;

    // The Unit ID wins, then an exact title: a Unit title the user chose, such as "Forces and Motion", can overlap
    // another Unit's title, such as "Motion".
    const unitTitleOf = (u: any) => String(u?.title || u?.unit || '').trim().toLowerCase();
    const focusedUnit =
      (wantId ? outlineUnits.find((u: any) => typeof u?.id === 'string' && u.id.trim() === wantId) : undefined) ??
      (wantTitle
        ? outlineUnits.find((u: any) => unitTitleOf(u) === wantTitle) ??
          outlineUnits.find((u: any) => {
            const uTitle = unitTitleOf(u);
            return uTitle.includes(wantTitle) || wantTitle.includes(uTitle);
          })
        : undefined);
    if (!focusedUnit) return tier1;

    const uName = String(focusedUnit?.title || focusedUnit?.unit || 'Selected Domain');
    const tier2Lines: string[] = [
      '',
      `=== TIER 2 UNABRIDGED DOMAIN CONTENT FOR SELECTED UNIT/DOMAIN: "${uName}" ===`,
    ];
    const chs = Array.isArray(focusedUnit?.chapters) ? focusedUnit.chapters : [];
    chs.forEach((c: any, ci: number) => {
      const cName = String(c?.title || c?.chapter || `Chapter ${ci + 1}`);
      tier2Lines.push(`Chapter ${ci + 1}: "${cName}"`);
      tier2Lines.push(`  Description: ${c?.description || '(empty)'}`);
      tier2Lines.push(`  Objectives: ${JSON.stringify(c?.objectives ?? [])}`);
      tier2Lines.push(`  Prerequisites: ${JSON.stringify(c?.prerequisites ?? [])}`);
      const tps = Array.isArray(c?.topics) ? c.topics : [];
      tps.forEach((t: any, ti: number) => {
        tier2Lines.push(`  Topic ${ci + 1}.${ti + 1}: "${t?.title || t?.topic || ''}"`);
        const hdrs = Array.isArray(t?.data) ? t.data : Array.isArray(t?.headings) ? t.headings : [];
        hdrs.forEach((h: any, hi: number) => {
          const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
          const coord =
            co?.fileId !== undefined && co?.position !== undefined && String(co.fileId).trim()
              ? `${co.fileId}:${co.position}`
              : h?.id || 'no-coord';
          const hTitle = co?.text ?? h?.text ?? h?.title ?? `Header ${hi + 1}`;
          const hComment = typeof h?.comment === 'string' ? h.comment : h?.comment?.comment ?? '';
          tier2Lines.push(`    Header ${hi + 1} [${coord}] "${hTitle}":`);
          tier2Lines.push(`      content: ${h?.content || '(empty)'}`);
          tier2Lines.push(`      comment: ${hComment || '(empty)'}`);
        });
        const segs = Array.isArray(t?.segments) ? t.segments : [];
        segs.forEach((s: any, si: number) => {
          tier2Lines.push(`    Segment ${si + 1} [id:${s?.id || ''}] "${s?.title || ''}":`);
          tier2Lines.push(`      content: ${s?.content || '(empty)'}`);
          tier2Lines.push(`      comment: ${s?.comment || '(empty)'}`);
        });
      });
    });
    return `${tier1}\n${tier2Lines.join('\n').slice(0, 12000)}`;
  }

  if (!chapter) return '';

  if (stage === 'Resource') {
    const res = chapter.resources?.[resourceIndex] ?? chapter.resources?.[0];
    if (!res) return 'No Resource item created for this chapter yet.';
    return summarizeStageDocument('Resource', res.content);
  }

  if (stage === 'Practice' || stage === 'Quiz') {
    return summarizeStageDocument(stage, chapter.questions ?? []);
  }

  if (stage === 'Lesson') {
    const part = lessonPart ?? chapter.lessons?.[0];
    if (!part) return 'No Lesson part selected.';
    return summarizeStageDocument('Lesson', part.contents);
  }

  if (stage === 'Present') {
    const part = lessonPart ?? chapter.lessons?.[0];
    if (!part) return 'No Topic (Part) selected.';
    if (segmentIndex >= 0 && part.objectives?.[segmentIndex]) {
      const seg = part.objectives[segmentIndex];
      return summarizeStageDocument('Present', seg?.contents ?? seg);
    }
    const segCount = Array.isArray(part.objectives) ? part.objectives.length : 0;
    return segCount > 0
      ? `${segCount} segment(s) in "${part.title}". Select a segment to inspect its slides.`
      : 'No segments in this part.';
  }

  return '';
}

/**
 *Summarizes an entire chapter's data for a given stage from a `CollectionData` chapter entry.
 */
export function summarizeCollectionChapterForStage(
  stage: GeneratableEngineStage,
  chapter: any,
  maxChars = MAX_CROSS_STAGE_DIGEST_CHARS,
): string {
  if (!chapter) return '';
  if (stage === 'Resource') {
    const resources = Array.isArray(chapter.resources) ? chapter.resources : [];
    if (resources.length === 0) return `No Resource items in chapter "${chapter.title || ''}".`;
    return resources
      .slice(0, 2)
      .map((r: any, i: number) => {
        const header = r?.title ? `Resource "${r.title}":` : `Resource ${i + 1}:`;
        return `${header}\n${summarizeStageDocument('Resource', r?.content, maxChars)}`;
      })
      .join('\n\n')
      .slice(0, maxChars);
  }
  if (stage === 'Practice' || stage === 'Quiz') {
    return summarizeStageDocument(stage, chapter.questions ?? [], maxChars);
  }
  if (stage === 'Lesson') {
    const parts = Array.isArray(chapter.lessons) ? chapter.lessons : [];
    if (parts.length === 0) return `No Lesson parts in chapter "${chapter.title || ''}".`;
    return parts
      .slice(0, 4)
      .map((p: any, i: number) => `Part ${i + 1} "${p?.title || ''}":\n${summarizeStageDocument('Lesson', p?.contents, 900)}`)
      .join('\n\n')
      .slice(0, maxChars);
  }
  if (stage === 'Present') {
    const parts = Array.isArray(chapter.lessons) ? chapter.lessons : [];
    if (parts.length === 0) return `No Present parts in chapter "${chapter.title || ''}".`;
    return parts
      .slice(0, 3)
      .map((p: any) => {
        const segs = Array.isArray(p?.objectives) ? p.objectives : [];
        const segSummaries = segs
          .slice(0, 4)
          .map((s: any, si: number) => `  Segment ${si + 1} "${s?.title || ''}": ${summarizeStageDocument('Present', s?.contents ?? s, 450)}`)
          .join('\n');
        return `Part "${p?.title || ''}":\n${segSummaries || '  (no segments)'}`;
      })
      .join('\n\n')
      .slice(0, maxChars);
  }
  return '';
}

const STAGE_MENTION_PATTERNS: ReadonlyArray<{
  stage: GeneratableEngineStage;
  regex: RegExp;
}> = [
  {
    stage: 'Resource',
    regex: /\b(?:from|in|match(?:ing)?|based\s+on|use|using|check|align\s+with|refer(?:ring)?\s+to)\s+(?:the\s+)?(?:chapter\s+)?resources?\b|\bresource\s+(?:key\s*words?|worked\s+examples?|step\s*wise|overview|objectives?|exercises?|content|section)\b/i,
  },
  {
    stage: 'Practice',
    regex: /\b(?:from|in|match(?:ing)?|based\s+on|use|using|check|avoid\s+repeating|align\s+with)\s+(?:the\s+)?practice(?:\s+questions?|\s+bank)?\b|\bexisting\s+practice\s+questions?\b/i,
  },
  {
    stage: 'Quiz',
    regex: /\b(?:from|in|match(?:ing)?|based\s+on|use|using|check|avoid\s+repeating|align\s+with)\s+(?:the\s+)?quiz(?:\s+bank|\s+questions?)?\b|\bexisting\s+quiz\s+questions?\b/i,
  },
  {
    stage: 'Present',
    regex: /\b(?:from|in|match(?:ing)?|based\s+on|use|using|check|align\s+with)\s+(?:the\s+)?(?:present(?:ation)?|slides?|slide\s+notes?)\b/i,
  },
  {
    stage: 'Lesson',
    regex: /\b(?:from|in|match(?:ing)?|based\s+on|use|using|check|align\s+with)\s+(?:the\s+)?(?:lesson(?:\s+videos?|\s+parts?|\s+read\s+slides?|\s+transcripts?)?)\b/i,
  },
];

/**
 * Fast Pre-Resolver (0 LLM hops): inspects the user prompt for references to another stage
 * or another chapter in the subject and returns up to 2 lookup queries.
 */
export function detectCrossStageLookupRequests(input: {
  userPrompt: string;
  currentStage: string;
  currentChapterId?: string | null;
  currentChapterTitle?: string | null;
  availableChapters?: ReadonlyArray<{ id: string; title: string }>;
}): StageContextLookupQuery[] {
  const prompt = String(input.userPrompt ?? '').trim();
  if (!prompt) return [];

  const queries: StageContextLookupQuery[] = [];
  const lowerPrompt = prompt.toLowerCase();
  const chapters = input.availableChapters ?? [];

  // Check if the user mentions a specific different chapter by title or "Chapter N"
  let matchedOtherChapter: { id: string; title: string } | null = null;
  for (const ch of chapters) {
    if (!ch?.title) continue;
    if (input.currentChapterId && ch.id === input.currentChapterId) continue;
    const cleanTitle = ch.title.trim().toLowerCase();
    if (cleanTitle.length >= 4 && lowerPrompt.includes(cleanTitle)) {
      matchedOtherChapter = ch;
      break;
    }
  }
  if (!matchedOtherChapter && chapters.length > 0) {
    const chNumMatch = /\bchapter\s+(\d+)\b/i.exec(prompt);
    if (chNumMatch) {
      const idx = Number(chNumMatch[1]) - 1;
      const candidate = chapters[idx];
      if (candidate && candidate.id !== input.currentChapterId) {
        matchedOtherChapter = candidate;
      }
    }
  }

  // Detect mentions of other stages
  for (const { stage, regex } of STAGE_MENTION_PATTERNS) {
    if (stage === input.currentStage && !matchedOtherChapter) continue;
    if (regex.test(prompt)) {
      queries.push({
        stage,
        chapterId: matchedOtherChapter?.id ?? input.currentChapterId ?? null,
        chapterTitle: matchedOtherChapter?.title ?? input.currentChapterTitle ?? null,
        reason: `Referenced ${stage} in prompt`,
      });
      if (queries.length >= 2) return queries;
    }
  }

  // If the user mentioned another chapter within the same stage (e.g. "avoid repeating Chapter 1 questions")
  if (
    matchedOtherChapter &&
    queries.length === 0 &&
    isGeneratableStage(input.currentStage)
  ) {
    queries.push({
      stage: input.currentStage,
      chapterId: matchedOtherChapter.id,
      chapterTitle: matchedOtherChapter.title,
      reason: `Referenced chapter "${matchedOtherChapter.title}"`,
    });
  }

  return queries;
}

const AURA_LOOKUP_TAG_RE = /<aura_lookup>\s*([\s\S]*?)\s*(?:<\/aura_lookup>|$)/i;

export function stripAuraLookupBlock(rawText: string): string {
  return String(rawText ?? '')
    .replace(/```(?:json)?\s*<aura_lookup>[\s\S]*?(?:<\/aura_lookup>\s*```|```|$)/gi, '')
    .replace(/<aura_lookup>[\s\S]*?(?:<\/aura_lookup>|$)/gi, '')
    .trim();
}

/**
 * Parses a 1-hop `<aura_lookup>{"stage":"Resource","chapter":"..."}</aura_lookup>` directive
 * emitted by Step 1 when the analyzer needs to inspect another stage or chapter before proposing.
 */
export function parseAuraLookupDirective(rawReply: string): StageContextLookupQuery | null {
  const match = AURA_LOOKUP_TAG_RE.exec(String(rawReply ?? ''));
  if (!match) return null;
  try {
    const parsed = JSON.parse(sanitizeLlmJsonString(match[1])) as Record<string, unknown>;
    const rawStage = typeof parsed.stage === 'string' ? parsed.stage.trim() : '';
    const normalizedStage =
      rawStage.charAt(0).toUpperCase() + rawStage.slice(1).toLowerCase();
    if (!isGeneratableStage(normalizedStage)) return null;
    const chapterTitle =
      typeof parsed.chapter === 'string' && parsed.chapter.trim()
        ? parsed.chapter.trim()
        : typeof parsed.chapterTitle === 'string' && parsed.chapterTitle.trim()
          ? parsed.chapterTitle.trim()
          : null;
    const reason =
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : undefined;
    return {
      stage: normalizedStage,
      chapterTitle,
      reason,
    };
  } catch {
    return null;
  }
}

export function formatCrossStageDigestsBlock(
  digests: ReadonlyArray<ResolvedCrossStageDigest>,
): string {
  if (!Array.isArray(digests) || digests.length === 0) return '';
  return digests
    .filter((d) => d && d.summary?.trim())
    .map(
      (d) =>
        `[${d.stage} · ${d.chapterTitle || 'Selected Chapter'}]\n${d.summary.trim()}`,
    )
    .join('\n\n');
}

export const CROSS_STAGE_REFERENCE_MARKER = '--- CROSS-STAGE REFERENCE CONTEXT ---';

/**
 * Appends resolved cross-stage reference digests to `refinedPrompt` so Step 2 (`engine-generate`)
 * grounds its generated JSON in the referenced stage/chapter content.
 */
export function appendCrossStageContextToRefinedPrompt(
  refinedPrompt: string,
  digests: ReadonlyArray<ResolvedCrossStageDigest>,
  maxChars = 4000,
): string {
  const base = String(refinedPrompt ?? '').trim();
  const block = formatCrossStageDigestsBlock(digests).slice(0, maxChars).trim();
  if (!block) return base;
  if (base.includes(CROSS_STAGE_REFERENCE_MARKER)) return base;
  return `${base}\n\n${CROSS_STAGE_REFERENCE_MARKER}\n${block}`;
}

/**
 * Resolves a list of `StageContextLookupQuery` items against `currentCollAll`, `outlineUnits`,
 * or an on-demand `fetchStageCollection` callback.
 */
export async function resolveStageLookupQueries(input: {
  queries: ReadonlyArray<StageContextLookupQuery>;
  subjectId?: string | null;
  currentStage: string;
  currentChapterId?: string | null;
  currentChapterTitle?: string | null;
  currentCollAll?: { mode?: string; units?: any[] } | null;
  outlineUnits?: any[];
  fetchStageCollection?: (
    mode: 'Resource' | 'Practice' | 'Quiz' | 'Present' | 'Lesson',
    subjectId: string,
  ) => Promise<{ units?: any[] } | null>;
}): Promise<ResolvedCrossStageDigest[]> {
  const results: ResolvedCrossStageDigest[] = [];
  const seenKeys = new Set<string>();
  const stageCache = new Map<string, { units?: any[] } | null>();

  if (input.currentCollAll && isGeneratableStage(input.currentStage) && input.currentStage !== 'Outline') {
    stageCache.set(input.currentStage, input.currentCollAll);
  }

  for (const q of input.queries.slice(0, 2)) {
    const key = `${q.stage}::${(q.chapterId || q.chapterTitle || '').toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    if (q.stage === 'Outline') {
      const summary = summarizeStageDocument('Outline', input.outlineUnits ?? []);
      if (summary) {
        results.push({
          stage: 'Outline',
          chapterTitle: q.chapterTitle || input.currentChapterTitle || 'Subject Outline',
          summary,
        });
      }
      continue;
    }

    let coll = stageCache.get(q.stage) ?? null;
    if (!coll && input.subjectId && input.fetchStageCollection) {
      try {
        coll = await input.fetchStageCollection(q.stage, input.subjectId);
        stageCache.set(q.stage, coll);
      } catch {
        coll = null;
      }
    }
    if (!coll || !Array.isArray(coll.units)) continue;

    const allChapters = coll.units.flatMap((u: any) => (Array.isArray(u?.chapters) ? u.chapters : []));
    const targetChapter =
      (q.chapterId && allChapters.find((c: any) => c.id === q.chapterId)) ||
      (q.chapterTitle &&
        allChapters.find(
          (c: any) =>
            String(c?.title || '')
              .trim()
              .toLowerCase() === q.chapterTitle!.trim().toLowerCase(),
        )) ||
      (q.chapterTitle &&
        allChapters.find((c: any) =>
          String(c?.title || '')
            .trim()
            .toLowerCase()
            .includes(q.chapterTitle!.trim().toLowerCase()),
        )) ||
      (input.currentChapterId && allChapters.find((c: any) => c.id === input.currentChapterId)) ||
      allChapters[0] ||
      null;

    if (!targetChapter) continue;
    const summary = summarizeCollectionChapterForStage(q.stage, targetChapter);
    if (summary) {
      results.push({
        stage: q.stage,
        chapterTitle: targetChapter.title || q.chapterTitle || 'Selected Chapter',
        summary,
      });
    }
  }

  return results;
}

/**
 * Executes Step 1 chat analysis with:
 * 1. Fast Pre-Retrieval (0 extra LLM calls when the user prompt explicitly references another stage/chapter)
 * 2. Bounded 1-Hop `<aura_lookup>` Loop (at most 1 follow-up call if the analyzer emits `<aura_lookup>`)
 */
export async function executeStep1AnalysisWithLookup(input: {
  userPrompt: string;
  subjectId?: string | null;
  currentStage: string;
  currentChapterId?: string | null;
  currentChapterTitle?: string | null;
  currentCollAll?: { mode?: string; units?: any[] } | null;
  outlineUnits?: any[];
  fetchStageCollection?: (
    mode: 'Resource' | 'Practice' | 'Quiz' | 'Present' | 'Lesson',
    subjectId: string,
  ) => Promise<{ units?: any[] } | null>;
  sendChat: (crossStageDigests: ResolvedCrossStageDigest[]) => Promise<string>;
  onLookupProgress?: (statusText: string) => void;
}): Promise<{ rawReply: string; crossStageDigests: ResolvedCrossStageDigest[] }> {
  const availableChapters = (input.currentCollAll?.units ?? []).flatMap((u: any) =>
    (Array.isArray(u?.chapters) ? u.chapters : []).map((c: any) => ({
      id: String(c?.id || ''),
      title: String(c?.title || ''),
    })),
  );

  const preQueries = detectCrossStageLookupRequests({
    userPrompt: input.userPrompt,
    currentStage: input.currentStage,
    currentChapterId: input.currentChapterId,
    currentChapterTitle: input.currentChapterTitle,
    availableChapters,
  });

  const digests: ResolvedCrossStageDigest[] =
    preQueries.length > 0
      ? await resolveStageLookupQueries({
          queries: preQueries,
          subjectId: input.subjectId,
          currentStage: input.currentStage,
          currentChapterId: input.currentChapterId,
          currentChapterTitle: input.currentChapterTitle,
          currentCollAll: input.currentCollAll,
          outlineUnits: input.outlineUnits,
          fetchStageCollection: input.fetchStageCollection,
        })
      : [];

  const firstReply = await input.sendChat(digests);
  const lookupDirective = parseAuraLookupDirective(firstReply);
  if (!lookupDirective) {
    return { rawReply: firstReply, crossStageDigests: digests };
  }

  // Avoid redundant 2nd hop if the requested stage/chapter is already in `digests`
  const alreadyResolved = digests.some(
    (d) =>
      d.stage === lookupDirective.stage &&
      (!lookupDirective.chapterTitle ||
        d.chapterTitle.toLowerCase().includes(lookupDirective.chapterTitle.toLowerCase())),
  );
  if (alreadyResolved) {
    return { rawReply: stripAuraLookupBlock(firstReply), crossStageDigests: digests };
  }

  input.onLookupProgress?.(
    `Inspecting ${lookupDirective.stage}${lookupDirective.chapterTitle ? ` (${lookupDirective.chapterTitle})` : ''} context…`,
  );

  const hopDigests = await resolveStageLookupQueries({
    queries: [lookupDirective],
    subjectId: input.subjectId,
    currentStage: input.currentStage,
    currentChapterId: input.currentChapterId,
    currentChapterTitle: input.currentChapterTitle,
    currentCollAll: input.currentCollAll,
    outlineUnits: input.outlineUnits,
    fetchStageCollection: input.fetchStageCollection,
  });

  if (hopDigests.length === 0) {
    return { rawReply: stripAuraLookupBlock(firstReply), crossStageDigests: digests };
  }

  const combinedDigests = [...digests, ...hopDigests];
  const secondReply = await input.sendChat(combinedDigests);
  return {
    rawReply: stripAuraLookupBlock(secondReply),
    crossStageDigests: combinedDigests,
  };
}

