import type { QuestionBloomType } from '../utils/questionSchema';

export type { QuestionBloomType };

export interface Annotation {
  x: number;
  y: number;
  label: string;
  title: string;
  comment: string;
}

export interface Question {
  id: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl?: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
}

export type SectionStep =
  | {
      type: 'VIDEO';
      stepKey?: string;
      title?: string;
      videoUrl?: string;
      videoLocalPath?: string;
      questions?: Question[];
    }
  | {
      type: 'READ';
      stepKey?: string;
      title?: string;
      pdfUrl?: string;
      pdfLocalPath?: string;
      imageUrl?: string;
      content?: string;
      annotations?: Annotation[];
      questions?: Question[];
    }
  | {
      type: 'PRACTICE';
      stepKey?: string;
      title?: string;
      questions: Question[];
    };

export interface Section {
  id: string;
  title: string;
  description?: string;
  maxDurationMins?: number;
  steps?: SectionStep[];
  videoUrl?: string;
  videoLocalPath?: string;
  pdfUrl?: string;
  pdfLocalPath?: string;
  readContent?: string;
  practiceQuestions: Question[];
}

export interface ResourceDoc {
  id: string;
  title: string;
  url: string;
  type?: 'COURSEBOOK' | 'TEXTBOOK' | 'SLIDES';
  description?: string;
  addedAt?: string;
}

export interface Chapter {
  id: string;
  title: string;
  description?: string;
  objectives?: string[];
  prerequisites?: string[];
  resources?: ResourceDoc[];
  videoUrl: string;
  videoLocalPath?: string;
  pdfUrl?: string;
  pdfLocalPath?: string;
  slideContent: string[];
  practiceQuestions: Question[];
  exerciseQuestions: Question[];
  isLocked: boolean;
  sections?: Section[];
  publishStatus?: 'published' | 'unpublished' | 'scheduled';
  scheduledPublishAt?: string;
}

export interface Unit {
  id: string;
  title: string;
  chapters: Chapter[];
  isLocked: boolean;
}

export interface Quiz {
  id: string;
  title: string;
  topic?: string;
  startAt: string;
  deadlineAt: string;
  questions: Question[];
}

export interface Subject {
  id: string;
  name: string;
  image: string;
  color: string;
  icon: string;
  units: Unit[];
  isLocked: boolean;
  quizzes?: Quiz[];
}

export const STUDENT = {
  name: '',
  grade: 3,
  weeklyGoalHours: 4,
  profilePicUrl: '',
  profilePicLocalPath: undefined as string | undefined,
};

export const SUBJECTS: Subject[] = [];
