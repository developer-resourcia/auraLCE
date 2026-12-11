import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Braces } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import { supabase } from '../../utils/supabase/client';


const SAMPLE_UNITS_JSON = `[
  {
    "title": "Unit 1: Fractions",
    "chapters": [
      {
        "title": "Making a Whole",
        "description": "Learn how equal parts come together to form one whole, using everyday objects like pizzas, chocolate bars, and paper folds.",
        "objectives": [
          "Identify equal parts of a whole",
          "Combine fractional parts to make 1",
          "Recognise halves, thirds, and quarters in real objects"
        ],
        "prerequisites": [
          "Counting from 1 to 20",
          "Recognising basic 2D shapes"
        ]
      },
      {
        "title": "Parts of a Whole",
        "description": "Break a whole into equal parts and name each part as a fraction.",
        "objectives": [
          "Write fractions for shaded parts of a shape",
          "Compare two simple fractions using pictures"
        ],
        "prerequisites": [
          "Understanding of 'equal parts'"
        ]
      }
    ]
  },
  {
    "title": "Unit 2: Measurement",
    "chapters": [
      {
        "title": "Length and Distance",
        "description": "Measure objects using centimetres and metres with rulers and tape measures.",
        "objectives": [
          "Estimate lengths in cm and m",
          "Use a ruler to measure to the nearest cm"
        ],
        "prerequisites": [
          "Counting in 10s up to 100"
        ]
      }
    ]
  }
]`;

export const ImportUnitsPage: React.FC = () => {
  const { subjectId, mode: modeParam } = useParams<{subjectId: string; mode: string }>();
  const navigate = useNavigate();
  const [subjectName, setSubjectName] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const returnTo = `/subjects/${subjectId}/${modeParam ?? 'plan'}`;

  useEffect(() => {
    if (!subjectId) { setNotFound(true); return; }
    supabase
      .from('Aura_Subjects')
      .select('name')
      .eq('id', subjectId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) setNotFound(true);
        else setSubjectName(data.name);
      });
  }, [subjectId]);

  if (notFound) {
    return <div className="p-8 text-center text-slate-500">Subject not found</div>;
  }
  if (!subjectName) {
    return <div className="p-8 text-center text-slate-400">Loading…</div>;
  }

  const handleSubmit = async (text: string, mode: 'append' | 'replace') => {
    // 1. Parse and validate JSON
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      throw new Error('Invalid JSON — check for missing brackets, quotes, or commas.');
    }
    const units = Array.isArray(parsed) ? parsed : [parsed];
    const invalid = units.find((u: any) => typeof u?.title !== 'string');
    if (invalid !== undefined) {
      throw new Error('Each unit must have a "title" string field.');
    }

    if (!subjectId) throw new Error('Subject not found in database');
    const realSubjectId = subjectId;

    // 3. If "Replace all", delete existing units for this subject
    if (mode === 'replace') {
      const { error: deleteErr } = await supabase
        .from('Aura_Units')
        .delete()
        .eq('subject_id', realSubjectId);

      if (deleteErr) throw new Error(`Failed to clear existing units: ${deleteErr.message}`);
    }

    // 4. Get current unit count for display_order
    const { data: existingUnits, error: countErr } = await supabase
      .from('Aura_Units')
      .select('id')
      .eq('subject_id', realSubjectId)
      .is('archived_at', null);

    if (countErr) throw new Error(`Failed to get existing units: ${countErr.message}`);
    
    let unitOrder = existingUnits?.length || 0;

    // 5. Insert units and chapters
    for (const u of units) {
      // Insert unit
      const { data: unitData, error: unitErr } = await supabase
        .from('Aura_Units')
        .insert({
          subject_id: realSubjectId,
          title: u.title,
          display_order: unitOrder++,
        })
        .select('id')
        .single();

      if (unitErr) throw new Error(`Failed to create unit "${u.title}": ${unitErr.message}`);

      // Insert chapters for this unit
      const chapters = (u.chapters ?? []).map((c: any, idx: number) => ({
        unit_id: unitData.id,
        title: c.title ?? `Chapter ${idx + 1}`,
        description: c.description || null,
        objectives: c.objectives ?? [],
        prerequisites: c.prerequisites ?? [],
        display_order: idx,
      }));

      if (chapters.length > 0) {
        const { error: chaptersErr } = await supabase
          .from('Aura_Chapters')
          .insert(chapters);

        if (chaptersErr) throw new Error(`Failed to create chapters for "${u.title}": ${chaptersErr.message}`);
      }
    }

    // 6. Navigate back to lesson plan
    navigate(returnTo);
  };

  const AI_PROMPT_CONTEXT = `Generate a top-level JSON array — never an object wrapper. Each element must have a "title" string (required) and a "chapters" array (required). Each chapter needs a "title" string and may include "description" (one concise paragraph), "objectives" (array of strings each starting with an action verb), and "prerequisites" (array of prior-knowledge strings). Do not add any fields not present in this schema.`;


  return (
    <JsonImportPageShell
      title="Import Units & Chapters"
      contextLabel={`${subjectName} · Import`}
      icon={<Braces size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-indigo-600 to-violet-600"
      sampleJson={SAMPLE_UNITS_JSON}
      placeholder='[{ "title": "Unit 1", "chapters": [{ "title": "Chapter 1" }] }]'
      submitLabel="Import Units"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      onSubmit={handleSubmit}
    />
  );
};