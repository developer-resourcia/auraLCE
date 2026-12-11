# Deploying AuraForgeLCE to Vercel

AuraForgeLCE is a strictly logged-in tool — it deploys as a plain Vite SPA.
No Next.js / SSR migration needed.

> **IMPORTANT — Figma Make reverts untracked files.** The Make live environment
> periodically resets new files to its own snapshot, so `index.html`,
> `vercel.json`, `robots.txt`, `tsconfig.json`, etc. may disappear while you are
> still working inside Make. That is expected. They only persist once you
> **export/download the project** into a real git repo. Treat this folder's kit
> files as the source of truth to re-add after export if Make has removed them.

---

## Step 0 — De-Figmatize (export out of Figma Make)

This is the one-time step to free the project from the Figma Make environment
into a normal Vite repo you own.

1. In Figma Make, open the project menu (top-left) and choose
   **Export / Download project**. This downloads a `.zip` of the full `src/`
   tree plus `package.json`, `vite.config.ts`, and any kit files.

2. Unzip into a new folder, then initialise a git repo:
   ```bash
   cd aura-lce
   git init && git add -A && git commit -m "chore: initial export from Figma Make"
   ```

3. Install dependencies (the zip includes `package.json` but not `node_modules`):
   ```bash
   pnpm install
   ```

4. Verify the app boots locally before touching anything else:
   ```bash
   pnpm dev
   ```

5. Add the `package.json` scripts if Make reverted them:
   ```json
   "scripts": {
     "dev":       "vite",
     "build":     "vite build",
     "preview":   "vite preview",
     "typecheck": "tsc --noEmit"
   }
   ```

6. Install TypeScript (also updates the lockfile Vercel needs):
   ```bash
   pnpm add -D typescript
   ```

You now have a standalone repo. Continue with the steps below.

---

## Step 1 — Revert all dev shortcuts

These were added during active development to skip repetitive steps.
**They must be removed before deploying.**

### 1a — Pre-filled & locked sign-in credentials

**File:** `src/app/components/SignInPage.tsx`

Find the two `useState` lines near the top of the component and clear the
default values:

```ts
// BEFORE (dev shortcut — remove)
const [email, setEmail] = useState('robert.quansah@tut.auraed.edu');
const [password, setPassword] = useState('Aura/784208');

// AFTER (production)
const [email, setEmail] = useState('');
const [password, setPassword] = useState('');
```

Then restore the email input to editable:

```tsx
// BEFORE (locked — remove readOnly + locked styles)
<input
  id="signin-email"
  type="email"
  value={email}
  onChange={() => {}}
  readOnly
  autoComplete="email"
  data-tour="signin-email"
  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-slate-100 outline-none text-sm text-slate-800 bg-slate-100 cursor-not-allowed select-none"
/>

// AFTER (editable)
<input
  id="signin-email"
  type="email"
  value={email}
  onChange={e => { setEmail(e.target.value); setError(null); }}
  autoComplete="email"
  placeholder="you@school.gh"
  data-tour="signin-email"
  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
/>
```

And restore the password input:

```tsx
// BEFORE (locked — remove readOnly + locked styles)
<input
  id="signin-password"
  type={show ? 'text' : 'password'}
  value={password}
  onChange={() => {}}
  readOnly
  autoComplete="current-password"
  data-tour="signin-password"
  className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 outline-none text-sm text-slate-800 bg-slate-100 cursor-not-allowed select-none"
/>

// AFTER (editable)
<input
  id="signin-password"
  type={show ? 'text' : 'password'}
  value={password}
  onChange={e => { setPassword(e.target.value); setError(null); }}
  autoComplete="current-password"
  placeholder="••••••••"
  data-tour="signin-password"
  className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
/>
```

### 1b — OTP bypass

**File:** `src/app/components/SignInPage.tsx`

Inside `handleSubmit`, find and **delete** the entire `DEV BYPASS` block:

```ts
// DELETE THIS ENTIRE BLOCK — starts with the comment, ends before `const res = await callFn`
// DEV BYPASS: skip OTP entirely — remove before deploying.
try {
  const { data: directSession, error: directErr } = await supabase.auth.signInWithPassword({ email, password });
  if (!directErr && directSession.session) {
    setRememberMe(remember);
    const { data: teacher } = await supabase
      .from('Aura_Teachers')
      .select('must_change_password')
      .eq('id', directSession.session.user.id)
      .maybeSingle();
    setLoading(false);
    navigate(teacher?.must_change_password ? '/change-password' : '/');
    return;
  }
} catch { /* fall through to OTP */ }
```

