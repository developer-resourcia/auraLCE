import React from 'react';

type SkeletonProps = {
  className?: string;
  rounded?: string;
};

export const Skeleton: React.FC<SkeletonProps> = ({ className = '', rounded = 'rounded-xl' }) => (
  <div
    className={`relative overflow-hidden bg-slate-200/70 ${rounded} ${className}`}
    aria-hidden="true"
  >
    <div
      className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent"
    />
  </div>
);

export const SkeletonText: React.FC<{ className?: string; widths?: string[] }> = ({
  className = '',
  widths = ['w-3/4', 'w-1/2'],
}) => (
  <div className={`flex flex-col gap-2 ${className}`}>
    {widths.map((w, i) => (
      <Skeleton key={i} className={`h-3.5 ${w}`} rounded="rounded-full" />
    ))}
  </div>
);

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`bg-white rounded-[2rem] p-6 md:p-8 border border-slate-100 shadow-sm ${className}`}>
    <div className="flex items-start gap-5">
      <Skeleton className="w-14 h-14 md:w-16 md:h-16" rounded="rounded-2xl" />
      <div className="flex-1 space-y-3 pt-1">
        <Skeleton className="h-3 w-20" rounded="rounded-full" />
        <Skeleton className="h-5 w-2/3" rounded="rounded-full" />
        <Skeleton className="h-3 w-full" rounded="rounded-full" />
      </div>
    </div>
  </div>
);

