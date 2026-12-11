/**
 * Single source of truth for subject + mode color assignments.
 * Pages should import these instead of defining inline dicts.
 *
 * Anchored to the app palette:
 *  - Brand: indigo / violet
 *  - Statuses: emerald (success), amber (warning/deadline),
 *              sky (info/upcoming), rose (danger), teal (active)
 *  - Slate for neutral/past
 */

export interface SubjectStyle {
  /** Solid background utility, e.g. for letter chips. */
  color: string;
  /** Tailwind gradient stops, e.g. `from-indigo-600 to-violet-600`. */
  gradient: string;
  /** Text color matching the gradient family. */
  textColor: string;
  /** Tinted surface for the same family. */
  bgColor: string;
}

export const SUBJECT_STYLES: Record<string, SubjectStyle> = {
  Mathematics: { color: 'bg-indigo-600', gradient: 'from-indigo-600 to-violet-600', textColor: 'text-indigo-600', bgColor: 'bg-indigo-50' },
  English:     { color: 'bg-rose-500',   gradient: 'from-rose-500 to-rose-600',     textColor: 'text-rose-600',   bgColor: 'bg-rose-50'   },
  Science:     { color: 'bg-teal-500',   gradient: 'from-teal-500 to-teal-600',     textColor: 'text-teal-600',   bgColor: 'bg-teal-50'   },
  RME:         { color: 'bg-violet-500', gradient: 'from-violet-500 to-violet-600', textColor: 'text-violet-600', bgColor: 'bg-violet-50' },
  Computing:   { color: 'bg-sky-500',    gradient: 'from-sky-500 to-sky-600',       textColor: 'text-sky-600',    bgColor: 'bg-sky-50'    },
};

export const FALLBACK_SUBJECT_STYLE: SubjectStyle = {
  color: 'bg-slate-500',
  gradient: 'from-slate-500 to-slate-600',
  textColor: 'text-slate-600',
  bgColor: 'bg-slate-50',
};

export const getSubjectStyle = (name: string | null | undefined): SubjectStyle =>
  (name && SUBJECT_STYLES[name]) || FALLBACK_SUBJECT_STYLE;

/**
 * Tile gradients for subject-page modes. Each mode keeps a stable color across
 * SubjectPage / TopicListPage / ClassesPage so users build muscle memory.
 */
export const MODE_STYLES = {
  PLAN:        { color: 'bg-indigo-500',  gradient: 'from-indigo-600 to-violet-600', textColor: 'text-indigo-600',  bgColor: 'bg-indigo-50'  },
  LEARN:       { color: 'bg-indigo-500',  gradient: 'from-indigo-500 to-indigo-600', textColor: 'text-indigo-600',  bgColor: 'bg-indigo-50'  },
  PRACTICE:    { color: 'bg-emerald-500', gradient: 'from-emerald-500 to-teal-500',  textColor: 'text-emerald-600', bgColor: 'bg-emerald-50' },
  RESOURCES:   { color: 'bg-amber-500',   gradient: 'from-amber-500 to-amber-600',   textColor: 'text-amber-600',   bgColor: 'bg-amber-50'   },
  PRESENTATION:{ color: 'bg-amber-500',   gradient: 'from-amber-500 to-orange-600',  textColor: 'text-amber-600',   bgColor: 'bg-amber-50'   },
  STUDENTS:    { color: 'bg-rose-500',    gradient: 'from-rose-500 to-rose-600',     textColor: 'text-rose-600',    bgColor: 'bg-rose-50'    },
  QUIZZES:     { color: 'bg-violet-500',  gradient: 'from-violet-500 to-violet-600', textColor: 'text-violet-600',  bgColor: 'bg-violet-50'  },
  SCHEDULE:    { color: 'bg-teal-500',    gradient: 'from-teal-500 to-teal-600',     textColor: 'text-teal-600',    bgColor: 'bg-teal-50'    },
  LEADERBOARD: { color: 'bg-amber-500',   gradient: 'from-amber-500 to-amber-600',   textColor: 'text-amber-600',   bgColor: 'bg-amber-50'   },
  COURSEWORK:  { color: 'bg-indigo-500',  gradient: 'from-indigo-500 to-indigo-600', textColor: 'text-indigo-600',  bgColor: 'bg-indigo-50'  },
  MEET:        { color: 'bg-sky-500',     gradient: 'from-sky-500 to-sky-600',       textColor: 'text-sky-600',     bgColor: 'bg-sky-50'     },
  BIBLIOGRAPHY:{ color: 'bg-orange-500',  gradient: 'from-orange-500 to-amber-500',  textColor: 'text-orange-600',  bgColor: 'bg-orange-50'  },
  ENGINE:      { color: 'bg-cyan-500',    gradient: 'from-cyan-500 to-sky-600',      textColor: 'text-cyan-600',    bgColor: 'bg-cyan-50'    },
} as const;

export type ModeKey = keyof typeof MODE_STYLES;

/**
 * Notes on the MODE_STYLES gradients:
 *  - PLAN uses the brand cross-hue gradient (indigo→violet) because it is the
 *    primary entry/setup mode and gets brand emphasis.
 *  - LEARN uses a single-hue indigo gradient so sibling modes stay visually
 *    distinct from the brand-emphasized PLAN tile.
 *  - All other tiles use single-hue gradients matching their semantic role.
 */

/**
 * Deterministic 6-color palette for avatars / per-entity chips.
 * Use `AVATAR_PALETTES[hashIndex % AVATAR_PALETTES.length]`.
 * Imported by Navbar, ProfilePage, SubjectStudentsPage, QuizResultsPage,
 * SubjectLeaderboardPage — do not redefine inline.
 */
export const AVATAR_PALETTES = [
  'from-indigo-600 to-violet-600',
  'from-violet-500 to-violet-600',
  'from-teal-500 to-teal-600',
  'from-amber-500 to-amber-600',
  'from-rose-500 to-rose-600',
  'from-sky-500 to-sky-600',
] as const;

/**
 * Deterministic hash → AVATAR_PALETTES index. Stable per-id color assignment.
 */
export const hashAvatarPalette = (id: string): string => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTES[h % AVATAR_PALETTES.length];
};

/**
 * Heatmap intensity scale (StudentDetailPage activity heatmap).
 * Mid-tones (200, 400) are off the strict 600/700-only brand spec — this is an
 * intentional exception because heatmaps need an ordered intensity ramp.
 * Do not reuse this scale for other UI; it is data-viz only.
 */
export const HEATMAP_SCALE = [
  'bg-slate-100',
  'bg-indigo-200',
  'bg-indigo-400',
  'bg-indigo-600',
  'bg-violet-700',
] as const;
