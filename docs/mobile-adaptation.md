# Mobile-Responsive Adaptation Guide

A complete catalog of every pattern this app (AuraOCE teacher) uses to behave
well on phones and small screens — written so the same techniques can be
re-applied verbatim to a sibling student app (or any new React + Tailwind v4
app).

Each section names the pattern, gives the rule of thumb, shows a working
snippet from the codebase with the file/line origin, and notes the gotchas
that bit us during this project.

---

## 0. Frame setup — make the web app feel native

Done once in `src/app/App.tsx`. These pieces are global; do them before you
touch any page.

### 0.1 Zoom lock

Phones treat web pages as zoomable documents by default. To make the app feel
like an installed app, lock the viewport scale to 1 *and* block iOS Safari's
pinch + double-tap gestures (which ignore `user-scalable=no`).

```tsx
// src/app/App.tsx:20-53
useEffect(() => {
  const content =
    'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover';
  let meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
  if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.appendChild(meta); }
  meta.content = content;

  // iOS Safari ignores user-scalable=no — block gesture + double-tap zoom too.
  const blockGesture = (e: Event) => e.preventDefault();
  let lastTouch = 0;
  const blockDoubleTap = (e: TouchEvent) => {
    const now = Date.now();
    if (now - lastTouch <= 300) e.preventDefault();
    lastTouch = now;
  };
  document.addEventListener('gesturestart', blockGesture);
  document.addEventListener('gesturechange', blockGesture);
  document.addEventListener('gestureend', blockGesture);
  document.addEventListener('touchend', blockDoubleTap, { passive: false });
  // ... cleanup
}, []);
```

`viewport-fit=cover` lets the layout flow into iPhone safe-area insets; pair
with `env(safe-area-inset-*)` if you start placing UI flush to the bottom edge.

### 0.2 First-paint flash suppression

Motion's `initial={{ opacity: 0 }}` animations briefly flash the un-animated
state on slow phones because CSS paints before React mounts. The fix is a
synchronous `preload` class on `<html>` plus a CSS rule that disables all
transitions until React removes the class after the first paint.

```tsx
// src/app/App.tsx:7-18
if (typeof document !== 'undefined' && !document.documentElement.classList.contains('preload')) {
  document.documentElement.classList.add('preload');
}
useEffect(() => {
  const id = requestAnimationFrame(() => {
    requestAnimationFrame(() => document.documentElement.classList.remove('preload'));
  });
  return () => cancelAnimationFrame(id);
}, []);
```

```css
/* src/styles/globals.css */
html.preload *,
html.preload *::before,
html.preload *::after {
  transition: none !important;
  animation-duration: 0s !important;
  animation-delay: 0s !important;
}
* { -webkit-tap-highlight-color: transparent; }
```

The `-webkit-tap-highlight-color` rule also kills the gray flash that fires on
every tap on Android Chrome and iOS Safari.

---

## 1. Breakpoint vocabulary

Tailwind v4 defaults — used consistently across the app:

| Token   | Min     | Meaning in this app             |
| ------- | ------- | ------------------------------- |
| (none)  | 0       | Phone (single column, dense)    |
| `sm:`   | 640 px  | Large phone / small tablet      |
| `md:`   | 768 px  | The desktop / mobile boundary   |
| `lg:`   | 1024 px | Laptop                          |
| `xl:`   | 1280 px | Desktop                         |

**Rule:** treat `md:` as the desktop/mobile split. Anything below `md:` is
"mobile". Almost every adaptation in this guide is gated by `md:hidden` /
`hidden md:flex` / a `md:` modifier.