export const SkeletonRow: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-100 ${className}`}>
    <Skeleton className="w-11 h-11" rounded="rounded-xl" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-3.5 w-1/2" rounded="rounded-full" />
      <Skeleton className="h-3 w-1/3" rounded="rounded-full" />
    </div>
  </div>
);

export const SkeletonHeader: React.FC = () => (
  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 md:mb-12">
    <div className="flex items-center gap-4 md:gap-6">
      <Skeleton className="w-16 h-16 md:w-20 md:h-20" rounded="rounded-2xl md:rounded-3xl" />
      <div className="space-y-2.5">
        <Skeleton className="h-7 md:h-9 w-44" rounded="rounded-full" />
        <Skeleton className="h-4 w-32" rounded="rounded-full" />
      </div>
    </div>
    <Skeleton className="w-full md:w-72 h-20" rounded="rounded-2xl" />
  </div>
);

export const SkeletonUnitCard: React.FC<{ chaptersCount?: number }> = ({ chaptersCount = 3 }) => (
  <div className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden">
    {/* Unit Header */}
    <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6">
      <Skeleton className="w-12 h-12 md:w-14 md:h-14" rounded="rounded-2xl" />
      <div className="flex-1 space-y-2 pt-1">
        <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
        <Skeleton className="h-4 md:h-5 w-48" rounded="rounded-full" />
        <Skeleton className="h-3 w-24" rounded="rounded-full" />
      </div>
    </div>
    {/* Chapters List */}
    <div className="px-4 md:px-6 py-4 space-y-2">
      {Array.from({ length: chaptersCount }).map((_, i) => (
        <div key={i} className="flex items-start gap-4 p-3 md:p-4 rounded-xl bg-white/50">
          <Skeleton className="w-8 h-8 md:w-9 md:h-9" rounded="rounded-lg" />
          <div className="flex-1 space-y-2 pt-1">
            <Skeleton className="h-3.5 md:h-4 w-3/4" rounded="rounded-full" />
            <Skeleton className="h-2.5 w-1/3" rounded="rounded-full" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const SkeletonAuthoringEmptyContent: React.FC = () => (
  <div className="relative text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden">
    <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_center,theme(colors.slate.200)_0.5px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
    <div className="relative flex flex-col items-center">
      <Skeleton className="w-20 h-20 mx-auto mb-4" rounded="rounded-3xl" />
      <Skeleton className="h-5 w-56 mx-auto" rounded="rounded-full" />
      <div className="mt-2.5 mb-5 max-w-xs mx-auto space-y-2 w-full">
        <Skeleton className="h-3 w-full" rounded="rounded-full" />
        <Skeleton className="h-3 w-3/4 mx-auto" rounded="rounded-full" />
      </div>
      <Skeleton className="h-11 w-44 mx-auto" rounded="rounded-2xl" />
    </div>
  </div>
);

export const SkeletonAuthoringEmpty: React.FC = () => (
  <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">
      <div className="space-y-3">
        <SkeletonAuthoringEmptyContent />
      </div>
    </div>
  </div>
);

// Skeleton for authoring page question card
export const SkeletonQuestionCard: React.FC = () => (
  <div className="bg-white rounded-2xl p-4 md:p-5 border-2 border-slate-100">
    <div className="flex items-start gap-3 mb-4">
      {/* Question index pill */}
      <Skeleton className="w-8 h-8 flex-shrink-0" rounded="rounded-xl" />
      <div className="flex-1 min-w-0 space-y-2.5">
        <div>
          <Skeleton className="h-2.5 w-20 mb-2" rounded="rounded-full" />
          <Skeleton className="h-16 w-full" rounded="rounded-xl" />
        </div>
        <div>
          <Skeleton className="h-2.5 w-24 mb-2" rounded="rounded-full" />
          <Skeleton className="h-9 w-full" rounded="rounded-xl" />
        </div>
      </div>
      {/* Right-side action column: drag + trash */}
      <div className="flex flex-col items-center gap-2 flex-shrink-0">
        <Skeleton className="w-6 h-6" rounded="rounded-md" />
        <Skeleton className="w-9 h-9" rounded="rounded-xl" />
      </div>
    </div>

    <div className="space-y-2 pl-11">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3 rounded-xl border-2 border-slate-100 bg-slate-50/50">
          <Skeleton className="w-4 h-4 flex-shrink-0" rounded="rounded-full" />
          <Skeleton className="h-3.5 flex-1" rounded="rounded-full" />
          {i === 0 && <Skeleton className="w-5 h-5 flex-shrink-0" rounded="rounded-full" />}
        </div>
      ))}
      <Skeleton className="h-16 w-full mt-2" rounded="rounded-xl" />
    </div>
  </div>
);

// Skeleton for authoring page part/unit editor card
export const SkeletonPartCard: React.FC = () => (
  <div className="bg-white rounded-[28px] border border-slate-200/70 shadow-sm overflow-hidden">
    <div className="flex items-center gap-3 p-4 md:p-5">
      {/* Drag handle */}
      <Skeleton className="w-5 h-5 flex-shrink-0" rounded="rounded-md" />
      {/* Index pill */}
      <Skeleton className="w-12 h-12 flex-shrink-0" rounded="rounded-2xl" />
      <div className="flex-1 min-w-0 space-y-2">
        <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
        <Skeleton className="h-5 w-48" rounded="rounded-full" />
        <div className="flex items-center gap-1.5 mt-2">
          <Skeleton className="h-5 w-12" rounded="rounded-full" />
          <Skeleton className="h-5 w-12" rounded="rounded-full" />
          <Skeleton className="h-5 w-10" rounded="rounded-full" />
        </div>
      </div>
      {/* Trash + chevron */}
      <Skeleton className="w-9 h-9 flex-shrink-0" rounded="rounded-xl" />
      <Skeleton className="w-9 h-9 flex-shrink-0" rounded="rounded-xl" />
    </div>
  </div>
);

// Skeleton for authoring pages (Practice, Chapter Editor, Quiz, Resource)
export const SkeletonAuthoringPage: React.FC<{
  cardsCount?: number;
  cardType?: 'question' | 'part';
  statsCount?: number;
}> = ({
  cardsCount = 3,
  cardType = 'question',
  statsCount = 4
}) => (
  <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

      {/* Sticky toolbar */}
      <div className="sticky top-3 z-30 mb-6">
        <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2 flex-wrap">
          {/* Stats */}
          <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
            {Array.from({ length: statsCount }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0"
              >
                <Skeleton className="w-6 h-6" rounded="rounded-lg" />
                <Skeleton className="h-4 w-6" rounded="rounded-full" />
                <Skeleton className="h-3 w-12 hidden sm:block" rounded="rounded-full" />
              </div>
            ))}
          </div>

          {/* Action buttons */}
          <Skeleton className="w-10 h-10 flex-shrink-0" rounded="rounded-xl" />
          <Skeleton className="w-10 h-10 flex-shrink-0" rounded="rounded-xl" />
          <Skeleton className="w-10 h-10 flex-shrink-0" rounded="rounded-xl" />
        </div>
      </div>

      {/* Cards list */}
      <div className="space-y-3">
        {Array.from({ length: cardsCount }).map((_, i) => (
          cardType === 'part' ? <SkeletonPartCard key={i} /> : <SkeletonQuestionCard key={i} />
        ))}
      </div>
    </div>
  </div>
);

export const SkeletonChapterDetail: React.FC<{ partsCount?: number; goalsCount?: number }> = ({
  partsCount = 4,
  goalsCount = 4,
}) => (
  <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
    <div className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
      <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 rounded-bl-[5rem] pointer-events-none" />

      {/* Hero Header */}
      <div className="relative p-6 md:p-8 border-b border-slate-100">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4 flex-1 min-w-0">
            <Skeleton className="w-14 h-14 md:w-16 md:h-16 flex-shrink-0" rounded="rounded-2xl" />
            <div className="min-w-0 flex-1 space-y-2.5 pt-1">
              <Skeleton className="h-2.5 w-40" rounded="rounded-full" />
              <Skeleton className="h-7 md:h-8 w-3/4" rounded="rounded-full" />
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Skeleton className="w-11 h-11" rounded="rounded-2xl" />
            <Skeleton className="w-11 h-11" rounded="rounded-2xl" />
          </div>
        </div>
        <div className="mt-5 space-y-2">
          <Skeleton className="h-3 w-full" rounded="rounded-full" />
          <Skeleton className="h-3 w-2/3" rounded="rounded-full" />
        </div>
      </div>

      {/* Stats Grid */}
      <div className="px-5 md:px-8 py-5 md:py-6 border-b border-slate-100">
        <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
          <Skeleton className="h-6 w-44 mb-4" rounded="rounded-full" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 md:gap-3 max-w-3xl mx-auto">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40"
              >
                <Skeleton className="w-9 h-9" rounded="rounded-xl" />
                <Skeleton className="h-5 w-10" rounded="rounded-full" />
                <Skeleton className="h-2.5 w-14" rounded="rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Learning Goals */}
      <div className="relative p-6 md:p-8 flex flex-col gap-4">
        <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
          <Skeleton className="h-6 w-36 mb-4" rounded="rounded-full" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3 max-w-3xl mx-auto">
            {Array.from({ length: goalsCount }).map((_, i) => (
              <div
                key={i}
                className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40"
              >
                <Skeleton className="w-6 h-6 flex-shrink-0" rounded="rounded-lg" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <Skeleton className="h-3 w-full" rounded="rounded-full" />
                  <Skeleton className="h-3 w-2/3" rounded="rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Parts */}
      <div className="relative px-6 md:px-8 pb-8">
        <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
          <Skeleton className="h-6 w-20 mb-4" rounded="rounded-full" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3 max-w-3xl mx-auto">
            {Array.from({ length: partsCount }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40"
              >
                <Skeleton className="w-9 h-9 flex-shrink-0" rounded="rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" rounded="rounded-full" />
                  <Skeleton className="h-2.5 w-1/2" rounded="rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

// Grouped list card (QuizListPage, SchedulePage) — header + flat rows with status pill + hamburger
export const SkeletonListGroup: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden">
    {/* Group header */}
    <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6">
      <Skeleton className="w-12 h-12 md:w-14 md:h-14 flex-shrink-0" rounded="rounded-2xl" />
      <div className="flex-1 min-w-0 space-y-2 pt-1">
        <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
        <Skeleton className="h-5 md:h-6 w-40" rounded="rounded-full" />
        <Skeleton className="h-3 w-24" rounded="rounded-full" />
      </div>
    </div>
    {/* Row items */}
    <div className="px-4 md:px-6 py-4 space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-4 p-3 md:p-4 rounded-xl">
          <Skeleton className="w-8 h-8 md:w-9 md:h-9 flex-shrink-0 mt-0.5" rounded="rounded-lg" />
          <div className="flex-1 min-w-0 space-y-2 pt-0.5">
            <Skeleton className="h-4 md:h-5 w-3/4" rounded="rounded-full" />
            <Skeleton className="hidden md:block h-2.5 w-48" rounded="rounded-full" />
            <Skeleton className="md:hidden h-2.5 w-16" rounded="rounded-full" />
          </div>
          <Skeleton className="hidden sm:block h-7 w-20 flex-shrink-0 self-center" rounded="rounded-full" />
          <Skeleton className="w-9 h-9 flex-shrink-0 self-center" rounded="rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

// ---- Page-specific helpers ----

// Subject Students page: outer subject card with student rows inside
export const SkeletonSubjectStudents: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="flex flex-col gap-8 pb-20 md:pb-0">
    <div className="relative bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden">
      {/* Subject Header */}
      <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10">
        <Skeleton className="w-12 h-12 md:w-14 md:h-14 flex-shrink-0" rounded="rounded-2xl" />
        <div className="flex-1 min-w-0 space-y-2 pt-1">
          <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
          <Skeleton className="h-5 w-48" rounded="rounded-full" />
          <Skeleton className="h-3 w-32" rounded="rounded-full" />
        </div>
      </div>
      {/* Student rows */}
      <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-3 md:p-4 rounded-xl border border-transparent">
            <Skeleton className="w-9 h-9 md:w-10 md:h-10 flex-shrink-0" rounded="rounded-lg" />
            <div className="flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <Skeleton className="h-4 w-40" rounded="rounded-full" />
                <Skeleton className="h-3 w-56" rounded="rounded-full" />
              </div>
              <div className="flex items-center gap-3 md:min-w-[200px]">
                <div className="flex-1 md:flex-initial md:w-40 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
                    <Skeleton className="h-2.5 w-8" rounded="rounded-full" />
                  </div>
                  <Skeleton className="h-2 w-full" rounded="rounded-full" />
                </div>
              </div>
            </div>
            <Skeleton className="hidden sm:inline-block h-6 w-16 flex-shrink-0" rounded="rounded-full" />
            <Skeleton className="w-4 h-4 flex-shrink-0" rounded="rounded-sm" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// Student Detail page: 3 section panels (achievements/learning/scores) inside one card
export const SkeletonStudentDetailDashboard: React.FC = () => (
  <div className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden mb-12">
    {[0, 1, 2].map(s => (
      <div key={s} className={s > 0 ? 'border-t border-slate-100' : ''}>
        <div className="px-5 md:px-8 py-5 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <Skeleton className="w-11 h-11" rounded="rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-2.5 w-24" rounded="rounded-full" />
              <Skeleton className="h-5 w-40" rounded="rounded-full" />
            </div>
          </div>
          <Skeleton className="h-9 w-56" rounded="rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 md:divide-x md:divide-slate-100">
          <div className="md:col-span-1 flex flex-col gap-3 p-5 md:p-8">
            <Skeleton className="h-20 w-full" rounded="rounded-2xl" />
            <Skeleton className="h-20 w-full" rounded="rounded-2xl" />
          </div>
          <div className="md:col-span-3 p-5 md:p-8">
            <Skeleton className="h-40 w-full" rounded="rounded-2xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

// Leaderboard page: podium + ranking list
export const SkeletonLeaderboard: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <>
    {/* Podium */}
    <div className="bg-white rounded-2xl md:rounded-3xl shadow-sm border border-slate-100 p-5 md:p-8 mb-6 md:mb-8">
      <div className="grid grid-cols-3 gap-3 md:gap-5 items-end">
        {[
          { h: 'h-24 md:h-32' },
          { h: 'h-32 md:h-40' },
          { h: 'h-20 md:h-24' },
        ].map((p, i) => (
          <div key={i} className="flex flex-col items-center">
            <Skeleton className="w-16 h-16 md:w-20 md:h-20 mb-3" rounded="rounded-full" />
            <Skeleton className="h-3.5 w-20 mb-1.5" rounded="rounded-full" />
            <Skeleton className="h-3 w-14 mb-2" rounded="rounded-full" />
            <Skeleton className={`w-full ${p.h}`} rounded="rounded-t-2xl" />
          </div>
        ))}
      </div>
    </div>
    {/* List */}
    <div className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm">
      <div className="px-4 md:px-6 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <Skeleton className="h-3 w-32" rounded="rounded-full" />
        <Skeleton className="h-3 w-20" rounded="rounded-full" />
      </div>
      <ul>
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 md:gap-4 px-4 md:px-6 py-3 border-b border-slate-100 last:border-b-0">
            <Skeleton className="w-8 h-8 md:w-9 md:h-9 flex-shrink-0" rounded="rounded-full" />
            <Skeleton className="w-10 h-10 md:w-11 md:h-11 flex-shrink-0" rounded="rounded-full" />
            <div className="flex-1 min-w-0 space-y-2">
              <Skeleton className="h-4 w-36" rounded="rounded-full" />
              <Skeleton className="h-3 w-24" rounded="rounded-full" />
            </div>
            <div className="text-right shrink-0 space-y-1.5">
              <Skeleton className="h-5 w-10 ml-auto" rounded="rounded-full" />
              <Skeleton className="h-2.5 w-10 ml-auto" rounded="rounded-full" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  </>
);

// Meet page: a group card with a header + meeting rows
export const SkeletonMeetGroup: React.FC<{ items?: number }> = ({ items = 2 }) => (
  <div className="relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm border border-slate-100 overflow-hidden">
    <div className="flex items-center gap-4 mb-6 relative z-10">
      <Skeleton className="w-12 h-12 flex-shrink-0" rounded="rounded-2xl" />
      <div className="space-y-2">
        <Skeleton className="h-2.5 w-16" rounded="rounded-full" />
        <Skeleton className="h-6 w-32" rounded="rounded-full" />
      </div>
      <Skeleton className="ml-auto h-6 w-8" rounded="rounded-full" />
    </div>
    <div className="space-y-3 relative z-10">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="bg-slate-50 border border-slate-100 rounded-2xl p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-20" rounded="rounded-md" />
            </div>
            <Skeleton className="h-5 w-2/3" rounded="rounded-full" />
            <Skeleton className="h-3 w-1/2" rounded="rounded-full" />
            <div className="flex gap-3 pt-1">
              <Skeleton className="h-3 w-24" rounded="rounded-full" />
              <Skeleton className="h-3 w-28" rounded="rounded-full" />
            </div>
          </div>
          <Skeleton className="w-full md:w-28 h-11" rounded="rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

// Resource document card skeleton (URL row + type pills)
export const SkeletonResourceCard: React.FC = () => (
  <div className="bg-white rounded-2xl p-4 md:p-5 border-2 border-slate-100">
    <div className="flex items-start gap-3 mb-3">
      <Skeleton className="w-8 h-8 flex-shrink-0" rounded="rounded-xl" />
      <Skeleton className="h-10 flex-1" rounded="rounded-xl" />
      <Skeleton className="w-9 h-9 flex-shrink-0" rounded="rounded-xl" />
    </div>
    <div className="pl-11 space-y-2.5">
      <div className="flex items-center gap-2">
        <Skeleton className="w-9 h-9 flex-shrink-0" rounded="rounded-xl" />
        <Skeleton className="h-10 flex-1" rounded="rounded-xl" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-7 w-14" rounded="rounded-lg" />
        ))}
      </div>
    </div>
  </div>
);

export const SkeletonPage: React.FC<{ rows?: number; cards?: boolean; units?: boolean }> = ({
  rows = 4,
  cards = false,
  units = false
}) => (
  <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
    <SkeletonHeader />
    {units ? (
      <div className="flex flex-col gap-8 pb-32">
        {Array.from({ length: rows }).map((_, i) => (
          <SkeletonUnitCard key={i} chaptersCount={i === 0 ? 4 : 3} />
        ))}
      </div>
    ) : cards ? (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
        {Array.from({ length: rows }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    ) : (
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }).map((_, i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    )}
  </div>
);