After deletion, the next line should be:
```ts
const res = await callFn<{ ... }>('aura-issue-otp', { email, password });
```

---

## Step 2 — Point Supabase creds at env vars

Make owns `src/utils/supabase/info.ts` and hard-codes the values. After export,
replace the file contents with:

```ts
const env = (import.meta as any)?.env ?? {};
export const SUPABASE_URL      = env.VITE_SUPABASE_URL      || "https://wufxkoupmzobaxjkohez.supabase.co";
export const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY || "<paste-anon-key-here>";
export const FUNCTIONS_URL     = `${SUPABASE_URL}/functions/v1`;
```

---

## Step 3 — Set Vercel environment variables

In Vercel → Settings → Environment Variables, add:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://wufxkoupmzobaxjkohez.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | *(your anon key)* |
| `VITE_SITE_URL` | `https://your-vercel-domain.vercel.app` |
| `VITE_R2_PUBLIC_URL` | `https://pub-c22dfaf7f407422cbe0fa5ea86e3b6f6.r2.dev` |

---

## Step 4 — Deploy to Vercel

1. Push the repo to GitHub/GitLab.
2. Import the repo in Vercel — it auto-detects Vite.
3. `vercel.json` pins the build command and output dir, so no extra config needed.

---

## Files in the export kit

| File | Purpose |
|---|---|
| `index.html` | Standard Vite entry (mounts `#root`, `noindex` meta, LCE title) |
| `src/main.tsx` | Mounts `App.tsx` with `createRoot` + StrictMode |
| `vercel.json` | SPA fallback rewrite + security headers + asset caching |
| `public/robots.txt` | `Disallow: /` — keeps the tool out of search indexes |
| `tsconfig.json` / `tsconfig.node.json` | Enables `tsc --noEmit` typechecking |
| `.env.example` | Template for local `.env.local` and Vercel env vars |

---

## Verify before launch

- [ ] Step 1a and 1b complete — no pre-filled credentials, no OTP bypass in code
- [ ] `pnpm typecheck` passes
- [ ] `pnpm build` succeeds
- [ ] Deep links (e.g. `/preview/lesson/a/b/c`) load on hard refresh
- [ ] Sign-in works end-to-end including OTP delivery
- [ ] Supabase **Row Level Security** is enabled on every table
- [ ] R2 bucket CORS allows the Vercel domain for uploads

---

# Appendix A — `siteUrl()` share-link swap (full code)

Make reverts these edits, so apply them after export.

### 1. Add the helper to `src/utils/r2Upload.ts`

Insert right after the top `import` line:

```ts
const _env = (import.meta as any)?.env ?? {};
export const SITE_URL: string =
  (_env.VITE_SITE_URL || 'https://aura-lce.figma.site').replace(/\/$/, '');

export function siteUrl(path = ''): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
```

### 2. Add this import to each of the six components

```ts
import { siteUrl } from '../../utils/r2Upload';
```

Files: `ChapterEditor.tsx`, `QuizAuthorPage.tsx`, `ResourceDetail.tsx`,
`PracticeDetail.tsx`, `QuizBankPage.tsx`, `ObjectivesPage.tsx`.

### 3. Replace the six hardcoded URLs (before → after)

**`ChapterEditor.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/lesson/${subjectId}/${unitId}/${chapterId}` + (focusPartId ? `?part=${focusPartId}` : '');
// after
const url = siteUrl(`/preview/lesson/${subjectId}/${unitId}/${chapterId}`) + (focusPartId ? `?part=${focusPartId}` : '');
```

**`QuizAuthorPage.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/quizzes/${quizId}`;
// after
const url = siteUrl(`/preview/quizzes/${quizId}`);
```

**`ResourceDetail.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/resource/${resources[0].id}`;
// after
const url = siteUrl(`/preview/resource/${resources[0].id}`);
```

**`PracticeDetail.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/practice/${chapterId}`;
// after
const url = siteUrl(`/preview/practice/${chapterId}`);
```

