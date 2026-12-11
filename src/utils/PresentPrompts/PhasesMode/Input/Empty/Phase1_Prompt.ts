import {
  PRESENT_ENGLISH_TITLES_AND_REPORTS_RULE,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatPresentLanguageDirective,
  formatPresentSamplesDirective,
  formatTopicSegmentsForPresent,
  type PresentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildPresentPhase1EmptyPrompt(context: PresentPhase1PromptContext): string {
  const snap = context.targetSnapshot;
  const status = snap?.presentSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';
  const chkCount =
    typeof (context.checkpointQuestionCount ?? status?.checkpointQuestionCount) === 'number'
      ? (context.checkpointQuestionCount ?? status?.checkpointQuestionCount)!
      : 3;
  const langDirective = formatPresentLanguageDirective(
    context.contentLanguage ?? status?.contentLanguage,
  );
  const samplesBlock = formatPresentSamplesDirective(
    context.presentationSamples ?? status?.presentationSamples,
  );

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Presentation Engine executing Present Phase 1 (Segment Presentation Storyboard & Slide Blueprint).',
    `Inspect every Segment’s \`sourceContent\`, \`sourceComment\` directive, and available \`sourceContentImages\` in Topic "${partTitle}" (Chapter "${chapterTitle}"), design a classroom-ready Presentation Storyboard for each Segment (**2 to 5 teaching slides** per Segment + image suggestions with ready-to-use image prompts + **1 to 3 unique interactive \`.html\` simulator embed recommendations** with copy-pasteable build specifications + **${chkCount} suggested checkpoint question(s)**), and emit \`<aura_message_bubble>\` followed immediately by \`<aura_present_phase1_segments>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
    '',
    '[BLOCK 2: STORYBOARD & CLASSROOM PACING GUARDRAILS]',
    '- Emit **1 Segment Storyboard entry per Segment** in `status.segments`, preserving each Segment’s exact `id` and `title` (Outline owns segment titles and order).',
    '- Inside each Segment, design **2 to 5 progressive `slideBeats`** (`slideNumber: 1..N`, clear slide `title`, and 2–4 concise scannable `bulletSummary` teaching points grounded directly in `sourceContent` and `sourceComment`).',
    '- In `mediaPlan`, SUGGEST the images this Segment needs (1 to 3 where a visual genuinely helps learners; `[]` when none does). Each image suggestion has: `"kind": "image"`, a concise `title`, `gridLayout` (`"landscape"` = 10:7, `"portrait"` = 7:10, matching the shape the image should be), `imagePrompt`, and `referenceSpec`.',
    '- `imagePrompt` describes exactly how the image should look, written as a self-contained prompt the teacher can paste into an image generator: 40 to 90 words in English covering the subject, the key elements learners must see, composition and viewpoint, visual style (e.g. clean educational illustration, realistic photo, or cutaway diagram), colours, background, and the aspect ratio from `gridLayout`. Ask for NO embedded text or labels (Aura adds annotation pins in Phase 2) and never refer to slides, segments, or this report.',
    '- ALSO in `mediaPlan`, RECOMMEND **1 to 3 unique interactive `.html` simulator embeds** (`"kind": "embed"`) for EVERY Segment (1 when one focused simulation captures the segment’s core concept, or 2 to 3 when the segment contains distinct sub-mechanisms, variables, or processes that each benefit from their own dedicated interactive manipulative). Each Segment MUST have its own unique simulator(s) grounded **exclusively** in *that specific Segment’s* `sourceContent` and `sourceComment` — NEVER repeat a simulator across segments and NEVER leak content from sibling segments.',
    '- Each `"kind": "embed"` item has: `"kind": "embed"`, a concise English `title`, `embedPrompt`, and `referenceSpec`. Think like an Interactive Learning Simulation Architect (Manipulate -> Observe -> Understand) and write `embedPrompt` as a **self-contained 80 to 160 word English build specification** that a teacher can paste directly into an AI coding tool to generate a single-file `.html` interactive simulator (inline HTML5, CSS, and vanilla JS/SVG/Canvas with zero external libraries):',
    '  1. **Visual Stage & Domain Model**: Describe the central interactive diagram, canvas, or manipulative modeling ONLY the exact entities, parts, or relationships taught in this segment’s `sourceContent`.',
    '  2. **Interactive Controls, Fluid Sizing & Drawer-Safe Layout**: Specify the concrete sliders, toggles, step triggers, drag-and-drop items, or parameter selectors learners/teachers manipulate, arranged along the **left or bottom** inside a non-scrolling `100vw × 100vh` (`overflow: hidden`) flex/grid viewport (`min-height: 0` on panels and `clamp()` typography/spacing so elements scale proportionally without overlapping) with clear top-right and right-edge space so controls coexist cleanly with Aura’s collapsible right-hand presentation drawer.',
    '  3. **Real-Time Cause-and-Effect Feedback**: Detail how animations, color-coded flows/states, live meters, or minimal callout labels update immediately as controls change so the core concept clicks visually.',
    '  4. **Strict Single-Activity Scope Exclusions**: Explicitly instruct the HTML builder to include **NO multi-segment navigation tabs, NO curriculum bullet-note sidebars or text walls, and NO embedded multiple-choice/practice quizzes** (Aura’s presentation frame provides Notes and Checkpoint Questions separately), plus a Reset control, and never refer to slides, segment numbers, or this report.',
    '- `referenceSpec` is one English sentence on the teaching purpose (what learners should notice in the image or discover by manipulating the simulator).',
    '- Do NOT plan annotation coordinates or `Col × Row` positions in Phase 1; pins are placed in Phase 2 from the uploaded image. Map real URLs from `Available Source Content Image URLs` into `sourceUrl` when one fits, and NEVER invent fake `https://...` URLs.',
    `- Set \`recommendedCheckpointCount\` to **${chkCount}** on each Segment${chkCount > 0 ? ` and provide 1–2 concrete \`sampleCheckpoints\` stems` : ' (`sampleCheckpoints: []`)'}.`,
    PRESENT_ENGLISH_TITLES_AND_REPORTS_RULE,
    langDirective,
    ...(samplesBlock ? [samplesBlock] : []),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 3: OUTPUT SCHEMA CONTRACT]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 1,',
    '  "mode": "input_empty",',
    '  "status": "awaiting_review",',
    '  "heading": "Phase 1: Present Storyboards",',
    `  "subtitle": ${JSON.stringify(partTitle)},`,
    `  "overview": "2–3 sentences in English summarizing the slide pacing, visual callouts, and checkpoint design across the segments of ${partTitle}.",`,
    '  "highlights": [',
    `    { "label": "Segment 1: <Segment Title>", "summary": "<N> teaching slides, ${chkCount} checkpoint questions." }`,
    '  ],',
    '  "nextActionPrompt": "Click any Segment Storyboard Card below to inspect its slides, image and interactive simulator suggestions, and checkpoints in Review Mode, or click Approve to generate its presentation in Phase 2."',
    '}',
    '</aura_message_bubble>',
    '<aura_present_phase1_segments>',
    '{',
    `  "partTitle": ${JSON.stringify(partTitle)},`,
    `  "chapterTitle": ${JSON.stringify(chapterTitle)},`,
    '  "segments": [',
    '    {',
    '      "id": "<Exact Aura_Segments.id>",',
    '      "segmentOrder": 1,',
    '      "title": "<Exact Outline Segment Title>",',
    '      "description": "2–3 sentences in English describing the instructional arc of this segment’s presentation.",',
    `      "recommendedCheckpointCount": ${chkCount},`,
    '      "slideBeats": [',
    '        { "slideNumber": 1, "title": "<Slide 1 Title>", "bulletSummary": ["<Point 1>", "<Point 2>"], "visualCue": "<Optional visual cue>" },',
    '        { "slideNumber": 2, "title": "<Slide 2 Title>", "bulletSummary": ["<Point 3>", "<Point 4>"] }',
    '      ],',
    '      "mediaPlan": [',
    '        { "kind": "image", "title": "<Suggested Image Title>", "gridLayout": "landscape", "imagePrompt": "<40 to 90 word image-generation prompt: subject, key elements, composition, style, colours, background, no embedded text, 10:7 landscape>", "referenceSpec": "<One sentence teaching purpose in English>" },',
    '        { "kind": "embed", "title": "<Suggested Interactive Simulator Title>", "embedPrompt": "<80 to 160 word self-contained single-file .html simulator build prompt: segment-only visual model, left/bottom interactive controls in a non-scrolling 100vw x 100vh layout with right-edge clearance, real-time visual cause-and-effect feedback + reset, no multi-segment tabs, no curriculum note sidebars, no quizzes>", "referenceSpec": "<One sentence teaching purpose in English>" }',
    '      ],',
    `      "sampleCheckpoints": ${chkCount > 0 ? '["<Concrete sample checkpoint question stem>"]' : '[]'},`,
    '      "summary": ["Concise 1-sentence English summary of this segment’s deck."],',
    '      "warnings": []',
    '    }',
    '  ]',
    '}',
    '</aura_present_phase1_segments>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 4: DYNAMIC SEGMENT SOURCE & TEACHER CONTEXT]',
    formatTopicSegmentsForPresent(status),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Instruction: "${context.userPrompt.trim()}"`] : []),
  ].join('\n');
}
