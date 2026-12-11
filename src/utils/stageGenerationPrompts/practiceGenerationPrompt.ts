import { buildPracticeStep2EngineDirections } from '../practiceQuestionEngine';

export function buildPracticeGenerationPrompt(): string {
  return [
    'STAGE GENERATION CONTRACT: PRACTICE (Chapter Practice Question Bank)',
    buildPracticeStep2EngineDirections(),
  ].join('\n');
}
