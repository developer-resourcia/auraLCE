import { buildQuizStep2EngineDirections } from '../quizQuestionEngine';

export function buildQuizGenerationPrompt(): string {
  return [
    'STAGE GENERATION CONTRACT: QUIZ (Chapter Assessment & Quiz Bank)',
    buildQuizStep2EngineDirections(),
  ].join('\n');
}
