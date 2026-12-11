import { projectId, publicAnonKey } from './supabase/info';
import { STUDENT } from '../types';

const BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-245303fc`;

// Types
export type ActivityType = 'VIDEO' | 'READING' | 'PRACTICE_QUIZ' | 'EXERCISE' | 'GENERAL';

// Network state: once a request fails with a transport error, suppress
// further noisy console output for the rest of the session.
let backendUnreachable = false;
const isTransportError = (e: unknown) =>
  e instanceof TypeError && /fetch/i.test(e.message);
const noteFailure = (label: string, e: unknown) => {
  if (isTransportError(e)) {
    if (!backendUnreachable) {
      backendUnreachable = true;
      console.warn(
        `[Progress] Backend unreachable — running in offline mode. ${label} (and subsequent calls) will be skipped silently.`,
      );
    }
    return;
  }
  console.error(label, e);
};

// Action: Log Activity
export const logActivity = async (_duration: number, _type: ActivityType) => {
  // Progress sync is disabled in the teacher-only app.
};

// Action: Save Score
export const saveScore = async (
  _chapterId: string,
  _chapterTitle: string,
  _unitTitle: string,
  _subjectName: string,
  _type: 'LEARN_PRACTICE' | 'EXERCISE',
  _score: number,
  _totalQuestions: number,
) => {
  // Progress sync is disabled in the teacher-only app.
};

// Analytics Helpers
export const getStats = async (_period: 'WEEKLY' | 'MONTHLY' | 'ALL_TIME' = 'WEEKLY') => {
  // Progress sync is disabled in the teacher-only app.
  return null;
};

// Check if a chapter is completed (90% or higher on practice questions)
export const isChapterCompleted = async (chapterId: string): Promise<boolean> => {
  if (backendUnreachable) return false;
  try {
    const stats = await getStats('ALL_TIME');
    if (!stats || !stats.recentScores) return false;
    
    // Find the best score for this chapter's LEARN_PRACTICE type
    const chapterScores = stats.recentScores.filter(
      (score: any) => score.chapterId === chapterId && score.type === 'LEARN_PRACTICE'
    );
    
    if (chapterScores.length === 0) return false;
    
    // Check if any attempt scored 90% or higher
    return chapterScores.some((score: any) => {
      const percentage = (score.score / score.totalQuestions) * 100;
      return percentage >= 90;
    });
  } catch (e) {
    noteFailure("Failed to check chapter completion", e);
    return false;
  }
};

// Get completion status for multiple chapters
export const getChaptersCompletionStatus = async (chapterIds: string[]): Promise<Record<string, boolean>> => {
  if (backendUnreachable) return {};
  try {
    const stats = await getStats('ALL_TIME');
    if (!stats || !stats.recentScores) return {};
    
    const completionStatus: Record<string, boolean> = {};
    
    chapterIds.forEach(chapterId => {
      const chapterScores = stats.recentScores.filter(
        (score: any) => score.chapterId === chapterId && score.type === 'LEARN_PRACTICE'
      );
      
      completionStatus[chapterId] = chapterScores.some((score: any) => {
        const percentage = (score.score / score.totalQuestions) * 100;
        return percentage >= 90;
      });
    });
    
    return completionStatus;
  } catch (e) {
    noteFailure("Failed to get chapters completion status", e);
    return {};
  }
};