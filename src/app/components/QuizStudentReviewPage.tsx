import React, { useMemo } from 'react';
import { useParams } from 'react-router';
import { motion } from 'motion/react';
import { Check, X, ImageOff, FileQuestion, User } from 'lucide-react';
import { SUBJECTS } from '../types';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { renderQuestionText } from '../utils/questionText';
import { QuestionImage } from './QuestionImage';

const ROSTER = [
  { id: 's1', name: 'Ama Boateng' },
  { id: 's2', name: 'Kojo Mensah' },
  { id: 's3', name: 'Akosua Owusu' },
  { id: 's4', name: 'Yaw Asante' },
  { id: 's5', name: 'Adwoa Sarpong' },
  { id: 's6', name: 'Kwame Acheampong' },
  { id: 's7', name: 'Efua Darko' },
  { id: 's8', name: 'Kofi Annan' },
  { id: 's9', name: 'Esi Nyarko' },
  { id: 's10', name: 'Nana Adjei' },
];

const initials = (name: string) =>
  name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

const seededScore = (seed: string): number => 45 + (hash(seed) % 56);

// Pick a student answer such that overall correctness ~= target score%
const seededAnswer = (seed: string, correct: number, optionsLen: number, targetPct: number): number => {
  const roll = hash(seed) % 100;
  if (roll < targetPct) return correct;
  // wrong: pick a stable non-correct option
  const offset = 1 + (hash(seed + 'w') % Math.max(1, optionsLen - 1));
  return (correct + offset) % optionsLen;
};

export const QuizStudentReviewPage: React.FC = () => {
  const { subjectId, quizId, studentId } = useParams<{
    subjectId: string;
    quizId: string;
    studentId: string;
  }>();

  useWalkthrough(WALKTHROUGHS.quizReview);

  const subject = SUBJECTS.find(s => s.id === subjectId);
  const quiz = subject?.quizzes?.find(q => q.id === quizId);
  const student = ROSTER.find(s => s.id === studentId);

  const targetPct = useMemo(
    () => (quizId && student ? seededScore(`${quizId}-${student.name}`) : 0),
    [quizId, student]
  );

  const answers = useMemo(() => {
    if (!quiz || !student) return [] as number[];
    return quiz.questions.map((q, i) =>
      seededAnswer(`${quizId}-${student.name}-${i}`, q.correctAnswer, q.options.length, targetPct)
    );
  }, [quiz, student, quizId, targetPct]);

  if (!subject || !quiz || !student) {
    return <div className="p-8 text-center text-slate-500">Review not found</div>;
  }

  const correctCount = answers.reduce(
    (acc, a, i) => acc + (a === quiz.questions[i].correctAnswer ? 1 : 0),
    0
  );
  const total = quiz.questions.length;
  const pct = total ? Math.round((correctCount / total) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-5"
      >
        {/* Header */}
        <div data-tour="review-header" className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 rounded-bl-[5rem] pointer-events-none" />
          <div className="relative p-6 md:p-8 flex items-start gap-4">
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-base font-bold flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0">
              {initials(student.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600 mb-1 flex items-center gap-1.5">
                <User size={12} strokeWidth={2.5} /> Student Review
              </p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                {student.name}
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                {quiz.title} · <span className="font-bold text-slate-700">{correctCount}/{total}</span> correct · <span className="font-bold text-emerald-600">{pct}%</span>
              </p>
            </div>
          </div>
        </div>

        {total === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-10 text-center">
            <FileQuestion size={32} className="text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500 font-medium">No questions to review.</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {quiz.questions.map((q, qIdx) => {
              const chosen = answers[qIdx];
              const isCorrect = chosen === q.correctAnswer;
              return (
                <motion.li
                  key={q.id}
                  data-tour={qIdx === 0 ? 'review-question' : undefined}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: qIdx * 0.03 }}
                  className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 md:p-6"
                >
                  <div className="flex items-start gap-3 mb-4">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-extrabold ${
                      isCorrect ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-100'
                    }`}>
                      {qIdx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm md:text-base font-bold text-slate-800 leading-snug whitespace-pre-wrap">
                        {renderQuestionText(q.question)}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${
                      isCorrect ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
                    }`}>
                      {isCorrect ? 'Correct' : 'Wrong'}
                    </span>
                  </div>

                  {q.imageUrl && (
                    <div className="mb-4">
                      <QuestionImage
                        imageUrl={q.imageUrl}
                        question={renderQuestionText(q.question)}
                        boxClassName="rounded-2xl bg-slate-50 ring-1 ring-slate-100 p-3"
                        imgClassName="w-full max-h-64 object-contain"
                      />
                    </div>
                  )}

                  <ul className="space-y-2">
                    {q.options.map((opt, oIdx) => {
                      const isChosen = oIdx === chosen;
                      const isAnswer = oIdx === q.correctAnswer;
                      let cls = 'border-slate-100 bg-white text-slate-700';
                      if (isAnswer) cls = 'border-emerald-200 bg-emerald-50 text-emerald-800';
                      if (isChosen && !isAnswer) cls = 'border-rose-200 bg-rose-50 text-rose-800';
                      return (
                        <li
                          key={oIdx}
                          className={`flex items-center gap-3 px-4 py-3 rounded-2xl border-2 ${cls}`}
                        >
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-extrabold flex-shrink-0 ${
                            isAnswer ? 'bg-emerald-500 text-white' :
                            isChosen ? 'bg-rose-500 text-white' :
                            'bg-slate-100 text-slate-500'
                          }`}>
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span className="flex-1 text-sm font-medium">{renderQuestionText(opt)}</span>
                          {isChosen && (
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/80 text-slate-700 ring-1 ring-slate-200">
                              Selected
                            </span>
                          )}
                          {isAnswer && (
                            <Check size={16} className="text-emerald-600" strokeWidth={3} />
                          )}
                          {isChosen && !isAnswer && (
                            <X size={16} className="text-rose-600" strokeWidth={3} />
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {q.explanation && (
                    <div className="mt-4 px-4 py-3 rounded-2xl bg-indigo-50/60 ring-1 ring-indigo-100 text-xs text-indigo-600 leading-relaxed">
                      <span className="font-extrabold uppercase tracking-wider text-[10px] text-indigo-600 mr-1">Explanation:</span>
                      {renderQuestionText(q.explanation)}
                    </div>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </motion.div>
    </div>
  );
};