**`QuizBankPage.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/quiz/${chapterId}`;
// after
const url = siteUrl(`/preview/quiz/${chapterId}`);
```

**`ObjectivesPage.tsx`**
```ts
// before
const url = `https://aura-lce.figma.site/preview/presentation/${subjectId}/${unitId}/${chapterId}?part=${partId}`;
// after
const url = siteUrl(`/preview/presentation/${subjectId}/${unitId}/${chapterId}?part=${partId}`);
```

---

# Appendix B — Code-split `src/app/routes.tsx` (full file)

Replace the entire contents of `src/app/routes.tsx` with this. Only the
structural shell (`RootLayout`, `ProtectedRoute`) and the logged-out landing
(`SignInPage`) stay eager; every other page becomes its own on-demand chunk.
Cuts the initial JS bundle from ~5 MB to ~0.9 MB.

```tsx
import { createBrowserRouter } from "react-router";
import { RootLayout } from "./components/RootLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { SignInPage } from "./components/SignInPage";

function lz<M extends Record<string, any>>(
  loader: () => Promise<M>,
  name: keyof M,
) {
  return async () => {
    const mod = await loader();
    return { Component: mod[name] };
  };
}

export const router = createBrowserRouter([
  { path: "/signin", Component: SignInPage },
  { path: "/change-password", lazy: lz(() => import("./components/ForceChangePasswordPage"), "ForceChangePasswordPage") },
  { path: "/preview/resource/:resourceId", lazy: lz(() => import("./components/ResourcePreviewPage"), "ResourcePreviewPage") },
  { path: "/preview/quiz/:chapterId", lazy: async () => { const { QuestionPreviewPage } = await import("./components/QuestionPreviewPage"); return { Component: () => <QuestionPreviewPage source="quizbank" /> }; } },
  { path: "/preview/practice/:chapterId", lazy: async () => { const { QuestionPreviewPage } = await import("./components/QuestionPreviewPage"); return { Component: () => <QuestionPreviewPage source="practice" /> }; } },
  { path: "/preview/quizzes/:quizId", lazy: async () => { const { QuestionPreviewPage } = await import("./components/QuestionPreviewPage"); return { Component: () => <QuestionPreviewPage source="quiz" /> }; } },
  { path: "/preview/presentation/:subjectId/:unitId/:chapterId", lazy: lz(() => import("./components/PresentationFramePage"), "PresentationFramePage") },
  { path: "/preview/lesson/:subjectId/:unitId/:chapterId", lazy: lz(() => import("./components/LearnDetail"), "LearnDetail") },
  {
    path: "/",
    Component: ProtectedRoute,
    children: [{
      path: "/",
      Component: RootLayout,
      children: [
      { index: true, lazy: lz(() => import("./components/ClassesPage"), "ClassesPage") },
      { path: "classes", lazy: lz(() => import("./components/ClassesGroupedPage"), "ClassesGroupedPage") },
      { path: "classes/:classId", lazy: lz(() => import("./components/ClassSubjectsPage"), "ClassSubjectsPage") },
      { path: "classes/:classId/subjects/:subjectId", lazy: lz(() => import("./components/SubjectPage"), "SubjectPage") },
      { path: "classes/:classId/subjects/:subjectId/quizzes", lazy: lz(() => import("./components/QuizListPage"), "QuizListPage") },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId", lazy: lz(() => import("./components/QuizAuthorPage"), "QuizAuthorPage") },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/results", lazy: lz(() => import("./components/QuizResultsPage"), "QuizResultsPage") },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/results/:studentId", lazy: lz(() => import("./components/QuizStudentReviewPage"), "QuizStudentReviewPage") },
      { path: "classes/:classId/subjects/:subjectId/quizzes/:quizId/import", lazy: lz(() => import("./components/ImportQuizQuestionsPage"), "ImportQuizQuestionsPage") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId", lazy: lz(() => import("./components/ChapterPlanDetail"), "ChapterPlanDetail") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit", lazy: lz(() => import("./components/ChapterEditor"), "ChapterEditor") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import", lazy: lz(() => import("./components/ImportPartsPage"), "ImportPartsPage") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-objectives", lazy: lz(() => import("./components/ImportObjectivesPage"), "ImportObjectivesPage") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-checkpoint", lazy: lz(() => import("./components/ImportCheckpointPage"), "ImportCheckpointPage") },
      { path: "classes/:classId/subjects/:subjectId/plan/:unitId/:chapterId/edit/import-read", lazy: lz(() => import("./components/ImportReadPage"), "ImportReadPage") },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId", lazy: lz(() => import("./components/ChapterEditor"), "ChapterEditor") },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportPartsPage"), "ImportPartsPage") },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-objectives", lazy: lz(() => import("./components/ImportObjectivesPage"), "ImportObjectivesPage") },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-checkpoint", lazy: lz(() => import("./components/ImportCheckpointPage"), "ImportCheckpointPage") },
      { path: "classes/:classId/subjects/:subjectId/learn/:unitId/:chapterId/import-read", lazy: lz(() => import("./components/ImportReadPage"), "ImportReadPage") },
      { path: "classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId", lazy: lz(() => import("./components/PracticeDetail"), "PracticeDetail") },
      { path: "classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportPracticeQuestionsPage"), "ImportPracticeQuestionsPage") },
      { path: "classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId", lazy: lz(() => import("./components/QuizBankPage"), "QuizBankPage") },
      { path: "classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportQuizBankPage"), "ImportQuizBankPage") },
      { path: "classes/:classId/subjects/:subjectId/resources/:unitId/:chapterId", lazy: lz(() => import("./components/ResourceDetail"), "ResourceDetail") },
      { path: "classes/:classId/subjects/:subjectId/resources/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportResourcesPage"), "ImportResourcesPage") },
      { path: "classes/:classId/subjects/:subjectId/bibliography", lazy: lz(() => import("./components/BibliographyPage"), "BibliographyPage") },
      { path: "classes/:classId/subjects/:subjectId/bibliography/:sourceId", lazy: lz(() => import("./components/BibliographyAuthorPage"), "BibliographyAuthorPage") },
      { path: "classes/:classId/subjects/:subjectId/bibliography/:sourceId/import", lazy: lz(() => import("./components/ImportBibliographyJsonPage"), "ImportBibliographyJsonPage") },
      { path: "classes/:classId/subjects/:subjectId/presentation/:unitId/:chapterId", lazy: lz(() => import("./components/PresentationFramePage"), "PresentationFramePage") },
      { path: "classes/:classId/subjects/:subjectId/:mode/import", lazy: lz(() => import("./components/ImportUnitsPage"), "ImportUnitsPage") },
      { path: "classes/:classId/subjects/:subjectId/:mode", lazy: lz(() => import("./components/TopicListPage"), "TopicListPage") },
      { path: "profile", lazy: lz(() => import("./components/ProfilePage"), "ProfilePage") },
      { path: "subjects", lazy: lz(() => import("./components/SubjectSelectionPage"), "SubjectSelectionPage") },
      { path: "subjects/:subjectId", lazy: lz(() => import("./components/SubjectPage"), "SubjectPage") },
      { path: "subjects/:subjectId/quizzes", lazy: lz(() => import("./components/QuizListPage"), "QuizListPage") },
      { path: "subjects/:subjectId/students", lazy: lz(() => import("./components/SubjectStudentsPage"), "SubjectStudentsPage") },
      { path: "subjects/:subjectId/students/:studentId", lazy: lz(() => import("./components/StudentDetailPage"), "StudentDetailPage") },
      { path: "subjects/:subjectId/leaderboard", lazy: lz(() => import("./components/SubjectLeaderboardPage"), "SubjectLeaderboardPage") },
      { path: "subjects/:subjectId/schedule", lazy: lz(() => import("./components/SchedulePage"), "SchedulePage") },
      { path: "subjects/:subjectId/quizzes/:quizId", lazy: lz(() => import("./components/QuizAuthorPage"), "QuizAuthorPage") },
      { path: "subjects/:subjectId/quizzes/:quizId/results", lazy: lz(() => import("./components/QuizResultsPage"), "QuizResultsPage") },
      { path: "subjects/:subjectId/quizzes/:quizId/results/:studentId", lazy: lz(() => import("./components/QuizStudentReviewPage"), "QuizStudentReviewPage") },
      { path: "subjects/:subjectId/quizzes/:quizId/import", lazy: lz(() => import("./components/ImportQuizQuestionsPage"), "ImportQuizQuestionsPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId", lazy: lz(() => import("./components/ChapterPlanDetail"), "ChapterPlanDetail") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit", lazy: lz(() => import("./components/ChapterEditor"), "ChapterEditor") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import", lazy: lz(() => import("./components/ImportPartsPage"), "ImportPartsPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-objectives", lazy: lz(() => import("./components/ImportObjectivesPage"), "ImportObjectivesPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives", lazy: lz(() => import("./components/ObjectivesPage"), "ObjectivesPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives/import", lazy: lz(() => import("./components/ImportObjectiveOverviewPage"), "ImportObjectiveOverviewPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/objectives/import-image", lazy: lz(() => import("./components/ImportObjectiveImagePage"), "ImportObjectiveImagePage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-checkpoint", lazy: lz(() => import("./components/ImportCheckpointPage"), "ImportCheckpointPage") },
      { path: "subjects/:subjectId/plan/:unitId/:chapterId/edit/import-read", lazy: lz(() => import("./components/ImportReadPage"), "ImportReadPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId", lazy: lz(() => import("./components/ChapterEditor"), "ChapterEditor") },
      { path: "subjects/:subjectId/study/:unitId/:chapterId", lazy: lz(() => import("./components/LearnDetail"), "LearnDetail") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportPartsPage"), "ImportPartsPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-objectives", lazy: lz(() => import("./components/ImportObjectivesPage"), "ImportObjectivesPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives", lazy: lz(() => import("./components/ObjectivesPage"), "ObjectivesPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives/import", lazy: lz(() => import("./components/ImportObjectiveOverviewPage"), "ImportObjectiveOverviewPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/objectives/import-image", lazy: lz(() => import("./components/ImportObjectiveImagePage"), "ImportObjectiveImagePage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-checkpoint", lazy: lz(() => import("./components/ImportCheckpointPage"), "ImportCheckpointPage") },
      { path: "subjects/:subjectId/learn/:unitId/:chapterId/import-read", lazy: lz(() => import("./components/ImportReadPage"), "ImportReadPage") },
      { path: "subjects/:subjectId/practice/:unitId/:chapterId", lazy: lz(() => import("./components/PracticeDetail"), "PracticeDetail") },
      { path: "subjects/:subjectId/quiz/:unitId/:chapterId", lazy: lz(() => import("./components/QuizBankPage"), "QuizBankPage") },
      { path: "subjects/:subjectId/quiz/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportQuizBankPage"), "ImportQuizBankPage") },
      { path: "subjects/:subjectId/practice/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportPracticeQuestionsPage"), "ImportPracticeQuestionsPage") },
      { path: "subjects/:subjectId/:mode/import", lazy: lz(() => import("./components/ImportUnitsPage"), "ImportUnitsPage") },
      { path: "subjects/:subjectId/resources/:unitId/:chapterId", lazy: lz(() => import("./components/ResourceDetail"), "ResourceDetail") },
      { path: "subjects/:subjectId/resources/:unitId/:chapterId/import", lazy: lz(() => import("./components/ImportResourcesPage"), "ImportResourcesPage") },
      { path: "subjects/:subjectId/bibliography", lazy: lz(() => import("./components/BibliographyPage"), "BibliographyPage") },
      { path: "subjects/:subjectId/bibliography/:sourceId", lazy: lz(() => import("./components/BibliographyAuthorPage"), "BibliographyAuthorPage") },
      { path: "subjects/:subjectId/bibliography/:sourceId/import", lazy: lz(() => import("./components/ImportBibliographyJsonPage"), "ImportBibliographyJsonPage") },
      { path: "subjects/:subjectId/:mode", lazy: lz(() => import("./components/TopicListPage"), "TopicListPage") },
      { path: "meet", lazy: lz(() => import("./components/MeetPage"), "MeetPage") },
      { path: "presentation", lazy: lz(() => import("./components/PresentationPage"), "PresentationPage") },
      { path: "subjects/:subjectId/presentation/:unitId/:chapterId", lazy: lz(() => import("./components/PresentationFramePage"), "PresentationFramePage") },
      {
        path: "*",
        Component: () => (
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-12 text-center">
            <h1 className="text-4xl font-bold text-slate-800 mb-4">Page Not Found</h1>
            <p className="text-slate-600 mb-8">The page you are looking for does not exist.</p>
            <a href="/" className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-600 transition-colors inline-block">
              Go Home
            </a>
          </div>
        ),
      },
    ]}],
  },
]);
```
