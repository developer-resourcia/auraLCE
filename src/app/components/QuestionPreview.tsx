import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router';
import { Unit, Chapter, Question, Subject, SUBJECTS } from '../types';
import { ChevronLeft, ChevronRight, Clock, Flag, CheckCircle, AlertCircle, HelpCircle, X, CheckSquare, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { saveScore } from '../utils/progressStore';
import { recordDemoPracticeScore, type DemoTypeBreakdown } from '../../utils/demoStore';
import { renderQuestionText } from '../utils/questionText';
import { QuestionImage } from './QuestionImage';

// Render question/option/explanation text with {bold} segments and LaTeX math.
const renderWithBold = (text: string): React.ReactNode => renderQuestionText(text);

interface QuestionPreviewProps {
  /** When provided, preview these questions directly (in-memory, from an authoring page). */
  questions?: Question[];
  chapterTitle?: string;
  unitTitle?: string;
  subjectName?: string;
  chapterId?: string;
  /** Provided only when previewing a Demo practice topic so scores save to Aura_DemoContents.scores. */
  demoTopicId?: string;
  timeLimitMins?: number;
  onExit?: () => void;
}

export const QuestionPreview: React.FC<QuestionPreviewProps> = (props) => {
  const params = useParams<{ subjectId: string; unitId: string; chapterId: string }>();

  // In-memory preview mode: questions handed straight from the authoring page.
  const isPreview = Array.isArray(props.questions);

  // Fallback lookup from the static catalog (used only when no questions prop is given).
  const subject = SUBJECTS.find(s => s.id === params.subjectId);
  const unit = subject?.units.find(u => u.id === params.unitId);
  const chapter = unit?.chapters.find(c => c.id === params.chapterId);

  const initialSeconds = props.timeLimitMins ? props.timeLimitMins * 60 : 1500;
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timeLeft, setTimeLeft] = useState(initialSeconds);
  const [isFinished, setIsFinished] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const attemptStartedAtRef = useRef<string>(new Date().toISOString());
  const startLoggedRef = useRef<string | null>(null);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const buildBreakdownByType = (
    questionList: Question[],
    currentAnswers: Record<string, number>,
  ): Record<string, DemoTypeBreakdown> => {
    const breakdown: Record<string, DemoTypeBreakdown> = {};
    for (const q of questionList) {
      const key = q.type || 'Unspecified';
      const prev = breakdown[key] ?? { correct: 0, total: 0, percentage: 0 };
      const isCorrect = currentAnswers[q.id] === q.correctAnswer;
      const nextCorrect = prev.correct + (isCorrect ? 1 : 0);
      const nextTotal = prev.total + 1;
      breakdown[key] = {
        correct: nextCorrect,
        total: nextTotal,
        percentage: Math.round((nextCorrect / nextTotal) * 100),
      };
    }
    return breakdown;
  };

  const restart = () => {
    const newStart = new Date().toISOString();
    attemptStartedAtRef.current = newStart;
    setIsFinished(false);
    setReviewing(false);
    setAnswers({});
    setCurrentQuestionIdx(0);
    setTimeLeft(initialSeconds);
    setFlagged({});
    if (props.demoTopicId && questions.length > 0) {
      void recordDemoPracticeScore(props.demoTopicId, {
        type: 'practice',
        status: 'started',
        score: 0,
        total: questions.length,
        percentage: 0,
        timeTakenSeconds: 0,
        timeTakenFormatted: '0:00',
        breakdownByType: buildBreakdownByType(questions, {}),
        startedAt: newStart,
        timestamp: newStart,
      });
    }
  };

  const questions = isPreview ? props.questions! : (chapter?.exerciseQuestions ?? []);
  const currentQuestion = questions[currentQuestionIdx];

  // Log initial start timestamp to Aura_DemoContents.scores when Demo practice preview opens
  useEffect(() => {
    if (!props.demoTopicId || questions.length === 0) return;
    const startKey = `${props.demoTopicId}::${attemptStartedAtRef.current}`;
    if (startLoggedRef.current === startKey) return;
    startLoggedRef.current = startKey;
    const nowIso = attemptStartedAtRef.current;
    void recordDemoPracticeScore(props.demoTopicId, {
      type: 'practice',
      status: 'started',
      score: 0,
      total: questions.length,
      percentage: 0,
      timeTakenSeconds: 0,
      timeTakenFormatted: '0:00',
      breakdownByType: buildBreakdownByType(questions, {}),
      startedAt: nowIso,
      timestamp: nowIso,
    });
  }, [props.demoTopicId, questions.length]);

  const chapterTitle = props.chapterTitle ?? chapter?.title ?? '';
  const unitTitle = props.unitTitle ?? unit?.title ?? '';
  const subjectName = props.subjectName ?? subject?.name ?? '';
  const previewChapterId = props.chapterId ?? chapter?.id ?? '';

  // Allow the host overlay to close the preview with Escape.
  useEffect(() => {
    if (!props.onExit) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onExit!(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props.onExit]);

  // Extract unit number
  const unitNumber = unitTitle.match(/Unit\s+(\d+)/i)?.[1] || '1';

  // In overlay/preview mode there is no global navbar, so stick to the very top
  // and use the full viewport height (the route version sits under a 5rem navbar).
  // In overlay/preview mode a slim top bar (h-14) holds the back button, so
  // sticky panes sit just below it. The route version sits under a 5rem navbar.
  const stickyTop = isPreview ? 'top-0' : 'top-20';
  const sidebarHeight = isPreview ? 'h-screen' : 'h-[calc(100vh-5rem)]';

  // Theme for Practice
  const theme = {
    gradient: 'from-emerald-500 to-teal-600',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
  };

  useEffect(() => {
    if (isFinished) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          finishQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isFinished]);

  const finishQuiz = () => {
    setIsFinished(true);
    // Calculate score
    const score = questions.reduce((acc, q) => {
      return acc + (answers[q.id] === q.correctAnswer ? 1 : 0);
    }, 0);
    if (props.demoTopicId) {
      const timeTakenSeconds = Math.max(0, initialSeconds - timeLeft);
      const breakdownByType = buildBreakdownByType(questions, answers);
      const nowIso = new Date().toISOString();

      void recordDemoPracticeScore(props.demoTopicId, {
        type: 'practice',
        status: 'completed',
        score,
        total: questions.length,
        percentage: Math.round((score / questions.length) * 100),
        timeTakenSeconds,
        timeTakenFormatted: formatTime(timeTakenSeconds),
        breakdownByType,
        startedAt: attemptStartedAtRef.current,
        completedAt: nowIso,
        timestamp: nowIso,
      });
    }

    // Skip persisting scores while previewing in-memory authoring content.
    if (!isPreview) {
      saveScore(
        previewChapterId,
        chapterTitle,
        unitTitle,
        subjectName,
        'EXERCISE',
        score,
        questions.length
      );
    }
  };

  const handleSelect = (optIndex: number) => {
    if (isFinished) return;
    const nextAnswers = { ...answers, [currentQuestion.id]: optIndex };
    setAnswers(nextAnswers);
    if (props.demoTopicId && questions.length > 0) {
      const partialScore = questions.reduce(
        (acc, q) => acc + (nextAnswers[q.id] === q.correctAnswer ? 1 : 0),
        0,
      );
      const timeTakenSeconds = Math.max(0, initialSeconds - timeLeft);
      const nowIso = new Date().toISOString();
      void recordDemoPracticeScore(props.demoTopicId, {
        type: 'practice',
        status: 'in_progress',
        score: partialScore,
        total: questions.length,
        percentage: Math.round((partialScore / questions.length) * 100),
        timeTakenSeconds,
        timeTakenFormatted: formatTime(timeTakenSeconds),
        breakdownByType: buildBreakdownByType(questions, nextAnswers),
        startedAt: attemptStartedAtRef.current,
        timestamp: nowIso,
      });
    }
  };

  const toggleFlag = () => {
    setFlagged(prev => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id]
    }));
  };

  const score = questions.reduce((acc, q) => {
    return acc + (answers[q.id] === q.correctAnswer ? 1 : 0);
  }, 0);

  const percentage = Math.round((score / questions.length) * 100);
  const timeTakenSeconds = Math.max(0, initialSeconds - timeLeft);
  const breakdownEntries = Object.entries(
    questions.reduce<Record<string, { correct: number; total: number }>>((acc, q) => {
      const key = q.type || 'Unspecified';
      const entry = acc[key] ?? { correct: 0, total: 0 };
      entry.total += 1;
      if (answers[q.id] === q.correctAnswer) entry.correct += 1;
      acc[key] = entry;
      return acc;
    }, {}),
  );

  if (questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
        <div className="bg-white p-12 rounded-3xl shadow-xl text-center max-w-lg">
          <HelpCircle size={64} className="text-slate-300 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-slate-800 mb-2">No Questions Ready</h2>
          <p className="text-slate-500 mb-8">It seems this chapter doesn't have practice questions yet.</p>
        </div>
      </div>
    );
  }

  if (isFinished && !reviewing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white rounded-[2rem] shadow-2xl p-8 md:p-12 max-w-xl w-full text-center border border-slate-100"
        >
          <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6 ${percentage >= 70 ? 'bg-emerald-100' : 'bg-amber-100'}`}>
            {percentage >= 70 ? (
               <CheckCircle size={48} className="text-emerald-600" />
            ) : (
               <AlertCircle size={48} className="text-amber-600" />
            )}
          </div>

          <h2 className="text-3xl font-extrabold text-slate-900 mb-2">
            {percentage >= 70 ? 'Excellent Work!' : 'Good Effort!'}
          </h2>
          <p className="text-slate-500 mb-8">You scored <span className="font-bold text-slate-700">{percentage}%</span> on <br/>{chapterTitle}</p>

          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="bg-slate-50 p-3 rounded-xl">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Correct</p>
              <p className="text-2xl font-black text-slate-800">{score}/{questions.length}</p>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Time</p>
              <p className="text-2xl font-black text-slate-800">{formatTime(timeTakenSeconds)}</p>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Avg</p>
              <p className="text-2xl font-black text-slate-800">-</p>
            </div>
          </div>

          {props.demoTopicId && breakdownEntries.length > 0 && (
            <div className="mb-8 text-left bg-slate-50 rounded-2xl p-4 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                Breakdown by Type
              </p>
              <div className="space-y-2">
                {breakdownEntries.map(([typeLabel, stats]) => {
                  const pct = Math.round((stats.correct / stats.total) * 100);
                  return (
                    <div
                      key={typeLabel}
                      className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700"
                    >
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 uppercase tracking-wider text-[10px]">
                        {typeLabel}
                      </span>
                      <span className="text-slate-800">
                        {stats.correct}/{stats.total} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() => { setReviewing(true); setCurrentQuestionIdx(0); }}
              className="flex-1 bg-white border-2 border-indigo-200 text-indigo-700 px-6 py-3 rounded-xl font-bold hover:bg-indigo-50 hover:-translate-y-0.5 transition-all"
            >
              Review Answers
            </button>
            <button
              onClick={restart}
              className="flex-1 bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all"
            >
              Retry Quiz
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Helper to render question grid
  const renderQuestionGrid = () => (
    <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-4 gap-2" id="practice-question-map">
      {questions.map((q, idx) => {
        const isAnswered = answers[q.id] !== undefined;
        const isCurrent = idx === currentQuestionIdx;
        const isFlagged = flagged[q.id];

        const isRight = reviewing && answers[q.id] === q.correctAnswer;
        const isWrong = reviewing && isAnswered && answers[q.id] !== q.correctAnswer;

        let classes = "aspect-square rounded-lg text-xs font-bold flex items-center justify-center relative transition-all ";

        if (isCurrent) {
          classes += "bg-indigo-600 text-white shadow-md shadow-indigo-200 scale-105 z-10 ";
        } else if (isRight) {
          classes += "bg-emerald-500 text-white ";
        } else if (isWrong) {
          classes += "bg-rose-500 text-white ";
        } else if (isAnswered) {
          classes += "bg-slate-800 text-white ";
        } else {
          classes += "bg-slate-100 text-slate-500 hover:bg-slate-200 ";
        }

        return (
          <button
            key={q.id}
            onClick={() => {
              setCurrentQuestionIdx(idx);
            }}
            className={classes}
          >
            {idx + 1}
            {isFlagged && (
              <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-white shadow-sm"></div>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top bar with back button (preview overlay only) */}
      {isPreview && props.onExit && (
        <div className="sticky top-0 z-50 h-14 bg-white/90 backdrop-blur-xl border-b border-slate-200 flex items-center px-3 md:px-4 shadow-sm flex-shrink-0">
          <button
            type="button"
            onClick={() => props.onExit!()}
            aria-label="Back"
            title="Back"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all"
          >
            <ChevronLeft size={22} strokeWidth={2.5} />
          </button>
        </div>
      )}

      <div className="flex flex-col md:flex-row flex-1 min-h-0">
      {/* Sidebar Navigation (Desktop Only) */}
      <div className={`w-64 bg-white border-r border-slate-200 hidden md:flex flex-col shrink-0 sticky ${stickyTop} ${sidebarHeight} z-30`}>
        <div className="p-5 border-b border-slate-100">
           <div className="flex items-center gap-3">
             <div className="bg-indigo-50 p-2 rounded-lg text-indigo-600">
                <Clock size={18} />
             </div>
             <div>
               <p className="text-[10px] font-bold text-slate-400 uppercase">Time Left</p>
               {/* Desktop Timer: Increased size */}
               <p className={`text-lg md:text-2xl font-mono font-bold ${timeLeft < 60 ? 'text-rose-500 animate-pulse' : 'text-slate-800'}`}>
                 {formatTime(timeLeft)}
               </p>
             </div>
           </div>
        </div>

        <div className="flex-1 p-5 overflow-y-auto">
          {/* Sidebar Map Title: Increased size */}
          <p className="text-lg md:text-2xl font-bold text-slate-400 uppercase tracking-wider mb-3">Question Map</p>
          {renderQuestionGrid()}
        </div>

        <div className="p-5 border-t border-slate-100 bg-slate-50/50">
          {reviewing ? (
            <button
              onClick={restart}
              className="w-full py-3 bg-indigo-600 border border-indigo-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:border-indigo-700 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
            >
              <RotateCcw size={18} /> Retry
            </button>
          ) : (
            <button
              onClick={finishQuiz}
              disabled={answers[questions[questions.length - 1].id] === undefined}
              className="w-full py-3 bg-emerald-600 border border-emerald-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-200 hover:bg-emerald-700 hover:border-emerald-700 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0"
            >
              <CheckCircle size={18} /> Submit
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col relative bg-slate-50/50 min-w-0">
        {/* Header */}
        <div className={`bg-white/80 backdrop-blur-xl border-b border-slate-200 sticky ${stickyTop} z-40 px-4 md:px-6 py-4 flex justify-between items-center shadow-sm`}>
           <div className="flex items-center gap-5 md:gap-6 w-full md:w-auto">
             {/* Unit Icon Block */}
             <div className={`w-10 h-10 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${theme.gradient} shadow-lg shadow-emerald-100 flex items-center justify-center text-white flex-shrink-0 transform -rotate-3`}>
               <span className="text-lg md:text-2xl font-black">{unitNumber}</span>
             </div>

             <div className="flex-1 min-w-0">
               {/* Unit Label: Increased size */}
               <p className={`text-lg md:text-2xl font-bold uppercase tracking-wider mb-0.5 ${theme.color}`}>
                 UNIT {unitNumber}
               </p>
               {/* Chapter Title: Increased size */}
               <h1 className="text-lg md:text-2xl font-extrabold text-slate-900 tracking-tight leading-none mb-0.5 truncate pr-2">
                 {chapterTitle}
               </h1>
             </div>
           </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 px-4 md:px-12 py-6 flex flex-col">
          <div className="max-w-4xl mx-auto w-full flex flex-col md:pt-8">

            {/* Mobile Question Selector (Visible only on mobile) */}
            <div className="md:hidden mb-8 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
               {/* Mobile Map Title: Increased size */}
               <p className="text-lg md:text-2xl font-bold text-slate-400 uppercase tracking-wider mb-3">Question Map</p>
               {renderQuestionGrid()}
            </div>

            {/* Question Info Row: Count, Timer, Flag */}
            <div className="flex justify-between items-center mb-6">
              {/* Question Counter: Increased size */}
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-slate-500 text-lg md:text-2xl font-bold tracking-wide" id="practice-timer-container">
                  Question <span className="text-slate-900 text-lg md:text-2xl">{currentQuestionIdx + 1}</span> <span className="text-slate-400 font-normal">/ {questions.length}</span>
                </span>
                {currentQuestion.type && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold uppercase tracking-wider border border-indigo-100">
                    {currentQuestion.type}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                 {/* Mobile Timer Display: Increased size */}
                 <div className={`md:hidden font-mono text-lg md:text-2xl font-bold px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${timeLeft < 60 ? 'bg-rose-50 text-rose-600 border-rose-200 animate-pulse' : 'bg-white text-slate-700 border-slate-200'}`}>
                   <Clock size={16} />
                   {formatTime(timeLeft)}
                 </div>

                 <button
                  onClick={toggleFlag}
                  className={`flex items-center gap-1.5 text-xs font-bold transition-all px-3 py-1.5 rounded-full border ${
                    flagged[currentQuestion.id]
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-transparent border-transparent text-slate-400 hover:bg-white hover:border-slate-200'
                  }`}
                >
                  <Flag size={14} fill={flagged[currentQuestion.id] ? "currentColor" : "none"} />
                  {/* Hide text on mobile to save space if needed, or keep it */}
                  <span className="hidden xs:inline">{flagged[currentQuestion.id] ? 'Flagged' : 'Flag'}</span>
                </button>
              </div>
            </div>

            {/* The Question Text */}
            <motion.h3
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-lg md:text-2xl font-bold text-slate-800 mb-6 md:mb-8 leading-snug"
            >
              {renderWithBold(currentQuestion.question)}
            </motion.h3>

            {/* Question image */}
            {currentQuestion.imageUrl && (
              <div className="mb-6">
                <QuestionImage
                  imageUrl={currentQuestion.imageUrl}
                  question={renderWithBold(currentQuestion.question)}
                  eyebrow={`Question ${currentQuestionIdx + 1}`}
                  resetKey={`${currentQuestion.id}-${reviewing}`}
                />
              </div>
            )}

            {/* Options */}
            <div className="grid grid-cols-1 gap-3 mb-8">
              {currentQuestion.options.map((opt, optIdx) => {
                const isPicked = answers[currentQuestion.id] === optIdx;
                const isCorrect = optIdx === currentQuestion.correctAnswer;

                let btnClass = 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50 text-slate-700';
                let circleClass = 'border-slate-300 bg-slate-50 text-slate-500 group-hover:border-indigo-300';
                if (reviewing) {
                  if (isCorrect) {
                    btnClass = 'bg-emerald-50 border-emerald-400 text-emerald-800';
                    circleClass = 'border-emerald-400 bg-emerald-100 text-emerald-700';
                  } else if (isPicked) {
                    btnClass = 'bg-rose-50 border-rose-400 text-rose-800';
                    circleClass = 'border-rose-400 bg-rose-100 text-rose-700';
                  } else {
                    btnClass = 'bg-white border-slate-200 text-slate-600';
                    circleClass = 'border-slate-300 bg-slate-50 text-slate-400';
                  }
                } else if (isPicked) {
                  btnClass = 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-200/50';
                  circleClass = 'border-white/30 bg-white/20 text-white';
                }

                return (
                <button
                  key={optIdx}
                  onClick={() => handleSelect(optIdx)}
                  disabled={reviewing}
                  className={`w-full text-left p-4 rounded-xl border transition-all font-medium flex items-center gap-4 group relative overflow-hidden active:scale-[0.99] touch-manipulation disabled:cursor-default ${btnClass}`}
                >
                  <div className={`w-8 h-8 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${circleClass}`}>
                    <span className="text-xs font-bold">{String.fromCharCode(65 + optIdx)}</span>
                  </div>
                  <span className="text-base leading-snug">{renderWithBold(opt)}</span>

                  {reviewing && isPicked && (
                    <span className="ml-auto flex-shrink-0 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                      You chose this
                    </span>
                  )}
                  {reviewing && isCorrect && !isPicked && (
                    <CheckCircle size={20} className="ml-auto flex-shrink-0 text-emerald-600" />
                  )}
                  {!reviewing && isPicked && (
                    <motion.div layoutId="check" className="ml-auto">
                      <CheckCircle size={20} className="text-white" />
                    </motion.div>
                  )}
                </button>
                );
              })}
            </div>

            {/* Explanation (review mode) */}
            {reviewing && currentQuestion.explanation && (
              <div className="mb-8 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-500 mb-1">Explanation</p>
                <p className="text-sm text-slate-700 leading-relaxed">{renderWithBold(currentQuestion.explanation)}</p>
              </div>
            )}

            {/* Navigation Footer */}
            <div className="flex justify-between items-center mt-auto pt-6 border-t border-slate-200/50 pb-6">
              <button
                onClick={() => setCurrentQuestionIdx(Math.max(0, currentQuestionIdx - 1))}
                disabled={currentQuestionIdx === 0}
                className="px-5 py-3 md:px-6 md:py-2.5 rounded-xl font-bold text-slate-500 hover:bg-white hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition-all flex items-center gap-2 text-sm bg-white/50 md:bg-transparent"
              >
                <ChevronLeft size={18} /> <span className="inline">Previous</span>
              </button>

              <button
                onClick={() => setCurrentQuestionIdx(Math.min(questions.length - 1, currentQuestionIdx + 1))}
                disabled={currentQuestionIdx === questions.length - 1 || answers[currentQuestion.id] === undefined}
                className="px-8 py-3 md:px-8 md:py-2.5 rounded-xl font-bold bg-slate-900 text-white hover:bg-slate-800 shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-30 disabled:shadow-none disabled:translate-y-0 transition-all flex items-center gap-2 text-sm"
              >
                Next <ChevronRight size={18} />
              </button>
            </div>

            {/* Mobile Finish / Retry Button */}
            <div className="md:hidden pt-8 pb-12">
               <button
                onClick={reviewing ? restart : finishQuiz}
                disabled={!reviewing && answers[questions[questions.length - 1].id] === undefined}
                className={`w-full py-4 border text-white font-bold rounded-xl shadow-lg hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0 ${
                  reviewing
                    ? 'bg-indigo-600 border-indigo-600 shadow-indigo-200 hover:bg-indigo-700'
                    : 'bg-emerald-600 border-emerald-600 shadow-emerald-200 hover:bg-emerald-700'
                }`}
              >
                {reviewing ? <RotateCcw size={18} /> : <CheckCircle size={18} />} {reviewing ? 'Retry' : 'Submit'}
              </button>
            </div>

          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
