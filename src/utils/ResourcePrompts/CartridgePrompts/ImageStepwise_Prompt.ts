import type { EngineResourceImageStepwiseTopicInput } from '../../resourceStepImageComposite';
import { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
} from '../BaseKnowledgeMode/Overview_Prompt';
import {
  formatBoundedAllTopicsForBlueprint,
  formatSingleTopicSourceForResource,
  type CartridgePhase3BlueprintInput,
  type CartridgeTopicStepPromptInput,
} from './Legacy_Prompt';

export interface ImageStepwisePhase3BlueprintInput extends CartridgePhase3BlueprintInput {
  imageTopics: ReadonlyArray<EngineResourceImageStepwiseTopicInput>;
}

export interface ImageStepwiseTopicStepPromptInput extends CartridgeTopicStepPromptInput {
  imageTopic: EngineResourceImageStepwiseTopicInput;
}

export function buildImageStepwisePhase3BlueprintPrompt(
  input: ImageStepwisePhase3BlueprintInput,
): string {
  const manifestLines = input.imageTopics.map(tp => {
    const stepsDesc = tp.stepImages
      .map(
        (img, sIdx) =>
          `    * Step ${sIdx + 1} Image ("${img.name}", ${img.orientation}): ${
            img.pins.length > 0
              ? `${img.pins.length} numbered pin(s) placed at [${img.pins
                  .map(p => `Pin ${p.exp_index}@(${p.col},${p.row})`)
                  .join(', ')}]`
              : '0 pins placed (analyze full step visual)'
          }`,
      )
      .join('\n');
    return [
      `- **Topic ${tp.topicNumber}: "${tp.topicTitle}"**`,
      `  * Teacher’s Starting Problem (${tp.problemFormat}): ${JSON.stringify(tp.problemContent)}`,
      `  * Uploaded Ordered Step Images (${tp.stepImages.length}):\n${stepsDesc}`,
    ].join('\n');
  });

  return [
    '[BLOCK 1: PHASE 3 STEP-BY-STEP BLUEPRINT — IMAGE STEPWISE CARTRIDGE (`image-stepwise`)]',
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    `Confirmed Learner Content Language (for downstream Topic generation): **${input.contentLanguage || 'Same as Content'}** (keep this Phase 3 Blueprint report strictly in **English**).`,
    'Selected Cartridge: **Image Stepwise Cartridge** (Stepwise Image Illustrations WITHOUT line connections, Numbered Pin Explanations, and Skill-Matched Guided Practice).',
    '- **HIGHEST AUTHORITY RULE**: Inspect the attached multimodal **Step Images** (which have any teacher-placed numbered pins `1, 2, 3...` stamped directly onto them!) and the teacher’s **Starting Problem** for each Topic.',
    '  * Each uploaded Step Image `k` IS Step `k` of that Topic’s worked example — what is written, drawn, regrouped, or marked inside Step Image `k` has **highest factual priority** over general chapter prose! Use Chapter Objectives and Topic `Content`/`Directive` only as supporting context.',
    '  * Where pins `1..P` appear on Step Image `k`, explain in `plannedStepsOrBullets` what each numbered pin (`Pin 1`, `Pin 2`...) highlights inside that step.',
    '  * Plan `guidedPracticePlan` around the **exact same specific skill** demonstrated in the teacher’s Step Images.',
    '- Keep all Phase 3 blueprint prose strictly in **English** with ZERO em-dashes (`—`). End strictly with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[TEACHER-SUPPLIED STARTING PROBLEMS & ORDERED STEP IMAGES]',
    ...manifestLines,
    '',
    '[BLOCK 2: OUTPUT FORMAT — `<aura_message_bubble>` + `<aura_resource_phase3_report>` + `<aura_action>`]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 3,',
    '  "mode": "phase3_report",',
    '  "status": "awaiting_approval",',
    '  "heading": "Phase 3: Image Stepwise Blueprint",',
    `  "subtitle": ${JSON.stringify(input.chapterTitle)},`,
    '  "overview": "Concise 1-sentence summary of how the uploaded step images and pins drive each topic’s worked example and guided practice.",',
    '  "nextActionPrompt": "Click the Phase 3 Blueprint card below to inspect how Aura analyzed your uploaded step images and pins in Review Mode, give Feedback, or click Approve to configure topic checkpoints."',
    '}',
    '</aura_message_bubble>',
    '<aura_resource_phase3_report>',
    '{',
    `  "chapterId": ${JSON.stringify(input.chapterId)},`,
    `  "chapterTitle": ${JSON.stringify(input.chapterTitle)},`,
    '  "selectedCartridge": "image-stepwise",',
    '  "overview": "1-2 sentences summarizing how each Topic’s ordered step images and pins structure the worked steps and guided practice.",',
    '  "recommendedQuestionsPerTopic": 3,',
    '  "topicPlans": [',
    '    {',
    '      "topicNumber": 1,',
    '      "topicTitle": "Exact Topic 1 Title",',
    '      "skillOrFocus": "Specific skill demonstrated in Topic 1’s uploaded step images",',
    '      "approachSummary": "Starting from the teacher’s problem, how Step 1..K images and pins teach the method.",',
    '      "plannedStepsOrBullets": ["Step 1 (Image 1): ...", "Step 2 (Image 2): ..."],',
    '      "guidedPracticePlan": "Fresh text/equation practice problem testing the exact same skill shown in the uploaded images."',
    '    }',
    '  ],',
    '  "summary": [',
    '    "Grounds every worked step directly in the teacher’s uploaded step images and numbered pins.",',
    '    "Designs guided practice around the exact same skill demonstrated in the step visuals."',
    '  ],',
    '  "warnings": []',
    '}',
    '</aura_resource_phase3_report>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    formatBoundedAllTopicsForBlueprint(input.topicsSource, 4000),
  ].join('\n');
}