`sm:` is used sparingly for compact-phone tweaks (e.g. the practice
authoring's second stats toolbar shows at `sm:hidden`).

---

## 2. Mobile-first layout primitives

### 2.1 Capped page width with growing padding

Every top-level page wraps content in:

```tsx
<div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
```

Horizontal padding doubles past `md:`; vertical padding grows similarly. This
keeps phone content edge-comfortable while giving desktop room to breathe. Use
the same wrapper on every new page.

### 2.2 Header pattern — stack on mobile, row on desktop

Every page header (hero block with title + controls on the right) uses the
same shape:

```tsx
<div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
  <div className="flex items-center gap-4 md:gap-6">{/* icon + title */}</div>
  <div className="hidden md:flex ...">{/* desktop controls */}</div>
</div>
```

On phones the title and controls stack; on tablets they sit on one row. See
`SubjectLeaderboardPage.tsx:113`, `SubjectPage.tsx:197`,
`TaskListPage.tsx:466`, etc. — at least 12 pages follow this exact shape.

### 2.3 Header icon and typography ramp

```tsx
<div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl ...">
  <Trophy size={32} className="md:w-10 md:h-10" />
</div>
<h1 className="text-3xl md:text-4xl font-extrabold ...">Leaderboard</h1>
<p className="text-base md:text-lg ...">Top performers</p>
```

Mobile gets the smaller of each pair. Apply consistently so titles and section
icons stay visually weighted across pages.

### 2.4 Card grid

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20 md:pb-0">
```

The `pb-20 md:pb-0` clears space for the floating action button on phones (see
§7 — FAB cluster).

### 2.5 Form field stacking

When desktop has two fields side-by-side, phones get one column. Use
`grid-cols-1 md:grid-cols-2`:

```tsx
<div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
  <FieldA /> <FieldB />
</div>
```

We had a regression where some forms used `flex-row` without wrapping, causing
overlapping inputs on phones. Always reach for the grid pattern, not flex, for
field layouts.

---

## 3. Visibility toggles (≈60 sites in this app)

Show/hide whole regions via `*:hidden` instead of `useMediaQuery`. Static
markup, SSR-safe, no flash on hydration.

| Class                | Behavior                              | Example                 |
| -------------------- | ------------------------------------- | ----------------------- |
| `md:hidden`          | Show only on phones                   | Compact period selector |
| `hidden md:flex`     | Show only on tablet+ (as flex)        | Desktop period selector |
| `hidden md:inline`   | Show only on tablet+ inline           | Status pill text label  |
| `sm:hidden`          | Show only on the smallest phones      | Practice 2nd toolbar    |
| `md:hidden flex`     | Show as flex on phones, hide on md+   | Mobile-only icon button |

**Pattern: dual-rendered controls.** When the same control needs different
density on phone vs desktop, render it twice with mirrored visibility:

```tsx
{/* Desktop: full text pill bar */}
<div className="hidden md:flex bg-slate-100 p-1.5 rounded-2xl">
  {periods.map(p => (
    <button key={p} className="px-5 py-2.5 text-base">
      {p === 'WEEK' ? 'Weekly' : p === 'MONTH' ? 'Monthly' : 'All Time'}
    </button>
  ))}
</div>

{/* Mobile: compact letters inside the next card */}
<div className="md:hidden flex bg-slate-100 p-1 rounded-xl mb-8 w-fit ml-auto">
  {periods.map(p => (
    <button key={p} className="px-3 py-1.5 text-sm">
      {p === 'WEEK' ? 'W' : p === 'MONTH' ? 'M' : 'A'}
    </button>
  ))}
</div>
```

Used in `SubjectLeaderboardPage` (W/M/A) and `StudentDetailPage` (D/W/M and
W/M/A on different sections).

---

## 4. List rows — the single hardest pattern

List rows on `TaskListPage`, `QuizListPage`, `MeetPage`, `SchedulePage`,
`SubjectStudentsPage`, `TopicListPage` carry: icon, title, 3-5 metadata
fields, a status pill, and an action menu (edit / duplicate / delete). All
of that does not fit on a 360 px phone. The pattern uses **three tools**:

1. Strip secondary metadata via `hidden md:flex`.
2. Replace stripped metadata with a `<MoreInfoPopover>` on `md:hidden`.
3. Collapse inline action buttons into a hamburger via `<RowActionMenu>`.

### 4.1 Metadata stripping + MoreInfoPopover

```tsx
{/* TaskListPage row metadata */}
<div className="mt-1">
  {/* Desktop: full metadata inline */}
  <div className="hidden md:flex items-center flex-wrap gap-3 text-[10px] text-slate-400 font-medium">
    <span className="flex items-center gap-1"><Calendar size={10} /> Starts {fmtDate(q.date)} · {time}</span>
    <span className="w-1 h-1 rounded-full bg-slate-300" />
    <span className="flex items-center gap-1"><CalendarX size={10} /> Due {fmtDate(q.deadline)}</span>
  </div>

  {/* Mobile: same fields behind a popover */}
  <div className="md:hidden">
    <MoreInfoPopover title={q.title}>
      <p className="flex items-center gap-1.5"><Calendar size={12} /> Starts {fmtDate(q.date)} · {time}</p>
      <p className="flex items-center gap-1.5"><CalendarX size={12} /> Due {fmtDate(q.deadline)}</p>
    </MoreInfoPopover>
  </div>
</div>
```

`MoreInfoPopover` (full source in `src/app/components/MoreInfoPopover.tsx`)
renders a portal modal sheet that:

- Pins to the **bottom** on phones (`items-end sm:items-center`) for thumb
  reach.
- Locks body scroll while open.
- Closes on `Escape`, backdrop tap, and the explicit close X.
- Caps at `max-w-sm` so it never feels balloon-y on tablets.

**Rule:** the moment a card has more than two metadata fields you cannot show
on a 360 px viewport, reach for `MoreInfoPopover`.

### 4.2 Status pills — hide label, keep icon

Phones don't have horizontal room for a pill like `⏱ Pending`. Drop the label
on phones; keep the colored icon dot:

```tsx
<span className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-full ...`}>
  <PillIcon size={12} /> <span className="hidden sm:inline">{tf.label}</span>
</span>
```

Some pages remove the pill entirely on phones (it moves to MoreInfoPopover):
`TaskListPage.tsx`, `QuizListPage.tsx`, `SchedulePage.tsx`.

### 4.3 Action menu — hamburger on phones, inline icons on desktop

`RowActionMenu` (`src/app/components/RowActionMenu.tsx`) is the single
component used by every row that has edit/duplicate/delete actions. It
renders inline icon buttons by default; below the chosen breakpoint, it
collapses into a `MoreVertical` hamburger that opens a portal dropdown.

```tsx
<RowActionMenu
  size="sm"
  inlineAt="md"           // inline above md:, hamburger below
  actions={[
    { icon: <Pencil size={13} />,   label: 'Edit',      onClick: () => openEdit(q) },
    { icon: <Copy size={13} />,     label: 'Duplicate', onClick: () => openDuplicate(q) },
    { icon: <Trash2 size={13} />,   label: 'Delete',    tone: 'danger', onClick: () => setDeleteTarget(q) },
  ]}
/>
```

It also supports `submenu` — a nested second menu, used on `QuizListPage`
where the hamburger contains a "View questions" item that opens a sub-menu
listing each question. The submenu uses a back-button row at the top.

Internally it portals into `document.body` with `position: fixed`, recomputes
position on scroll/resize, closes on outside-click + Escape, and uses
`aria-haspopup="menu"` / `aria-expanded` for SR users.

### 4.4 The "row icon + info as link" pattern

Rows are clickable as a whole but contain interactive children
(MoreInfoPopover, RowActionMenu). You **cannot** wrap a row in `<button>`
because that creates invalid nested-interactives HTML on mobile (the popover
button is inside the row button).

Instead, the icon + info area gets `role="link"` + `tabIndex={0}` + a keydown
handler:

```tsx
<div
  role="link"
  tabIndex={0}
  onClick={() => navigate(href)}
  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(href); } }}
  aria-label={`Open ${q.title}`}
  className="flex-1 min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
>
  {/* title, subtitle, MoreInfoPopover */}
</div>
```

The action cluster gets `onClick={e => e.stopPropagation()}` so its buttons
don't trigger the row navigation. See `TaskListPage.tsx:589-628` and
`QuizListPage.tsx:521-561`.

---

## 5. Authoring (editor) pages — the two-toolbar pattern

Authoring pages (`PracticeDetail`, `QuizAuthorPage`, `TaskAuthorPage`,
`ChapterEditor`) have a sticky toolbar carrying: stat tiles (question count,
correct count, etc.), a duration input, Save, Import-JSON, Add-question. On
phones, the stat tiles do not fit alongside the action buttons.

**Solution:** split the toolbar into two rows on phones, single row on tablet+.

```tsx
<div className="sticky top-3 z-30 mb-6">
  {/* Row 1: stats (desktop only) + action buttons (always) */}
  <div className="bg-white/85 backdrop-blur-xl rounded-2xl border ... p-2 flex items-center gap-2 flex-wrap">
    <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
      {stats.map(s => <StatTile {...s} />)}
    </div>
    {/* duration input, Save, Import, Add — always visible */}
  </div>

  {/* Row 2: mobile stats toolbar */}
  <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border ... p-2 flex items-center gap-1 overflow-x-auto">
    {stats.map(s => (
      <div key={s.label} className="flex-1 min-w-0 justify-center ...">
        {s.icon}{s.value}  {/* icon + number only, no label */}
      </div>
    ))}
  </div>
</div>
```

See `PracticeDetail.tsx:480-555`. The desktop tile shows icon + value + label;
the mobile tile drops the label and uses `flex-1` so all tiles share width
evenly.

### 5.1 Correct-answer badge inside option vs outside

On desktop, the correct-answer badge sits outside the option pill at the
right end. On phones the row is too tight — move the badge inside the option
shape using a `BadgeCheck` icon:

```tsx
// PracticeDetail.tsx:160
{isCorrect && (
  <BadgeCheck size={18} strokeWidth={2.5} className="ml-auto flex-shrink-0 text-emerald-600" />
)}
```

(In QuizAuthorPage/ChapterEditor this same pattern shows up — apply uniformly.)

---

## 6. Navbar — packing right-cluster controls on phones

The navbar has three regions: brand (left), `ReplayButton` (walkthrough
trigger, normally center), avatar + menu (right). On phones, center-region
controls have nowhere to live — pull them into the right cluster.

```tsx
{/* Desktop: replay in center */}
<div className="hidden sm:flex flex-1 ml-40 items-center justify-center">
  <ReplayButton />
</div>

{/* Right cluster */}
<div className="flex items-center gap-2 sm:gap-6">
  {/* Mobile-only replay, jammed against the avatar */}
  <div className="sm:hidden">
    <ReplayButton />
  </div>
  <div className="flex items-center gap-3 pl-3 sm:pl-6 sm:border-l border-slate-200">
    {/* avatar */}
  </div>
</div>
```

Note the conditional border-left (`sm:border-l`) — divider only appears at
tablet+, since on phone the controls sit shoulder-to-shoulder.

Hide the teacher name on phones; the avatar is enough:

```tsx
<div className="text-right hidden sm:block">
  <p className="text-sm font-bold">{teacherName}</p>
  <p className="text-xs ...">Teacher</p>
</div>
```

---

## 7. Floating action button (FAB) for primary creation

List pages put a circular gradient FAB at the bottom-right on phones — same
position iOS Mail / Twitter use. Pages: `TaskListPage`, `QuizListPage`,
`SchedulePage`.

```tsx
<motion.button
  type="button"
  data-tour="tasks-fab"
  onClick={openForm}
  whileTap={{ scale: 0.92 }}
  className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-2xl shadow-xl shadow-indigo-300
             bg-gradient-to-br from-indigo-600 to-violet-600 text-white
             flex items-center justify-center md:hidden"
  aria-label="Add task"
>
  <Plus size={24} strokeWidth={3} />
</motion.button>
```

The desktop version is an inline "+ Add Task" button in the header
(`hidden md:inline-flex`). Each page's content grid uses `pb-20 md:pb-0` so
the FAB never covers the last row.

---

## 8. Modal sheets — phone-first

All modals (form dialogs, delete-confirms, JSON import) use the same shape:

```tsx
<AnimatePresence>
  {open && (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={() => setOpen(false)}                  // backdrop closes
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        onClick={e => e.stopPropagation()}            // content does not close
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl ..."
      >
        {/* content */}
      </motion.div>
    </motion.div>
  )}
</AnimatePresence>
```

Always include:
- `e.stopPropagation()` on content (else taps inside close the modal).
- `Escape` keydown to close (and `document.body.style.overflow = 'hidden'`
  while open — see `MoreInfoPopover` for the cleanup pattern).
- Spring slide-up animation, not fade — feels closer to a native sheet.
- `p-4` on the backdrop so the panel never touches viewport edges on tiny
  phones.

`JsonImportSheet` goes further and slides `y: '100%'` → `y: 0`, mimicking an
iOS action sheet:

```tsx
<motion.div
  initial={{ y: '100%' }}
  animate={{ y: 0 }}
  exit={{ y: '100%' }}
  transition={{ type: 'spring', stiffness: 320, damping: 34 }}
>
```

---

## 9. Walkthrough tooltip — never overlap the highlight

The product tour highlights an element with a glowing ring and shows a
tooltip with copy. On a phone the tooltip easily covers the very element it
describes. The placement algorithm in `src/app/walkthrough/placement.ts`
solves this by:

1. Trying `below`, `above`, `right`, `left` in order; picking the first that
   fits the viewport with at least 12 px margin.
2. If nothing fits (phone, large highlight) — never overlap. Pick whichever
   side has more room (above vs below), pin the tooltip flush against that
   viewport edge, leave the highlight visible.

If you build a tour, copy this algorithm — naive "always below" will hide
the target on phones.

---

## 10. Touch targets & focus

- Minimum interactive size: `h-8` (32 px), preferred `h-10` / `h-11` (40–44
  px), matches Apple HIG 44 pt and Material 48 dp.
- Avatar buttons / FAB: `w-11 h-11` to `w-14 h-14`.
- `RowActionMenu` hamburger: `w-9 h-9` (sm) or `w-10 h-10` (md).
- Every clickable card or button carries
  `focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`.
  Phones with keyboards / switch-control users need a visible focus ring.

---

## 11. Animation tuning for phones

- Per-item entrance: `transition={{ delay: 0.05 * index }}`. Caps at <1 s for
  20-item lists, never blocks interaction.
- `whileTap={{ scale: 0.95 }}` on every primary button — short, springy,
  feels native on touch.
- `motion/react`, not `framer-motion` (same library, new name; import from
  `motion/react`).
- Skeleton loaders: every loading state has a matching skeleton in
  `Skeleton.tsx` (SkeletonRow, SkeletonCard, SkeletonLeaderboard,
  SkeletonUnitCard, ...). Use the shimmer keyframe already in `globals.css`:
  ```css
  @keyframes shimmer { 100% { transform: translateX(100%); } }
  ```

---

## 12. Specific page recipes (one-line each)

- **SubjectStudentsPage** — strip the email row and the progress percentage
  number on phones; keep avatar + name + status. Row click = navigate.
- **StudentDetailPage** — Current/Best streak tiles get a compact mobile
  redesign (smaller stat cards, no card chrome). Period switcher (W/M/A) is
  dual-rendered: inline with the title `md:hidden`, full pill `hidden md:flex`
  in the controls cluster.
- **SubjectLeaderboardPage** — period bar dual-rendered. Podium scales:
  `w-16 h-16 md:w-20 md:h-20`. Podium bars: `h-32 md:h-40` for #1, etc.
- **SchedulePage** — meeting description goes into `MoreInfoPopover` on
  phones; timeframe pill hidden on phones.
- **TaskListPage / QuizListPage** — apply §4 (metadata strip + MoreInfo +
  RowActionMenu) and §7 (FAB).
- **PracticeDetail / QuizAuthorPage / TaskAuthorPage / ChapterEditor** —
  apply §5 (two-toolbar) and §5.1 (badge inside option).
- **ChapterPlanDetail** — drop the uppercase "PLAN" eyebrow label on phones
  (eats vertical space, redundant with the section icon).
- **SubjectSelectionPage** — skeleton stat tiles render at mobile-only
  density to match the actual subject cards' phone layout.

---

## 13. What this app does NOT do (and you probably shouldn't either)

- **No device sniffing.** Everything is breakpoint-driven, not
  `userAgent`-driven.
- **No separate mobile route tree.** One React tree, one router, one set of
  pages.
- **No PWA manifest / install prompt yet.** The zoom lock + tap-highlight
  rules are enough to make it feel installed.
- **No bottom tab bar.** Sticky top navbar + per-page FAB cover both form
  factors. A bottom tab bar would shadow the FAB on phones.
- **No virtualization.** Lists stay <100 rows; index-keyed maps are fine in
  this codebase because rows are not user-reorderable.
- **No `useMediaQuery`.** Tailwind `*:hidden` toggles only — no JS-driven
  reflows, no flash on hydration.

---

## 14. Checklist for porting these patterns to a sibling app

Use this exact order — earlier items are dependencies of later ones.

1. Copy the App.tsx zoom-lock and preload-class blocks (§0).
2. Copy the `globals.css` rules (tap-highlight, `html.preload`, shimmer
   keyframe).
3. Adopt the breakpoint convention: `md:` is the desktop/mobile split (§1).
4. Wrap every page with `max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8` (§2.1).
5. Build the standard header shape `flex flex-col md:flex-row …` (§2.2).
6. Copy `src/app/components/MoreInfoPopover.tsx` verbatim (§4.1).
7. Copy `src/app/components/RowActionMenu.tsx` verbatim (§4.3).
8. Adopt the row pattern — `role="link"` + `tabIndex={0}` + keydown for the
   clickable area, stopPropagation cluster for the actions (§4.4).
9. For authoring pages, use the two-toolbar split (§5).
10. For list pages with creation, add the FAB (§7) and `pb-20 md:pb-0` on
    the grid above it.
11. For every modal, use the spring-slide-up shape with backdrop close +
    Escape + body-scroll-lock (§8).
12. If you build a guided tour, port `placement.ts` (§9).
13. Maintain the touch-target floor (`h-8` min, `h-10`/`h-11` preferred) and
    always add `focus-visible:ring-2 focus-visible:ring-indigo-500` (§10).
14. Use Tailwind `*:hidden` toggles for all "show X on phone only" needs —
    never `useMediaQuery` (§3).

If you do steps 1–8 first, the rest of the app falls into place quickly
because every list page in the teacher app is built from the same row
ingredients.
