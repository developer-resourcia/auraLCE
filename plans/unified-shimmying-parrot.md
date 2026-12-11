# Bibliography Heading Level Filter — Plan

## Context
The heading panel in BibliographyAuthorPage currently shows all heading levels (H1–H6) from every parsed file. Users want control over which levels are visible — for example, working only at H1/H2 granularity while having H3+ absorbed into the H2 content slice. The filter is purely a UI concern; the DB, edge function, and `sliceSection` logic are untouched.

---

## Behaviour

- **Default:** all heading levels present in the current source's files are shown (no levels hidden on load)
- **Available levels:** derived dynamically — the union of all distinct `level` values across all `heading_index` arrays in `files`. If no file has an H4, H4 never appears in the dropdown.
- **Filter is local state only** — no persistence to DB, no re-parsing required
- **`sliceSection` is unchanged** — H3+ content is naturally absorbed into whichever checked level sits above it

---

## Implementation

### 1. Derive available levels
```ts
const availableLevels = useMemo(() =>
  [...new Set(files.flatMap(f => (f.heading_index ?? []).map(h => h.level)))].sort(),
[files]);
```

### 2. Level filter state
```ts
// null = "all levels shown" (default); Set = explicit selection
const [levelFilter, setLevelFilter] = useState<Set<number> | null>(null);
const [levelFilterOpen, setLevelFilterOpen] = useState(false);
const levelFilterRef = useRef<HTMLDivElement>(null);
```

### 3. Filter `allHeadings`
In the existing `allHeadings` useMemo, add one filter line:
```ts
.filter(h => levelFilter === null || levelFilter.has(h.level))
```

### 4. The filter button — placement
Goes in the heading panel toolbar, next to the existing file-filter cycle button. Uses the `Layers` icon from lucide-react (already imported). Shows a small violet indicator dot when any level is hidden.

### 5. The dropdown UI
A small popover anchored below the button. Closes on outside click (same `useRef` + `mousedown` pattern already used in the file).

Each row:
```
☑  H1   (12 headings)
☑  H2   (34 headings)
☐  H3   (8 headings)
```
- Checkbox toggles that level in/out of `levelFilter`
- Count of headings at each level for quick orientation
- "All" / "Clear" convenience links at the top of the dropdown
- When all levels are checked (or filter is null), button shows in default state; when any level is hidden, indicator dot appears

---

## Files to Modify

- **`src/app/components/BibliographyAuthorPage.tsx`** only — all changes are self-contained:
  - Add `availableLevels` memo
  - Add `levelFilter`, `levelFilterOpen`, `levelFilterRef`
  - Patch `allHeadings` memo with the level filter
  - Add outside-click handler for `levelFilterRef` alongside existing dropdown handlers
  - Add filter button + dropdown JSX in the heading panel toolbar

No edge function changes. No DB schema changes. No new files.

---

## Verification
1. Upload (or open existing) a file with mixed H1–H4 headings → all 4 levels appear checked in the dropdown
2. Uncheck H3 and H4 → those headings disappear from the panel; clicking an H2 heading still shows H3/H4 content inside the preview slice
3. Click "Clear" → no headings shown; click "All" → all return
4. Indicator dot appears on the button when any level is hidden; disappears when all are shown
5. The file-filter (existing) and level-filter work independently and compose correctly
