import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { normalizeQuestionBloomType, type QuestionBloomType } from '../../utils/questionSchema';
import { QuestionPreview } from './QuestionPreview';

type Status = 'loading' | 'ready' | 'no-content' | 'error';

type PreviewQuestion = {
  id: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl?: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
};

type Loaded = {
  questions: PreviewQuestion[];
  chapterTitle: string;
  unitTitle: string;
  subjectName: string;
  chapterId: string;
  demoTopicId?: string;
  timeLimitMins?: number;
};

const normalize = (raw: any[]): PreviewQuestion[] =>
  raw
    .map((q: any, i: number) => ({
      id: q.id ?? `q-${i + 1}`,
      type: normalizeQuestionBloomType(q.type),
      question: (q.question ?? '').trim(),
      imageUrl: q.imageUrl?.trim() || undefined,
      options: Array.isArray(q.options) ? q.options.map((o: any) => String(o ?? '').trim()) : [],
      correctAnswer: typeof q.correctAnswer === 'number' ? q.correctAnswer : 0,
      explanation: q.explanation?.trim() || undefined,
    }))
    .filter(q => q.question && q.options.filter(o => o).length >= 2);

/**
 * Public, login-free preview of authored questions. Rendered outside ProtectedRoute so shared
 * preview links are viewable by anyone. `source` selects which table/query to read from.
 */
export function QuestionPreviewPage({ source }: { source: 'quizbank' | 'practice' | 'quiz' }) {
  const params = useParams<{ chapterId?: string; quizId?: string }>();
  const key = source === 'quiz' ? params.quizId : params.chapterId;
  const [status, setStatus] = useState<Status>('loading');
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!key) { setStatus('error'); return; }
    let cancelled = false;

    (async () => {
      try {
        if (source === 'quiz') {
          const { data, error } = await supabase
            .from('Aura_Quizzes')
            .select('id, title, questions, duration, Subjects:Aura_Subjects(name)')
            .eq('id', key)
            .single();
          if (error || !data) { if (!cancelled) setStatus('error'); return; }
          const questions = normalize(Array.isArray(data.questions) ? data.questions : []);
          if (!cancelled) {
            if (!questions.length) { setStatus('no-content'); return; }
            setLoaded({
              questions,
              chapterTitle: (data as any).title || 'Quiz',
              unitTitle: '',
              subjectName: (data as any).Subjects?.name || '',
              chapterId: data.id,
              timeLimitMins: typeof (data as any).duration === 'number' && (data as any).duration > 0 ? (data as any).duration : undefined,
            });
            setStatus('ready');
          }
          return;
        }

        const table = source === 'quizbank' ? 'Aura_QuizBank' : 'Aura_Practice';
        const bankSelect = source === 'quizbank' ? 'questions' : 'questions, timelimit';
        const [chapterRes, bankRes, demoTopicRes, demoContentsByTopicRes, demoContentsByIdRes] = await Promise.all([
          supabase
            .from('Aura_Chapters')
            .select('title, Units:Aura_Units(title, Subjects:Aura_Subjects(name))')
            .eq('id', key)
            .maybeSingle(),
          supabase
            .from(table)
            .select(bankSelect)
            .eq('chapter_id', key)
            .maybeSingle(),
          source === 'practice'
            ? supabase
                .from('Aura_DemoTopics')
                .select('subject, grade, topic')
                .eq('id', key)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          source === 'practice'
            ? supabase
                .from('Aura_DemoContents')
                .select('practice')
                .eq('topic_id', key)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          source === 'practice'
            ? supabase
                .from('Aura_DemoContents')
                .select('topic_id, practice')
                .eq('id', key)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        if (!bankRes.data || !Array.isArray((bankRes.data as any).questions)) {
          if (source === 'practice') {
            const practiceObj =
              (demoContentsByTopicRes.data as any)?.practice ??
              (demoContentsByIdRes.data as any)?.practice;
            if (practiceObj && Array.isArray(practiceObj.questions)) {
              const demoQuestions = normalize(practiceObj.questions);
              if (cancelled) return;
              if (!demoQuestions.length) {
                setStatus('no-content');
                return;
              }
              const dt = demoTopicRes.data as any;
              setLoaded({
                questions: demoQuestions,
                chapterTitle: dt?.topic || 'Practice',
                unitTitle: dt?.grade || '',
                subjectName: dt?.subject || '',
                chapterId: key,
                demoTopicId: (demoContentsByIdRes.data as any)?.topic_id || key,
                timeLimitMins:
                  typeof practiceObj.durationMins === 'number'
                    ? practiceObj.durationMins
                    : undefined,
              });
              setStatus('ready');
              return;
            }
          }
          if (!cancelled) setStatus('no-content');
          return;
        }
        const questions = normalize((bankRes.data as any).questions);
        if (cancelled) return;
        if (!questions.length) { setStatus('no-content'); return; }

        const c = chapterRes.data as any;
        setLoaded({
          questions,
          chapterTitle: c?.title || (source === 'quizbank' ? 'Quiz' : 'Practice'),
          unitTitle: c?.Units?.title || '',
          subjectName: c?.Units?.Subjects?.name || '',
          chapterId: key,
          timeLimitMins: source === 'practice' && typeof (bankRes.data as any).timelimit === 'number'
            ? (bankRes.data as any).timelimit
            : undefined,
        });
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => { cancelled = true; };
  }, [key, source]);

  if (status === 'loading') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin mx-auto mb-3 text-indigo-500" size={32} />
          <p className="text-slate-500 text-sm font-medium">Loading preview…</p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="mx-auto mb-3 text-rose-400" size={36} />
          <p className="font-extrabold text-slate-800 text-lg">Preview not found</p>
          <p className="text-slate-500 text-sm mt-1">This preview link may be invalid or the content may have been removed.</p>
        </div>
      </div>
    );
  }

  if (status === 'no-content') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="mx-auto mb-3 text-amber-400" size={36} />
          <p className="font-extrabold text-slate-800 text-lg">No questions yet</p>
          <p className="text-slate-500 text-sm mt-1">There are no questions ready to preview here.</p>
        </div>
      </div>
    );
  }

  if (!loaded) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 overflow-y-auto">
      <QuestionPreview
        questions={loaded.questions}
        chapterTitle={loaded.chapterTitle}
        unitTitle={loaded.unitTitle}
        subjectName={loaded.subjectName}
        chapterId={loaded.chapterId}
        demoTopicId={loaded.demoTopicId}
        timeLimitMins={loaded.timeLimitMins}
      />
    </div>
  );
}
