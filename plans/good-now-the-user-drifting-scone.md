# Plan: Stepwise AI Bibliography Structure — Isolated Feature

## Context
A completely separate AI-assisted workflow for designing a bibliography's Unit → Chapter → Topic → Heading structure. Three layers:

1. **`Aura_Bib_Prompts` table** — the teacher carefully crafts base prompts per generation type (unit/chapter/topic/heading). Managed from the Prompt Jobs page.
2. **`Aura_Bib_AI_Structure` table** — stores the AI-generated structure per source as a JSONB blob. Nothing here touches `final_structure` or any existing table.
3. **AI view in BibliographyAuthorPage** — third tab that renders AI structure, allows stepwise generation with inline editing. The teacher can apply the result to the manual builder or delete it.

At generation time: base prompt (from table) + context (full markdown + subject/grade + parent data) + teacher's inline custom prompt = what gets sent to Gemini.

---

## New Supabase Tables

### Table 1: `Aura_Bib_Prompts`
Stores crafted base prompts for each generation type.

```sql
CREATE TABLE Aura_Bib_Prompts (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  type       text        NOT NULL CHECK (type IN ('unit', 'chapter', 'topic', 'heading')),
  name       text        NOT NULL,
  prompt     text        NOT NULL,
  is_default boolean     NOT NULL DEFAULT false,
  created_by uuid        REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

One row can be marked `is_default = true` per type. When generating, the system fetches the default prompt for that type. If none exists, a hardcoded fallback prompt is used.

### Table 2: `Aura_Bib_AI_Structure`
One row per source. Stores the entire AI-generated tree as JSONB.

```sql
CREATE TABLE Aura_Bib_AI_Structure (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id  uuid        NOT NULL UNIQUE REFERENCES Aura_Source(id) ON DELETE CASCADE,
  structure  jsonb       NOT NULL DEFAULT '[]',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

**JSON shape stored in `structure`:**
```json
[{
  "id": "local-uid",
  "unit": "Unit title",
  "description": "Detailed pedagogical rationale…",
  "chapters": [{
    "id": "local-uid",
    "chapter": "Chapter title",
    "description": "…",
    "topics": [{
      "id": "local-uid",
      "title": "Topic title",
      "description": "…",
      "headings": [
        { "fileId": "…", "position": 42, "level": 2, "text": "…", "fileTitle": "…" }
      ]
    }]
  }]
}]
```

---

## Files to Create / Modify

| File | Change |
|---|---|
| `src/app/components/BibliographyPromptsPage.tsx` | **New** — CRUD for `Aura_Bib_Prompts`, 4 type sections |
| `src/app/components/AiPromptModal.tsx` | **New** — reusable inline custom-prompt modal |
| `src/app/components/PromptJobsPage.tsx` | Add "Bibliography AI" card linking to `/prompt-jobs/bibliography` |
| `src/app/components/BibliographyAuthorPage.tsx` | Add `'ai'` pageView, AI state, four AI functions, AI panel JSX |
| `src/app/routes.tsx` (or equivalent) | Add `/prompt-jobs/bibliography` route |

No existing interfaces, functions, DB tables, or `final_structure` logic are modified.

---

## Part A — `BibliographyPromptsPage.tsx` (New)

Route: `/prompt-jobs/bibliography`

### Layout
Four collapsible sections, one per type: **Unit Generation**, **Chapter Generation**, **Topic / Title Generation**, **Heading Selection**. Each section:
- Lists all prompts of that type (name + truncated prompt preview)
- Star/check button to set as default (clears `is_default` on others of same type first)
- Edit button → opens a drawer/modal with `name` field + large `prompt` textarea
- Delete button

### Prompt drawer fields
- **Name**: short label (e.g. "Standard Unit Prompt v1")
- **Type**: read-only badge showing which level this is for
- **Prompt**: large textarea — the teacher's full crafted base prompt

### DB calls
- `SELECT * FROM Aura_Bib_Prompts ORDER BY type, created_at`
- `INSERT / UPDATE / DELETE` on save/delete
- `UPDATE Aura_Bib_Prompts SET is_default = false WHERE type = $1` then `UPDATE … SET is_default = true WHERE id = $2` on set-default

---

## Part B — `PromptJobsPage.tsx` Addition

Add a sixth card to the AREAS grid:

```ts
{
  id: 'bibliography',
  title: 'Bibliography AI',
  subtitle: 'Structure Generation',
  description: 'Craft the base prompts that power AI-generated units, chapters, topics, and heading selection.',
  gradient: 'from-fuchsia-500 to-pink-500',
  textColor: 'text-fuchsia-600',
  icon: Wand2,
  illustration: <BookMarked size={80} className="absolute -bottom-4 -right-4 text-fuchsia-500/10 rotate-12" />,
}
```

`onClick`: `navigate('/prompt-jobs/bibliography')` — handled separately (not through the `PromptJobAreaPage` route since it has a custom interface).

---

## Part C — `AiPromptModal.tsx` (New)

```ts
interface AiPromptModalProps {
  open: boolean;
  title: string;
  placeholder: string;
  basePromptPreview?: string;  // shows which base prompt will be used (read-only, collapsible)
  loading: boolean;
  onConfirm: (customPrompt: string) => void;
  onClose: () => void;
}
```

Renders via `createPortal`. Shows:
- Title
- Optional collapsible "Base prompt" preview (from the fetched default prompt — helps the teacher see what's already set)
- Textarea for their additional custom instructions
- Cancel + Generate buttons

---

## Part D — `BibliographyAuthorPage.tsx` Changes

### 1. Extend `pageView` type
```ts
// 'builder' | 'content' now becomes:
'builder' | 'content' | 'ai'
```

### 2. New state
```ts
const [aiStructure, setAiStructure]             = useState<any[]>([]);
const [aiLoading, setAiLoading]                 = useState(true);
const [promptModal, setPromptModal]             = useState<{ title, placeholder, onConfirm } | null>(null);
const [promptLoading, setPromptLoading]         = useState(false);
const [generatingUnits, setGeneratingUnits]     = useState(false);
const [generatingChapterId, setGeneratingChapterId] = useState<string | null>(null);
const [generatingTopicId, setGeneratingTopicId]   = useState<string | null>(null);
const [generatingHeadingId, setGeneratingHeadingId] = useState<string | null>(null);
const [unitDescOpen, setUnitDescOpen]           = useState<string | null>(null);
const [chapterDescOpen, setChapterDescOpen]     = useState<string | null>(null);
const [topicDescOpen, setTopicDescOpen]         = useState<string | null>(null);
const [subjectContext, setSubjectContext]       = useState<{ name: string; grade: string | null } | null>(null);
const [bibPrompts, setBibPrompts]               = useState<Record<string, string>>({}); // type → prompt text
```

### 3. On mount: load AI structure + subject context + base prompts
```ts
// Load AI structure
useEffect(() => {
  if (!sourceId) return;
  supabase.from('Aura_Bib_AI_Structure').select('structure').eq('source_id', sourceId).maybeSingle()
    .then(({ data }) => { setAiStructure(Array.isArray(data?.structure) ? data.structure : []); setAiLoading(false); });
}, [sourceId]);

// Load subject context
useEffect(() => {
  if (!subjectId) return;
  supabase.from('Aura_Subjects').select('name, grade').eq('id', subjectId).maybeSingle()
    .then(({ data }) => { if (data) setSubjectContext(data); });
}, [subjectId]);

// Load default base prompts for all four types
useEffect(() => {
  supabase.from('Aura_Bib_Prompts').select('type, prompt').eq('is_default', true)
    .then(({ data }) => {
      if (data) setBibPrompts(Object.fromEntries(data.map(r => [r.type, r.prompt])));
    });
}, []);
```

### 4. Save AI structure helper (upsert to DB)
```ts
const saveAiStructure = async (next: any[]) => {
  setAiStructure(next);
  await supabase.from('Aura_Bib_AI_Structure')
    .upsert({ source_id: sourceId, structure: next, updated_at: new Date().toISOString() },
             { onConflict: 'source_id' });
};
```

### 5. Delete AI structure
```ts
const deleteAiStructure = async () => {
  await supabase.from('Aura_Bib_AI_Structure').delete().eq('source_id', sourceId);
  setAiStructure([]);
};
```

### 6. Apply to Builder (no DB write)
```ts
const applyAiToBuilder = () => {
  restoreUnits(aiStructure);  // existing function, untouched
  setPageView('builder');
};
```

### 7. Shared markdown loader (reuses existing `getMarkdown`)
```ts
const loadAllMarkdown = async () => {
  const map = new Map<string, string>();
  for (const f of files.filter(f => f.markdown_storage_path && f.heading_index?.length)) {
    try { map.set(f.id, await getMarkdown(f.id)); } catch {}
  }
  return map;
};
```

### 8. Four AI functions (all call `gemini-chat` edge function)

**`runGenerateUnits(customPrompt)`**
- Prompt = `bibPrompts['unit']` (base) + subject + grade + full markdown per file + custom prompt
- Expected output: `[{ "unit": string, "description": string }]`
- Action: `saveAiStructure(result.map(u => ({ id: uid(), unit: u.unit, description: u.description, chapters: [] })))`

**`runGenerateChapters(unit, customPrompt)`**
- Prompt = `bibPrompts['chapter']` + subject + grade + unit title + unit description + full markdown + custom prompt
- Expected output: `[{ "chapter": string, "description": string }]`
- Action: patch that unit's chapters in `aiStructure`, call `saveAiStructure`

**`runGenerateTopics(unit, chapter, customPrompt)`**
- Prompt = `bibPrompts['topic']` + subject + grade + unit data + chapter data + full markdown + custom prompt
- Expected output: `[{ "title": string, "description": string }]`
- Action: patch that chapter's topics, call `saveAiStructure`

**`runGenerateHeadings(unit, chapter, topic, customPrompt)`**
- Prompt = `bibPrompts['heading']` + subject + grade + unit + chapter + topic data + full markdown + heading catalogue (from `allHeadings`, already in memory) + custom prompt
- Expected output: `[{ "fileId", "position", "level", "text", "fileTitle" }]`
- Action: patch that topic's headings, call `saveAiStructure`

### 9. Toolbar wand button
Added to sticky toolbar. Disabled when `!online || !anyReady || anyProcessing || generatingUnits`:
```tsx
<motion.button onClick={() => openPrompt('Generate Units', 'e.g. Focus on practical applications…',
    async (p) => { setGeneratingUnits(true); await runGenerateUnits(p); setGeneratingUnits(false); setPageView('ai'); })}
  disabled={!online || !anyReady || anyProcessing || generatingUnits}
  className="… bg-gradient-to-br from-fuchsia-500 to-pink-500 …">
  {generatingUnits ? <Loader2 size={17} className="animate-spin" /> : <Wand2 size={17} strokeWidth={2.5} />}
</motion.button>
```

### 10. AI View (`pageView === 'ai'`)
Third tab. Reads only from `aiStructure`. No connection to existing builder state.

**Top action bar:**
- "AI Structure" heading with fuchsia Wand2 badge
- "Apply to Builder" (indigo) → `applyAiToBuilder()`
- "Delete" (rose) → `deleteAiStructure()` after confirm

**Unit cards:**
- Editable title input (saves to `aiStructure` on change)
- `AlignLeft` button → inline description textarea (editable)
- `Sparkles` button → `openPrompt('Generate Chapters for "…"', …, runGenerateChapters)` — shows spinner when `generatingChapterId === unit.id`

**Chapter cards (inside each unit):**
- Editable title + `AlignLeft` description button
- `Sparkles` button → `openPrompt('Generate Topics for "…"', …, runGenerateTopics)`

**Topic cards (inside each chapter):**
- Editable title + `AlignLeft` description button
- `Sparkles` button → `openPrompt('Find Headings for "…"', …, runGenerateHeadings)`
- Heading pills listed below (read-only — shows heading text)

### 11. Tab switcher update
Add third tab button: `<Wand2 size={13} /> AI Structure` with a fuchsia dot indicator when `aiStructure.length > 0`.

---

## Lucide Imports
Add `Wand2`, `AlignLeft` to `BibliographyAuthorPage.tsx` imports.
Add `Wand2`, `BookMarked` to `PromptJobsPage.tsx` imports.

---

## Prompt Composition Pattern
For every generation call the final prompt sent to Gemini is:
```
[base prompt from Aura_Bib_Prompts — the teacher's carefully crafted system instructions]

CONTEXT:
Subject: {name}, {grade}
Files: {list}
[full markdown per file]
[parent-level data — unit/chapter/topic title + description as applicable]
[heading catalogue — for heading generation only]

ADDITIONAL TEACHER INSTRUCTIONS:
{customPrompt from modal textarea}

OUTPUT: Return ONLY a valid JSON array. No markdown fences. No commentary.
[expected JSON shape]
```

If no default base prompt exists for a type, a minimal hardcoded fallback is used so generation still works even before the teacher has set up their prompts.

---

## Verification
1. Go to Prompt Jobs → Bibliography AI card → create a "Unit Generation" prompt, mark as default
2. Go to a bibliography source with parsed files → toolbar wand button → prompt modal shows base prompt preview + custom prompt textarea → Generate
3. AI tab auto-activates, unit cards appear with titles and descriptions
4. Click description button on a unit → editable textarea with AI description
5. Click Sparkles on a unit → chapters generated for just that unit
6. Click Sparkles on a chapter → topics appear; click Sparkles on a topic → headings assigned
7. Reload page → AI structure restored from `Aura_Bib_AI_Structure` (separate from `final_structure`)
8. Click "Apply to Builder" → builder tab activates, units populated, normal Save flow works
9. Click "Delete" → AI structure cleared; builder tab untouched
10. Offline → all AI buttons disabled; description editing still works