export function buildImageStepwiseTopicStepPrompt(
  input: ImageStepwiseTopicStepPromptInput,
): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.questionsPerTopic || 3)));
  const tp = input.imageTopic;
  const stepCount = tp.stepImages.length;
  const stepSpecLines = tp.stepImages.map((img, idx) => {
    const sNum = idx + 1;
    if (img.pins.length > 0) {
      return `  * **Step ${sNum}** (Attached Image #${sNum} — "${img.name}"): Has **${img.pins.length} numbered pin(s)** (\`1..${img.pins.length}\`) stamped on the image. \`follow_this\` MUST contain **exactly ${img.pins.length} item(s)** (\`exp_index: 1..${img.pins.length}\`), where \`exp_index: m\` explains the exact mini-step/work shown at **Pin \`m\`** on Step ${sNum}’s image!`;
    }
    return `  * **Step ${sNum}** (Attached Image #${sNum} — "${img.name}"): Has 0 pins. \`follow_this\` MUST contain \`1\` to \`3\` clear items (\`exp_index: 1..\`) explaining the exact work shown inside Step ${sNum}’s image!`;
  });

  return [
    `[RESOURCE PHASE 3 — IMAGE STEPWISE CARTRIDGE TOPIC ${input.topicNumber}: "${input.topicTitle}"]`,
    `Chapter: "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY this single Topic’s `step_by_step_understanding` JSON object inside `<aura_sbs_topic>...</aura_sbs_topic>`. Do NOT include any other Topic and do NOT include prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`bullet_points`, `explanation_points`, `example`, `guided_practice`, and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    '',
    '[STRICT IMAGE STEPWISE AUTHORITY & PIN MAPPING RULES]',
    '- **HIGHEST VISUAL AUTHORITY**: Each step in `example[0].steps` is **strictly and solely governed by its corresponding attached Step Image**! Read every number, word, symbol, arrow, regrouping mark, or diagram written in Step Image `k` accurately — NEVER invent an unrelated example or contradict what is written in Step Image `k`! Use Topic `Content`/`Directive` only for supporting terminology and pedagogical framing.',
    `- **LOCKED STARTING PROBLEM**: Set \`example[0].problem\` to \`{"format": ${JSON.stringify(tp.problemFormat)}, "content": ${JSON.stringify(tp.problemContent)}}\`.`,
    `- **EXACT STEP COUNT (${stepCount})**: \`example[0].steps\` MUST contain **exactly ${stepCount} step object${stepCount === 1 ? '' : 's'}** (\`"step_number": 1..${stepCount}\`) in the exact order of the ${stepCount} uploaded Step Image(s):`,
    ...stepSpecLines,
    '- For every step `k` (`1..' + stepCount + '`) in `example[0].steps`:',
    '  * `"value"`: Set `{"type": "image", "content": [' + JSON.stringify(tp.stepImages[0]?.fileUrl || '') + ' ]}` (use each step’s exact URL; ZERO `parent_id` line connections!).',
    '  * `"understand_this"`: 1 clear sentence summarizing what Step `k`’s image accomplishes.',
    '  * `"follow_this"`: Array of `{"exp_index": 1, "text": "..."}` matching the pin rules above (wrap key focus terms in `{curly}` braces).',
    '  * `"know_this"`: `1-2` key rule reminders (`string[]`) grounded in Step `k`.',
    '  * `"remember_this"`: `1` common mistake warning (`string[]`) grounded in Step `k`.',
    '- `"bullet_points"`: **2 extended 4-sentence passages** (`A. Core Concept -> B. Evidence 1 -> C. Evidence 2 -> D. Analogy / Real-World Application`) reinforcing the exact skill shown in the images.',
    '- `"explanation_points"`: **3 concise generalized rules** summarizing the method demonstrated across the step images.',
    '- `"guided_practice"`: Array of **1 interactive activity** (`"problem": {"format": "text" | "equation", "content": "..."}`) requiring the learner to apply the **exact same specific skill demonstrated in the uploaded Step Images** to a fresh problem (`steps[]` with `user_interaction`, `result`, `check_your_understanding`, and `final_answer`).',
    `- \`"mcqs"\`: Array of **exactly ${qCount} skill-demonstration MCQs** (\`{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}\`, zero-based \`correctAnswer\`, NO \`"answer"\` key).`,
    ...(input.approvedTopicPlanSummary
      ? [`- Approved Phase 3 Plan for this Topic: ${input.approvedTopicPlanSummary}`]
      : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_sbs_topic>',
    '{',
    `  "topic_heading": ${JSON.stringify(input.topicTitle)},`,
    '  "bullet_points": ["4-sentence passage 1.", "4-sentence passage 2."],',
    '  "explanation_points": ["Rule 1.", "Rule 2.", "Rule 3."],',
    `  "example": [{ "problem": {"format": ${JSON.stringify(tp.problemFormat)}, "content": ${JSON.stringify(tp.problemContent)}}, "steps": [${tp.stepImages
      .map(
        (img, i) =>
          `{"step_number": ${i + 1}, "title": "Step ${i + 1} Title", "understand_this": "...", "follow_this": [{"exp_index": 1, "text": "..."}], "know_this": ["..."], "remember_this": ["..."], "value": {"type": "image", "content": [${JSON.stringify(img.fileUrl)}]}}`,
      )
      .join(', ')}], "summary": {"intro": "...", "summary_points": ["...", "...", "..."]}, "final_answer": "..." }],`,
    '  "guided_practice": [{ "practice_id": "gp_1", "problem": {"format": "text", "content": "..."}, "comment": "...", "steps": [{"step_number": 1, "title": "...", "explanation": [{"exp_index": 1, "text": "..."}], "user_interaction": {"question": "...", "options": ["...", "...", "..."], "correctAnswer": 0, "explanation": "..."}, "result": {"highlighted_target": "...", "comment": "..."}, "check_your_understanding": [{"question": "...", "options": ["...", "...", "..."], "correctAnswer": 0, "explanation": "..."}]}], "final_answer": "..." }],',
    '  "mcqs": [{ "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..." }]',
    '}',
    '</aura_sbs_topic>',
    '',
    formatSingleTopicSourceForResource(input.topicNumber, input.topicTitle, input.topicSource, 3200),
  ].join('\n');
}
