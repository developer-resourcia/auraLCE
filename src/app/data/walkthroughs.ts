import {
  Sparkles,
  GraduationCap,
  Video,
  CalendarDays,
  BookOpen,
  Users,
  LayoutGrid,
  KeyRound,
  LogIn,
  UserCircle,
  Plus,
  Braces,
  Layers,
  FileText,
  Eye,
  HelpCircle,
  Library,
  ClipboardList,
  Pencil,
  Trash2,
  Mail,
  TrendingUp,
  Trophy,
  Crown,
  Flame,
  Save,
  FileJson,
  ListChecks,
  Target,
} from 'lucide-react';
import type { WalkthroughConfig } from '../walkthrough/types';

export const WALKTHROUGHS: Record<string, WalkthroughConfig> = {
  home: {
    id: 'home_v1',
    steps: [
      {
        selector: '[data-tour="home-intro"]',
        icon: Sparkles,
        title: 'Welcome to AuraForgeLCE',
        body: 'This is your home base. From here you can jump to your subjects or start a live class.',
        center: true,
      },
      {
        selector: '[data-tour="home-stats"]',
        icon: CalendarDays,
        title: "Today at a glance",
        body: 'See how many subjects you teach and what date it is today.',
      },
      {
        selector: '[data-tour="option-LEARN"]',
        icon: GraduationCap,
        title: 'Open your subjects',
        body: 'Tap here to browse subjects, edit lesson plans, and review your students.',
      },
      {
        selector: '[data-tour="option-MEET"]',
        icon: Video,
        title: 'Join a live class',
        body: 'Jump straight into ongoing and upcoming live sessions across all your subjects.',
      },
      {
        selector: '[data-tour="nav-avatar"]',
        icon: UserCircle,
        title: 'Your profile',
        body: 'Open your profile, switch accounts, or sign out from this menu.',
      },
    ],
  },

  subjectSelection: {
    id: 'subjectSelection_v1',
    steps: [
      {
        selector: '[data-tour="subjects-grid"]',
        icon: BookOpen,
        title: 'Your subjects',
        body: 'These are every subject you have been given access to. Tap one to start teaching.',
      },
      {
        selector: '[data-tour="subjects-stats"]',
        icon: LayoutGrid,
        title: 'Subject summary',
        body: 'A quick count of your subjects and how many are currently active.',
      },
    ],
  },

  subject: {
    id: 'subject_v2',
    steps: [
      {
        selector: '[data-tour="subject-header"]',
        icon: BookOpen,
        title: 'Your subject hub',
        body: 'Everything you do for this subject — lessons, practice, students — starts from this page.',
      },
      {
        selector: '[data-tour="subject-stats"]',
        icon: LayoutGrid,
        title: 'At a glance',
        body: 'How many students are enrolled and the grade level for this subject.',
      },
      {
        selector: '[data-tour="subject-option-PLAN"]',
        icon: GraduationCap,
        title: 'Build your plan',
        body: 'Organise units and chapters so the rest of the subject has structure.',
      },
      {
        selector: '[data-tour="subject-option-LEARN"]',
        icon: BookOpen,
        title: 'Course work',
        body: 'Add the lessons and videos your students will work through.',
      },
      {
        selector: '[data-tour="subject-option-PRACTICE"]',
        icon: Sparkles,
        title: 'Practice questions',
        body: 'Set short practice sets students can attempt anytime.',
      },
      {
        selector: '[data-tour="subject-option-RESOURCES"]',
        icon: BookOpen,
        title: 'Library & resources',
        body: 'Upload textbooks, slides, and extra reading your students can refer to.',
      },
      {
        selector: '[data-tour="subject-option-STUDENTS"]',
        icon: Users,
        title: 'Your roster',
        body: 'See every student enrolled in this subject and open their profile.',
      },
      {
        selector: '[data-tour="subject-option-QUIZZES"]',
        icon: Sparkles,
        title: 'Quizzes',
        body: 'Author quizzes and review how each student performed on them.',
      },
      {
        selector: '[data-tour="subject-option-SCHEDULE"]',
        icon: Video,
        title: 'Schedule a class',
        body: 'Set the time for your next live session — it will show up on the Join Class page.',
      },
      {
        selector: '[data-tour="subject-option-LEADERBOARD"]',
        icon: LayoutGrid,
        title: 'Leaderboard',
        body: 'See your top performers in this subject at a glance.',
      },
    ],
  },

  topicPlan: {
    id: 'topicPlan_v1',
    steps: [
      {
        selector: '[data-tour="topic-header"]',
        icon: GraduationCap,
        title: 'Your lesson plan',
        body: 'This is the skeleton of your subject — every unit and chapter you add lives here.',
      },
      {
        selector: '[data-tour="topic-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'How many chapters, units, and what grade this subject is for.',
      },
      {
        selector: '[data-tour="topic-unit"]',
        icon: Layers,
        title: 'A unit',
        body: 'A unit groups related chapters. Rename or delete it with the icons on the right.',
      },
      {
        selector: '[data-tour="topic-chapter"]',
        icon: FileText,
        title: 'A chapter',
        body: 'Open a chapter to edit its description, objectives, and prerequisites.',
      },
      {
        selector: '[data-tour="topic-add-chapter"]',
        icon: Plus,
        title: 'Add a chapter',
        body: 'Drop a new chapter under any unit from this dashed button.',
      },
      {
        selector: '[data-tour="topic-add-unit"]',
        icon: Plus,
        title: 'Add a unit',
        body: 'Create a brand new unit from the floating button.',
      },
      {
        selector: '[data-tour="topic-import"]',
        icon: Braces,
        title: 'Bulk import',
        body: 'Already have units and chapters in JSON? Paste them in here and skip the manual entry.',
      },
    ],
  },

  topicLearn: {
    id: 'topicLearn_v1',
    steps: [
      {
        selector: '[data-tour="topic-header"]',
        icon: BookOpen,
        title: 'Course content',
        body: 'Every chapter that has lesson material shows up here, grouped by unit.',
      },
      {
        selector: '[data-tour="topic-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'How many chapters and units have lesson content ready.',
      },
      {
        selector: '[data-tour="topic-unit"]',
        icon: Layers,
        title: 'A unit',
        body: 'Units that have no published lesson content are hidden until you add some.',
      },
      {
        selector: '[data-tour="topic-chapter"]',
        icon: FileText,
        title: 'Open a lesson',
        body: 'Tap a chapter to edit its video, slides, and quick check.',
      },
      {
        selector: '[data-tour="topic-publish"]',
        icon: Eye,
        title: 'Publish controls',
        body: 'Decide whether each chapter is visible to students now, scheduled, or kept as a draft.',
      },
    ],
  },

  topicPractice: {
    id: 'topicPractice_v1',
    steps: [
      {
        selector: '[data-tour="topic-header"]',
        icon: HelpCircle,
        title: 'Practice arena',
        body: 'Set up the practice questions your students will work through.',
      },
      {
        selector: '[data-tour="topic-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'How many chapters and units this subject has.',
      },
      {
        selector: '[data-tour="topic-unit"]',
        icon: Layers,
        title: 'A unit',
        body: 'Each unit holds the practice chapters that go with that topic.',
      },
      {
        selector: '[data-tour="topic-chapter"]',
        icon: FileText,
        title: 'Open practice',
        body: 'Tap a chapter to author or import its practice questions.',
      },
      {
        selector: '[data-tour="topic-publish"]',
        icon: Eye,
        title: 'Publish controls',
        body: 'Choose when students can attempt this practice — now, later, or never.',
      },
    ],
  },

  topicResources: {
    id: 'topicResources_v1',
    steps: [
      {
        selector: '[data-tour="topic-header"]',
        icon: Library,
        title: 'Resource library',
        body: 'Add the supporting reading and references your students should have on hand.',
      },
      {
        selector: '[data-tour="topic-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'How many resource chapters and units this subject has.',
      },
      {
        selector: '[data-tour="topic-unit"]',
        icon: Layers,
        title: 'A unit',
        body: 'Each unit groups resources for that topic.',
      },
      {
        selector: '[data-tour="topic-chapter"]',
        icon: FileText,
        title: 'Open a resource',
        body: 'Tap a chapter to upload or edit its reading material.',
      },
      {
        selector: '[data-tour="topic-publish"]',
        icon: Eye,
        title: 'Publish controls',
        body: 'Make the resource visible to students or keep it as a draft.',
      },
    ],
  },

  students: {
    id: 'students_v1',
    steps: [
      {
        selector: '[data-tour="students-header"]',
        icon: Users,
        title: 'Your roster',
        body: 'Every student enrolled in this subject lives here. Tap a row to open their profile.',
      },
      {
        selector: '[data-tour="students-stats"]',
        icon: LayoutGrid,
        title: 'Roster summary',
        body: 'A quick read on total, active, and off-roll students.',
      },
      {
        selector: '[data-tour="students-row"]',
        icon: UserCircle,
        title: 'A student',
        body: 'See progress through your published content at a glance, and tap to open the full profile.',
      },
      {
        selector: '[data-tour="students-progress"]',
        icon: TrendingUp,
        title: 'Progress bar',
        body: 'Tracks how much of your published lessons, practice, resources, and quizzes the student has completed.',
      },
    ],
  },

  quizzes: {
    id: 'quizzes_v1',
    steps: [
      {
        selector: '[data-tour="quizzes-header"]',
        icon: ClipboardList,
        title: 'Quizzes',
        body: 'Author quizzes, schedule them, and review how your students performed.',
      },
      {
        selector: '[data-tour="quizzes-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'See how many quizzes are done, upcoming, and the class average so far.',
      },
      {
        selector: '[data-tour="quizzes-group"]',
        icon: Layers,
        title: 'Grouped by status',
        body: 'Quizzes are split into Ongoing, Pending, and Elapsed so you always see what needs attention.',
      },
      {
        selector: '[data-tour="quizzes-item"]',
        icon: FileText,
        title: 'Open a quiz',
        body: 'Tap a quiz to author its questions or, if it has elapsed, to review student results.',
      },
      {
        selector: '[data-tour="quizzes-publish"]',
        icon: Eye,
        title: 'Publish control',
        body: 'Toggle between Draft and Published — students only see published quizzes.',
      },
      {
        selector: '[data-tour="quizzes-edit"]',
        icon: Pencil,
        title: 'Edit or delete',
        body: 'Rename the quiz, shift its schedule, or remove it entirely from these icons.',
      },
      {
        selector: '[data-tour="quizzes-fab"]',
        icon: Plus,
        title: 'New quiz',
        body: 'Create a brand new quiz with the floating button.',
      },
    ],
  },

  tasks: {
    id: 'tasks_v1',
    steps: [
      {
        selector: '[data-tour="tasks-header"]',
        icon: ClipboardList,
        title: 'Tasks',
        body: 'Hand out assignments to your class and keep tabs on the turn-ins.',
      },
      {
        selector: '[data-tour="tasks-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'See how many tasks are done, still upcoming, and the average completion.',
      },
      {
        selector: '[data-tour="tasks-group"]',
        icon: Layers,
        title: 'Grouped by status',
        body: 'Tasks are split into Ongoing, Pending, and Elapsed so nothing slips by.',
      },
      {
        selector: '[data-tour="tasks-item"]',
        icon: FileText,
        title: 'Open a task',
        body: 'Tap a task to edit its instructions, subtasks, and resources.',
      },
      {
        selector: '[data-tour="tasks-edit"]',
        icon: Pencil,
        title: 'Edit, duplicate, or delete',
        body: 'Quickly tweak schedules, clone a task for another batch, or remove it.',
      },
      {
        selector: '[data-tour="tasks-fab"]',
        icon: Plus,
        title: 'New task',
        body: 'Create a brand new task with the floating button.',
      },
    ],
  },

  schedule: {
    id: 'schedule_v1',
    steps: [
      {
        selector: '[data-tour="schedule-header"]',
        icon: Video,
        title: 'Live classes',
        body: 'Set up the live sessions your students will join for this subject.',
      },
      {
        selector: '[data-tour="schedule-stats"]',
        icon: LayoutGrid,
        title: 'Counts at a glance',
        body: 'How many sessions are live right now, upcoming, and already past.',
      },
      {
        selector: '[data-tour="schedule-group"]',
        icon: Layers,
        title: 'Grouped by status',
        body: 'Sessions are split into Ongoing, Pending, and Elapsed so the next class is always on top.',
      },
      {
        selector: '[data-tour="schedule-item"]',
        icon: FileText,
        title: 'A scheduled class',
        body: 'See the title, date, time, and duration. Edit or delete it from the actions on the right.',
      },
      {
        selector: '[data-tour="schedule-join"]',
        icon: Video,
        title: 'Join or copy the link',
        body: 'When a class is live or upcoming, jump straight to the meeting URL from here.',
      },
      {
        selector: '[data-tour="schedule-fab"]',
        icon: Plus,
        title: 'Schedule a class',
        body: 'Add a new live session with the floating button.',
      },
    ],
  },

  leaderboard: {
    id: 'leaderboard_v1',
    steps: [
      {
        selector: '[data-tour="leaderboard-header"]',
        icon: Trophy,
        title: 'Leaderboard',
        body: 'See your top performers in this subject ranked by time spent learning.',
      },
      {
        selector: '[data-tour="leaderboard-period"]',
        icon: LayoutGrid,
        title: 'Pick a window',
        body: 'Switch between this week, this month, or all-time to change what the ranking is based on.',
      },
      {
        selector: '[data-tour="leaderboard-podium"]',
        icon: Crown,
        title: 'The podium',
        body: 'Your top three students stand on the podium, with #1 in the middle.',
      },
      {
        selector: '[data-tour="leaderboard-row"]',
        icon: Flame,
        title: 'Full ranking',
        body: 'Every student is listed with their rank, active days, and total hours for the chosen period.',
      },
    ],
  },

  chapterEditor: {
    id: 'chapterEditor_v1',
    steps: [
      {
        selector: '[data-tour="author-toolbar"]',
        icon: LayoutGrid,
        title: 'Chapter toolbar',
        body: 'Counts at a glance plus every action you need to build the lesson — it sticks to the top as you scroll.',
      },
      {
        selector: '[data-tour="author-mode"]',
        icon: Eye,
        title: 'Edit or preview',
        body: 'Flip to preview to see what students will see, then back to edit.',
      },
      {
        selector: '[data-tour="author-save"]',
        icon: Save,
        title: 'Save the chapter',
        body: 'Save changes — the icon turns green when everything is up to date.',
      },
      {
        selector: '[data-tour="author-import"]',
        icon: FileJson,
        title: 'Bulk import',
        body: 'Already have parts written up as JSON? Paste them in here and skip the manual entry.',
      },
      {
        selector: '[data-tour="author-add"]',
        icon: Plus,
        title: 'Add a part',
        body: 'Drop in a new video, slide, text block, or quick check from this button.',
      },
      {
        selector: '[data-tour="author-content"]',
        icon: FileText,
        title: 'Your parts',
        body: 'Every part of the chapter lives here. Tap one to expand and edit its content.',
      },
    ],
  },

  quizAuthor: {
    id: 'quizAuthor_v1',
    steps: [
      {
        selector: '[data-tour="author-toolbar"]',
        icon: LayoutGrid,
        title: 'Quiz toolbar',
        body: 'Counts, time limit, attempts allowed, and all the action buttons live here — it sticks to the top.',
      },
      {
        selector: '[data-tour="author-save"]',
        icon: Save,
        title: 'Save the quiz',
        body: 'Save questions and settings — the icon turns green when everything is up to date.',
      },
      {
        selector: '[data-tour="author-import"]',
        icon: FileJson,
        title: 'Bulk import questions',
        body: 'Paste a JSON array to add a whole question bank in one go.',
      },
      {
        selector: '[data-tour="author-add"]',
        icon: Plus,
        title: 'Add a question',
        body: 'Add a fresh multiple-choice question to the quiz.',
      },
      {
        selector: '[data-tour="author-content"]',
        icon: ClipboardList,
        title: 'Your questions',
        body: 'Every question shows up here. Edit text, set the correct option, or remove it.',
      },
      {
        selector: '[data-tour="author-nav-fab"]',
        icon: LayoutGrid,
        title: 'Jump to a question',
        body: 'Quickly skip to any question without scrolling the whole list.',
      },
    ],
  },

  taskAuthor: {
    id: 'taskAuthor_v1',
    steps: [
      {
        selector: '[data-tour="author-toolbar"]',
        icon: LayoutGrid,
        title: 'Task toolbar',
        body: 'Subtask counts and all the action buttons live here — it sticks to the top as you scroll.',
      },
      {
        selector: '[data-tour="author-save"]',
        icon: Save,
        title: 'Save the task',
        body: 'Save subtasks and routing — the icon turns green when everything is up to date.',
      },
      {
        selector: '[data-tour="author-add"]',
        icon: Plus,
        title: 'Add a subtask',
        body: 'Add a step that routes students to coursework, practice, library, or a quiz.',
      },
      {
        selector: '[data-tour="author-content"]',
        icon: ListChecks,
        title: 'Your subtasks',
        body: 'Each subtask card lets you set the instruction, destination, and expected outcome.',
      },
      {
        selector: '[data-tour="author-nav-fab"]',
        icon: LayoutGrid,
        title: 'Jump to a subtask',
        body: 'Quickly skip between subtasks without scrolling the whole list.',
      },
    ],
  },

  practiceAuthor: {
    id: 'practiceAuthor_v1',
    steps: [
      {
        selector: '[data-tour="author-toolbar"]',
        icon: LayoutGrid,
        title: 'Practice toolbar',
        body: 'Counts, the time limit, and every action live in this sticky toolbar.',
      },
      {
        selector: '[data-tour="author-save"]',
        icon: Save,
        title: 'Save the set',
        body: 'Save your practice questions — the icon turns green when everything is up to date.',
      },
      {
        selector: '[data-tour="author-import"]',
        icon: FileJson,
        title: 'Bulk import',
        body: 'Already have practice questions in JSON? Paste them in to bulk-add.',
      },
      {
        selector: '[data-tour="author-add"]',
        icon: Plus,
        title: 'Add a question',
        body: 'Drop in a new multiple-choice question for students to attempt.',
      },
      {
        selector: '[data-tour="author-content"]',
        icon: HelpCircle,
        title: 'Your questions',
        body: 'Each question card holds the prompt, the options, the correct answer, and an optional explanation.',
      },
      {
        selector: '[data-tour="author-nav-fab"]',
        icon: LayoutGrid,
        title: 'Jump to a question',
        body: 'Skip to any question without scrolling.',
      },
    ],
  },

  resourceAuthor: {
    id: 'resourceAuthor_v1',
    steps: [
      {
        selector: '[data-tour="author-toolbar"]',
        icon: LayoutGrid,
        title: 'Resource toolbar',
        body: 'Counts and all the action buttons live in this sticky toolbar.',
      },
      {
        selector: '[data-tour="author-save"]',
        icon: Save,
        title: 'Save the library',
        body: 'Save the resource list — the icon turns green when everything is up to date.',
      },
      {
        selector: '[data-tour="author-import"]',
        icon: FileJson,
        title: 'Bulk import',
        body: 'Already have a list of resources in JSON? Paste them in to bulk-add.',
      },
      {
        selector: '[data-tour="author-add"]',
        icon: Plus,
        title: 'Add a document',
        body: 'Drop in a new reference, link, or upload for your students.',
      },
      {
        selector: '[data-tour="author-content"]',
        icon: Library,
        title: 'Your resources',
        body: 'Each card holds a title, description, and the file or link students will open.',
      },
    ],
  },

  importJson: {
    id: 'importJson_v1',
    steps: [
      {
        selector: '[data-tour="import-header"]',
        icon: FileJson,
        title: 'Bulk import',
        body: 'Paste a JSON array to add many items at once instead of typing them in one by one.',
      },
      {
        selector: '[data-tour="import-mode"]',
        icon: LayoutGrid,
        title: 'Append or replace',
        body: 'Append adds the new items after your existing ones. Replace all wipes the slate first.',
      },
      {
        selector: '[data-tour="import-sample"]',
        icon: FileText,
        title: 'Expected format',
        body: 'This is the exact shape your JSON should match. Copy it or load it as a starting sample.',
      },
      {
        selector: '[data-tour="import-input"]',
        icon: Braces,
        title: 'Your JSON',
        body: 'Paste here, then tap the green submit button to stage the items.',
      },
    ],
  },

  quizResults: {
    id: 'quizResults_v1',
    steps: [
      {
        selector: '[data-tour="results-header"]',
        icon: Trophy,
        title: 'Quiz results',
        body: 'Every student who took this quiz, ranked by score.',
      },
      {
        selector: '[data-tour="results-stats"]',
        icon: TrendingUp,
        title: 'Class summary',
        body: 'Participants, the class average, and the top score in one row.',
      },
      {
        selector: '[data-tour="results-list"]',
        icon: LayoutGrid,
        title: 'Leaderboard',
        body: 'Students appear in order of score, with medals for the top three.',
      },
      {
        selector: '[data-tour="results-row"]',
        icon: Eye,
        title: 'Review a student',
        body: 'Tap Review to see exactly which questions the student got right or wrong.',
      },
    ],
  },

  quizReview: {
    id: 'quizReview_v1',
    steps: [
      {
        selector: '[data-tour="review-header"]',
        icon: UserCircle,
        title: 'Student review',
        body: 'How this student answered every question on the quiz, with their final score.',
      },
      {
        selector: '[data-tour="review-question"]',
        icon: ClipboardList,
        title: 'A question',
        body: 'The correct option is highlighted in green, the chosen option in rose. Explanations show below when set.',
      },
    ],
  },

  chapterPlanDetail: {
    id: 'chapterPlanDetail_v1',
    steps: [
      {
        selector: '[data-tour="plan-header"]',
        icon: FileText,
        title: 'Chapter at a glance',
        body: 'The title, description, and the edit/delete actions for this chapter live here.',
      },
      {
        selector: '[data-tour="plan-stats"]',
        icon: LayoutGrid,
        title: 'Quick stats',
        body: 'Parts, contents, duration, and publish status for this chapter in one row.',
      },
      {
        selector: '[data-tour="plan-parts"]',
        icon: Layers,
        title: 'Parts of the lesson',
        body: 'Each part of the lesson — videos, slides, reads — shows up here.',
      },
    ],
  },

  studentDetail: {
    id: 'studentDetail_v1',
    steps: [
      {
        selector: '[data-tour="student-header"]',
        icon: UserCircle,
        title: 'Student profile',
        body: 'Name, grade, subjects enrolled, and the last time they were active.',
      },
      {
        selector: '[data-tour="student-achievements"]',
        icon: Trophy,
        title: 'Achievements',
        body: "Today's goal, badges earned, and a heat map of the last 12 weeks of activity.",
      },
      {
        selector: '[data-tour="student-learning"]',
        icon: TrendingUp,
        title: 'Learning dashboard',
        body: 'Time spent per day or split across lessons, reading, quizzes, and practice.',
      },
      {
        selector: '[data-tour="student-scores"]',
        icon: Target,
        title: 'Latest scores',
        body: 'Recent quiz and practice attempts. Tap one to open a full review.',
      },
    ],
  },

  profile: {
    id: 'profile_v1',
    steps: [
      {
        selector: '[data-tour="profile-hero"]',
        icon: UserCircle,
        title: 'Your profile',
        body: 'Your name, when you joined, and a button to edit your contact details.',
      },
      {
        selector: '[data-tour="profile-info"]',
        icon: Mail,
        title: 'Contact info',
        body: 'Login email, phone, address, and emergency contact. Tap Edit to update them.',
      },
      {
        selector: '[data-tour="profile-account"]',
        icon: KeyRound,
        title: 'Account actions',
        body: 'Change your password or sign out from here.',
      },
    ],
  },

  meet: {
    id: 'meet_v1',
    steps: [
      {
        selector: '[data-tour="meet-list"]',
        icon: Video,
        title: 'Live and upcoming',
        body: 'Every ongoing and upcoming session across your subjects shows up here. Tap Join when you are ready.',
      },
    ],
  },

  signIn: {
    id: 'signIn_v1',
    steps: [
      {
        selector: '[data-tour="signin-email"]',
        icon: LogIn,
        title: 'Enter your email',
        body: 'Use the school email your administrator set up for you.',
      },
      {
        selector: '[data-tour="signin-password"]',
        icon: KeyRound,
        title: 'Then your password',
        body: 'If you have forgotten it, contact your administrator to get it reset.',
      },
    ],
  },

  changePassword: {
    id: 'changePassword_v1',
    steps: [
      {
        selector: '[data-tour="change-password-card"]',
        icon: KeyRound,
        title: 'Set a new password',
        body: 'Pick something only you would know. You will use this every time you sign in.',
        center: true,
      },
    ],
  },
};
