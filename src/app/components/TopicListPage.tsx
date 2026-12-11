import React, { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useNavigate, useOutletContext } from 'react-router';
import { Unit, Chapter } from '../types';
import { ChapterFormModal } from './ChapterFormModal';
import { getStats, getChaptersCompletionStatus } from '../utils/progressStore';
import { RouterContextType } from '../types/routerContext';
import { withIndexIds } from '../../utils/outlineIndex';
import { supabase } from '../../utils/supabase/client';
import { SkeletonUnitCard, Skeleton } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { MODE_STYLES } from '../data/palette';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useConfirm } from './ConfirmModal';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { RowActionMenu } from './RowActionMenu';
import {
  PlayCircle,
  BookOpen,
  CheckCircle,
  Video,
  HelpCircle,
  FileText,
  ArrowRight,
  FolderOpen,
  Layers,
  Shapes,
  Library,
  Lock,
  CheckCircle2,
  Plus,
  X,
  Pencil,
  Trash2,
  Braces,
  RefreshCw,
  Download,
  ChevronRight,
  Loader2,
} from 'lucide-react';


export const TopicListPage: React.FC = () => {
  const { subjectId, mode, classId } = useParams<{subjectId: string; mode: string; classId?: string}>();
  const subjectBase = classId ? `/classes/${classId}/subjects/${subjectId}` : `/subjects/${subjectId}`;
  const navigate = useNavigate();
  const context = useOutletContext<RouterContextType>();
  const completionRefreshKey = context?.completionRefreshKey ?? 0;

  const modeUpper = (mode ?? '').toUpperCase() as 'LEARN' | 'PRACTICE' | 'RESOURCES' | 'PLAN' | 'QUIZ' | 'PRESENTATION';

  const walkthroughConfig =
    modeUpper === 'PLAN' ? WALKTHROUGHS.topicPlan
    : modeUpper === 'LEARN' ? WALKTHROUGHS.topicLearn
    : modeUpper === 'PRACTICE' ? WALKTHROUGHS.topicPractice
    : modeUpper === 'RESOURCES' ? WALKTHROUGHS.topicResources
    : modeUpper === 'QUIZ' ? WALKTHROUGHS.topicPractice
    : null;
  useWalkthrough(walkthroughConfig);

  if (!mode || !subjectId) {
    return <div className="p-8 text-center">Mode not found</div>;
  }

  // State for Supabase data
  const [dbUnits, setDbUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lessonSyncing, setLessonSyncing] = useState(false);
  const [confirm, confirmHost] = useConfirm();
  const [failed, setFailed] = useState(false);
  const [realSubjectId, setRealSubjectId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState<string>('');
  const [gradeLevel, setGradeLevel] = useState<number>(3);
  const subject = { id: subjectId, name: subjectName, units: dbUnits };
  
  // Use dbUnits for PLAN mode, mockData for others
  const displayUnits =
    modeUpper === 'PLAN' || modeUpper === 'LEARN' || modeUpper === 'PRACTICE' || modeUpper === 'RESOURCES' || modeUpper === 'QUIZ' || modeUpper === 'PRESENTATION'
      ? dbUnits
      : subject.units;

  const getHeaderInfo = () => {
    switch(modeUpper) {
      case 'PLAN': return {
        title: "Lesson Plan",
        subtitle: "Build your units and chapters",
        icon: PlayCircle,
        letter: "P",
        gradient: MODE_STYLES.PLAN.gradient,
        color: MODE_STYLES.PLAN.color,
        statsLabel: "Total Units"
      };
      case 'LEARN': return {
        title: "Course Content",
        subtitle: "Select a unit to begin learning",
        icon: PlayCircle,
        letter: "L",
        gradient: MODE_STYLES.LEARN.gradient,
        color: MODE_STYLES.LEARN.color,
        statsLabel: "Total Units"
      };
      case 'PRACTICE': return {
        title: "Practice Arena",
        subtitle: "Choose a topic to test your skills",
        icon: CheckCircle,
        letter: "P",
        gradient: MODE_STYLES.PRACTICE.gradient,
        color: MODE_STYLES.PRACTICE.color,
        statsLabel: "Total Units"
      };
      case 'RESOURCES': return {
        title: "Resource Library",
        subtitle: "Books and materials for you",
        icon: BookOpen,
        letter: "R",
        gradient: MODE_STYLES.RESOURCES.gradient,
        color: MODE_STYLES.RESOURCES.color,
        statsLabel: "Total Units"
      };
      case 'QUIZ': return {
        title: "Quiz Bank",
        subtitle: "Choose a chapter to build its quiz bank",
        icon: CheckCircle,
        letter: "Q",
        gradient: "from-violet-600 to-purple-600",
        color: "bg-violet-600",
        statsLabel: "Total Units"
      };
      case 'PRESENTATION': return {
        title: "Presentation",
        subtitle: "Choose a chapter to present",
        icon: PlayCircle,
        letter: "P",
        gradient: MODE_STYLES.PRESENTATION.gradient,
        color: MODE_STYLES.PRESENTATION.color,
        statsLabel: "Total Units"
      };
      default: return {
        title: "", 
        subtitle: "", 
        icon: PlayCircle, 
        color: "bg-slate-600",
        letter: "?",
        gradient: "from-slate-600 to-slate-500",
        statsLabel: "Items"
      };
    }
  };

  const { title, subtitle, letter, gradient, statsLabel } = getHeaderInfo();

  const [progressHours, setProgressHours] = useState(0);
  const [completionStatus, setCompletionStatus] = useState<Record<string, boolean>>({});

  // LEARN + PRESENTATION: expandable chapters revealing their lesson parts
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [chapterParts, setChapterParts] = useState<Record<string, { id: string; title: string }[]>>({});
  const [partsLoading, setPartsLoading] = useState<Set<string>>(new Set());

  const loadChapterParts = useCallback(async (chapterId: string) => {
    setPartsLoading(prev => new Set(prev).add(chapterId));
    try {
      const { data } = await supabase
        .from('Aura_Lessons')
        .select('id, part_title')
        .eq('chapter_id', chapterId)
        .is('archived_at', null)
        .order('order_index', { ascending: true });
      setChapterParts(prev => ({
        ...prev,
        [chapterId]: (data ?? []).map((l: any) => ({ id: l.id, title: l.part_title || 'Untitled Part' })),
      }));
    } finally {
      setPartsLoading(prev => { const n = new Set(prev); n.delete(chapterId); return n; });
    }
  }, []);

  const toggleChapter = useCallback((chapterId: string) => {
    setExpandedChapters(prev => {
      const next = new Set(prev);
      if (next.has(chapterId)) {
        next.delete(chapterId);
      } else {
        next.add(chapterId);
        if (!(chapterId in chapterParts)) loadChapterParts(chapterId);
      }
      return next;
    });
  }, [chapterParts, loadChapterParts]);

  // Force a re-render after we mutate the shared SUBJECTS data
  const [, bump] = useState(0);
  const refresh = () => bump(n => n + 1);

  const [unitModal, setUnitModal] = useState(false);
  const [chapterModal, setChapterModal] = useState<{ unitId: string; unitTitle: string } | null>(null);
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [editUnitModal, setEditUnitModal] = useState<Unit | null>(null);
  const [editUnitTitle, setEditUnitTitle] = useState('');
  const [deleteUnitModal, setDeleteUnitModal] = useState<Unit | null>(null);

  // Download panel
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [downloadSelected, setDownloadSelected] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);
  const downloadRef = useRef<HTMLDivElement>(null);

  const handleDownloadPdf = useCallback(async () => {
    if (downloadSelected.size === 0 || downloading) return;
    setDownloading(true);
    try {
      const allChapters = displayUnits.flatMap(u =>
        u.chapters.filter(c => downloadSelected.has(c.id)).map(c => ({ ...c, unitTitle: u.title }))
      );
      // Fetch the RENDERED resource content (cartridge JSON) for every selected
      // chapter. A chapter can have multiple resource "parts", ordered by
      // order_index — we render each part in order.
      const { data: rows } = await supabase
        .from('Aura_Resources')
        .select('id, chapter_id, title, content, order_index')
        .in('chapter_id', allChapters.map(c => c.id))
        .order('order_index', { ascending: true });

      // Group resource rows by chapter_id (already ordered by order_index).
      const partsMap: Record<string, { title: string; content: Record<string, any> | null }[]> = {};
      (rows ?? []).forEach((r: any) => {
        let parsed: Record<string, any> | null = null;
        const raw = r.content;
        try {
          if (typeof raw === 'string') parsed = JSON.parse(raw);
          else if (raw && typeof raw === 'object') parsed = raw as Record<string, any>;
        } catch { /* not JSON — leave null */ }
        (partsMap[r.chapter_id] ??= []).push({ title: r.title ?? '', content: parsed });
      });

      const { buildChapterPdf } = await import('../../utils/chapterPdfExport');
      const exportData = allChapters.map(c => ({
        id: c.id,
        title: c.title,
        unitTitle: (c as any).unitTitle ?? '',
        parts: partsMap[c.id] ?? [],
      }));

      const doc = await buildChapterPdf(exportData, subjectName);
      const filename = `${subjectName || 'chapters'}.pdf`;
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);

      // Open in a new tab — this escapes the iframe sandbox so the browser
      // shows its own PDF viewer where the user can save with Ctrl+S / ⌘S.
      const newTab = window.open(url, '_blank');
      if (!newTab) {
        // Popup blocked — fall back to an anchor-click download
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      // Revoke after enough time for the tab/download to start
      setTimeout(() => URL.revokeObjectURL(url), 60_000);

      toast.success('PDF ready', {
        description: newTab
          ? 'Opened in a new tab — press Ctrl+S (or ⌘S) to save to your computer.'
          : `${filename} download triggered.`,
        duration: 8000,
      });

      setDownloadOpen(false);
      setDownloadSelected(new Set());
    } catch (e: any) {
      console.error('[handleDownloadPdf]', e);
      toast.error('Failed to generate PDF', { description: String(e?.message ?? e) });
    }
    setDownloading(false);
  }, [downloadSelected, downloading, displayUnits, subjectName]);

  // Load Lesson Plan data from Supabase for PLAN mode
  const loadLessonPlan = useCallback(async () => {
    if (modeUpper !== 'PLAN' || !subjectId) return;

    setLoading(true);
    setError(null);
    setFailed(false);

    try {
      // 1. Get the subject row directly by its UUID
      const { data: subjectRows, error: subjErr } = await supabase
        .from('Aura_Subjects')
        .select('id, class_id, name')
        .eq('id', subjectId)
        .maybeSingle();

      if (subjErr) throw subjErr;
      if (!subjectRows) {
        setDbUnits([]);
        setLoading(false);
        return;
      }

      setRealSubjectId(subjectRows.id);
      setSubjectName(subjectRows.name);
      
      // 2. Fetch the class name from Classes table to extract grade
      const { data: classData, error: classErr } = await supabase
        .from('Aura_Classes')
        .select('name')
        .eq('id', subjectRows.class_id)
        .maybeSingle();

      if (!classErr && classData?.name) {
        // Extract grade number from class name (e.g., "Grade 3A" -> 3, "Primary 3" -> 3)
        const gradeMatch = classData.name.match(/(?:Grade|Primary|Class)\s*(\d+)/i);
        if (gradeMatch && gradeMatch[1]) {
          setGradeLevel(parseInt(gradeMatch[1], 10));
        }
      }

      // 3. Get all units for this subject with their chapters
      const { data: unitsData, error: unitsErr } = await supabase
        .from('Aura_Units')
        .select(`
          id,
          title,
          display_order,
          Chapters:Aura_Chapters (
            id,
            title,
            description,
            objectives,
            prerequisites,
            display_order
          )
        `)
        .eq('subject_id', subjectRows.id)
        .is('archived_at', null)
        .is('Chapters.archived_at', null)
        .order('display_order', { ascending: true });

      if (unitsErr) throw unitsErr;

      // 4. Transform to match mockData structure
      const transformed: Unit[] = (unitsData || []).map(u => ({
        id: u.id,
        title: u.title,
        isLocked: false,
        chapters: ((u.Chapters as any[]) || [])
          .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
          .map(c => ({
            id: c.id,
            title: c.title,
            description: c.description || undefined,
            objectives: Array.isArray(c.objectives) ? c.objectives : [],
            prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
            videoUrl: '',
            slideContent: [],
            practiceQuestions: [],
            exerciseQuestions: [],
            isLocked: false,
            sections: [],
          })),
      }));

      setDbUnits(transformed);
    } catch (err: any) {
      setError("We couldn't load the lesson plan. Please try again.");
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [modeUpper, subjectId]);

  // Load real chapters from Supabase for LEARN/PRACTICE/RESOURCES modes
  const loadRealChapters = useCallback(async () => {
    if (!(modeUpper === 'LEARN' || modeUpper === 'PRACTICE' || modeUpper === 'RESOURCES' || modeUpper === 'QUIZ' || modeUpper === 'PRESENTATION') || !subjectId) return;

    setLoading(true);
    setError(null);
    setFailed(false);

    try {
      // 1. Get the subject row directly by its UUID
      const { data: subjectRows, error: subjErr } = await supabase
        .from('Aura_Subjects')
        .select('id, class_id, name')
        .eq('id', subjectId)
        .maybeSingle();

      if (subjErr) throw subjErr;
      if (!subjectRows) {
        setDbUnits([]);
        setLoading(false);
        return;
      }

      setRealSubjectId(subjectRows.id);
      setSubjectName(subjectRows.name);

      // 2. Get class grade level
      const { data: classData, error: classErr } = await supabase
        .from('Aura_Classes')
        .select('name')
        .eq('id', subjectRows.class_id)
        .maybeSingle();

      if (!classErr && classData?.name) {
        const gradeMatch = classData.name.match(/(?:Grade|Primary|Class)\s*(\d+)/i);
        if (gradeMatch && gradeMatch[1]) {
          setGradeLevel(parseInt(gradeMatch[1], 10));
        }
      }

      // 3. Fetch all units with their chapters
      const { data: unitsData, error: unitsErr } = await supabase
        .from('Aura_Units')
        .select(`
          id,
          title,
          display_order,
          Chapters:Aura_Chapters (
            id,
            title,
            description,
            objectives,
            prerequisites,
            display_order
          )
        `)
        .eq('subject_id', subjectRows.id)
        .is('archived_at', null)
        .is('Chapters.archived_at', null)
        .order('display_order', { ascending: true });

      if (unitsErr) throw unitsErr;

      const transformed: Unit[] = (unitsData || []).map(u => ({
        id: u.id,
        title: u.title,
        isLocked: false,
        chapters: ((u.Chapters as any[]) || [])
          .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
          .map(c => ({
            id: c.id,
            title: c.title,
            description: c.description || undefined,
            objectives: Array.isArray(c.objectives) ? c.objectives : [],
            prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
            videoUrl: '',
            slideContent: [],
            practiceQuestions: [],
            exerciseQuestions: [],
            isLocked: false,
            sections: [],
          })),
      }));

      setDbUnits(transformed);
    } catch (err: any) {
      setError("We couldn't load the chapters. Please try again.");
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [modeUpper, subjectId]);

  // Load data when component mounts or mode changes
  useEffect(() => {
    if (modeUpper === 'PLAN') {
      loadLessonPlan();
    } else if (modeUpper === 'LEARN' || modeUpper === 'PRACTICE' || modeUpper === 'RESOURCES' || modeUpper === 'QUIZ' || modeUpper === 'PRESENTATION') {
      loadRealChapters();
    }
  }, [modeUpper, loadLessonPlan, loadRealChapters]);

  const handleAddUnit = async () => {
    const title = newUnitTitle.trim();
    if (!title) return;

    if (modeUpper === 'PLAN' && realSubjectId) {
      // Supabase mode
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('Aura_Units')
          .insert({
            subject_id: realSubjectId,
            title,
            display_order: dbUnits.length,
          })
          .select()
          .single();

        if (error) throw error;

        setDbUnits([...dbUnits, {
          id: data.id,
          title: data.title,
          isLocked: false,
          chapters: [],
        }]);

        setNewUnitTitle('');
        setUnitModal(false);
      } catch (err: any) {
        setError("We couldn't create the unit. Please try again.");
      } finally {
        setLoading(false);
      }
    } else {
      // Mock mode
      subject.units.push({
        id: `unit-${Date.now()}`,
        title,
        chapters: [],
        isLocked: false,
      });
      setNewUnitTitle('');
      setUnitModal(false);
      refresh();
    }
  };

  const handleAddChapter = async (chapter: Chapter) => {
    if (!chapterModal) return;

    if (modeUpper === 'PLAN') {
      // Supabase mode
      setLoading(true);
      try {
        const unit = dbUnits.find(u => u.id === chapterModal.unitId);
        if (!unit) throw new Error('Unit not found');

        const { data, error } = await supabase
          .from('Aura_Chapters')
          .insert({
            unit_id: chapterModal.unitId,
            title: chapter.title,
            description: chapter.description || null,
            objectives: chapter.objectives || [],
            prerequisites: chapter.prerequisites || [],
            display_order: unit.chapters.length,
          })
          .select()
          .single();

        if (error) throw error;

        const newChapter: Chapter = {
          id: data.id,
          title: data.title,
          description: data.description || undefined,
          objectives: data.objectives || [],
          prerequisites: data.prerequisites || [],
          videoUrl: '',
          slideContent: [],
          practiceQuestions: [],
          exerciseQuestions: [],
          isLocked: false,
          sections: [],
        };

        setDbUnits(dbUnits.map(u =>
          u.id === chapterModal.unitId
            ? { ...u, chapters: [...u.chapters, newChapter] }
            : u
        ));

        setChapterModal(null);
      } catch (err: any) {
        setError("We couldn't create the chapter. Please try again.");
      } finally {
        setLoading(false);
      }
    } else {
      // Mock mode
      const unit = subject.units.find(u => u.id === chapterModal.unitId);
      if (unit) unit.chapters.push(chapter);
      setChapterModal(null);
      refresh();
    }
  };

  const openEditUnit = (unit: Unit) => {
    setEditUnitTitle(unit.title);
    setEditUnitModal(unit);
  };

  const handleEditUnit = async () => {
    if (!editUnitModal || !editUnitTitle.trim()) return;

    if (modeUpper === 'PLAN') {
      // Supabase mode
      setLoading(true);
      try {
        const { error } = await supabase
          .from('Aura_Units')
          .update({ title: editUnitTitle.trim() })
          .eq('id', editUnitModal.id);

        if (error) throw error;

        setDbUnits(dbUnits.map(u =>
          u.id === editUnitModal.id
            ? { ...u, title: editUnitTitle.trim() }
            : u
        ));

        setEditUnitModal(null);
        setEditUnitTitle('');
      } catch (err: any) {
        setError("We couldn't update the unit. Please try again.");
      } finally {
        setLoading(false);
      }
    } else {
      // Mock mode
      editUnitModal.title = editUnitTitle.trim();
      setEditUnitModal(null);
      setEditUnitTitle('');
      refresh();
    }
  };

  const handleDeleteUnit = async () => {
    if (!deleteUnitModal) return;

    if (modeUpper === 'PLAN') {
      // Supabase mode
      setLoading(true);
      try {
        const { error } = await supabase
          .from('Aura_Units')
          .delete()
          .eq('id', deleteUnitModal.id);

        if (error) throw error;

        setDbUnits(dbUnits.filter(u => u.id !== deleteUnitModal.id));
        setDeleteUnitModal(null);
      } catch (err: any) {
        setError("We couldn't delete the unit. Please try again.");
      } finally {
        setLoading(false);
      }
    } else {
      // Mock mode
      subject.units = subject.units.filter(u => u.id !== deleteUnitModal.id);
      setDeleteUnitModal(null);
      refresh();
    }
  };

  useEffect(() => {
    let cancelled = false;
    getStats('WEEKLY')
      .then(data => {
        if (cancelled || !data) return;
        setProgressHours(data.totalSeconds / 3600);
      })
      .catch(e => console.error('TopicListPage: getStats failed', e));

    const allChapterIds = dbUnits.flatMap(unit =>
      unit.chapters.map(chapter => chapter.id)
    );

    getChaptersCompletionStatus(allChapterIds)
      .then(status => {
        if (cancelled) return;
        setCompletionStatus(status);
      })
      .catch(e => console.error('TopicListPage: getChaptersCompletionStatus failed', e));

    return () => { cancelled = true; };
  }, [dbUnits, completionRefreshKey]);

  // Close download panel on outside click
  useEffect(() => {
    if (!downloadOpen) return;
    const onDown = (e: MouseEvent) => {
      if (downloadRef.current && !downloadRef.current.contains(e.target as Node)) {
        setDownloadOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [downloadOpen]);

  // Helper for Unit Styling - Consistent with Subject Page
  const getUnitStyle = (index: number) => {
    const styles = [
      { 
        gradient: 'from-violet-500 to-violet-600', 
        text: 'text-violet-600', 
        bg: 'bg-violet-50', 
        border: 'border-violet-100',
        illustration: <FolderOpen size={100} className="absolute -bottom-4 -right-4 text-violet-500/10 rotate-12" />
      },
      { 
        gradient: 'from-rose-500 to-rose-600',
        text: 'text-rose-600', 
        bg: 'bg-rose-50', 
        border: 'border-rose-100',
        illustration: <Layers size={100} className="absolute -bottom-4 -right-4 text-rose-500/10 rotate-12" />
      },
      { 
        gradient: 'from-sky-500 to-sky-600',
        text: 'text-sky-600', 
        bg: 'bg-sky-50', 
        border: 'border-sky-100',
        illustration: <Shapes size={100} className="absolute -bottom-4 -right-4 text-sky-500/10 rotate-12" />
      },
      { 
        gradient: 'from-amber-500 to-amber-600', 
        text: 'text-amber-600', 
        bg: 'bg-amber-50', 
        border: 'border-amber-100',
        illustration: <Library size={100} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" />
      }
    ];
    return styles[index % styles.length];
  };

  const getChapterIcon = () => {
    switch(modeUpper) {
      case 'LEARN': return Video;
      case 'PRACTICE': return HelpCircle;
      case 'RESOURCES': return FileText;
      case 'QUIZ': return HelpCircle;
      case 'PRESENTATION': return PlayCircle;
      default: return FileText;
    }
  };

  const ChapterIcon = getChapterIcon();

  const refetch = useCallback(() => {
    if (modeUpper === 'PLAN') return loadLessonPlan();
    return loadRealChapters();
  }, [modeUpper, loadLessonPlan, loadRealChapters]);

  // Manually trigger the unit → chapter → AI workflow from the final_structure
  // saved in Aura_Source. A tiny timestamp is merged so the DB trigger fires.
  const handleSyncSubject = useCallback(async () => {
    if (!realSubjectId || syncing) return;
    setSyncing(true);
    try {
      const { data: src } = await supabase
        .from('Aura_Source')
        .select('id, final_structure')
        .eq('subject_id', realSubjectId)
        .maybeSingle();
      if (!src?.final_structure) return;
      // Touch final_structure so the DB trigger re-fires (same data + timestamp).
      const touched = Array.isArray(src.final_structure)
        ? src.final_structure.map((u: any, i: number) => i === 0 ? { ...u, __synced_at: Date.now() } : u)
        : src.final_structure;
      await supabase
        .from('Aura_Source')
        .update({ final_structure: withIndexIds(touched), updated_at: new Date().toISOString() })
        .eq('id', src.id);
    } catch {}
    setSyncing(false);
  }, [realSubjectId, syncing]);


  // Sync lessons for all chapters in this subject by clearing lessons_hash,
  // which forces the DB trigger to re-extract topics into Aura_Lessons.
  const handleSyncLessons = useCallback(async () => {
    if (!realSubjectId || lessonSyncing) return;
    setLessonSyncing(true);
    try {
      const { data: chapters } = await supabase
        .from('Aura_Chapters')
        .select('id, Aura_Units!inner(subject_id)')
        .eq('Aura_Units.subject_id', realSubjectId)
        .is('archived_at', null);
      const ids = (chapters ?? []).map((c: any) => c.id);
      if (ids.length > 0) {
        await supabase
          .from('Aura_Chapters')
          .update({ lessons_hash: null, updated_at: new Date().toISOString() })
          .in('id', ids);
      }
    } catch {}
    setLessonSyncing(false);
  }, [realSubjectId, lessonSyncing]);

  const slow = useSlowLoad(loading);
  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={refetch} />;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-8">
      {/* Header - Matches Subject Page */}
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
          data-tour="topic-header"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className={`w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br ${gradient} shadow-lg shadow-indigo-100 flex items-center justify-center transform -rotate-3`}>
              <span className="text-3xl md:text-4xl font-black text-white">{letter}</span>
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
              <p className="text-slate-500 text-base md:text-lg">{subtitle}</p>
            </div>
          </div>
          
          <div className="w-full md:w-auto flex items-center gap-3">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8" data-tour="topic-stats">
               <div className="text-center">
                 {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{displayUnits.reduce((acc, u) => acc + u.chapters.length, 0)}</p>}
                 <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Chapters</p>
               </div>
               <div className="w-px bg-slate-100"></div>
               <div className="text-center">
                 {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{displayUnits.length}</p>}
                 <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Units</p>
               </div>
               <div className="w-px bg-slate-100"></div>
               <div className="text-center">
                 {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{gradeLevel}</p>}
                 <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Grade</p>
               </div>
            </div>

            {/* Download button + chapter picker */}
            <div className="relative flex-shrink-0" ref={downloadRef}>
              <button
                type="button"
                onClick={() => {
                  setDownloadOpen(p => !p);
                  setDownloadSelected(new Set());
                }}
                title="Download chapter content"
                className="h-[72px] w-12 flex flex-col items-center justify-center gap-1 rounded-2xl bg-white border border-slate-100 shadow-sm text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all"
              >
                <Download size={16} strokeWidth={2} />
                <span className="text-[9px] font-bold uppercase tracking-wider">Export</span>
              </button>

              <AnimatePresence>
                {downloadOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-[calc(100%+8px)] z-50 bg-white border border-slate-200 rounded-2xl shadow-xl w-72 overflow-hidden"
                  >
                    <div className="px-4 pt-4 pb-2 border-b border-slate-100">
                      <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Select chapters to export</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Only chapters with content are shown</p>
                    </div>

                    <div className="max-h-72 overflow-y-auto py-2">
                      {displayUnits.length === 0 && (
                        <p className="px-4 py-3 text-xs text-slate-400 italic">No chapters available</p>
                      )}
                      {displayUnits.map(unit => (
                        <div key={unit.id}>
                          <p className="px-4 pt-2 pb-1 text-[9px] font-extrabold uppercase tracking-wider text-slate-400 truncate">{unit.title}</p>
                          {unit.chapters.map(chapter => {
                            const checked = downloadSelected.has(chapter.id);
                            return (
                              <label
                                key={chapter.id}
                                className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50 cursor-pointer transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => setDownloadSelected(prev => {
                                    const next = new Set(prev);
                                    if (checked) next.delete(chapter.id); else next.add(chapter.id);
                                    return next;
                                  })}
                                  className="w-4 h-4 rounded accent-indigo-600 flex-shrink-0"
                                />
                                <span className="text-xs text-slate-700 leading-snug truncate">{chapter.title}</span>
                              </label>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const all = new Set(displayUnits.flatMap(u => u.chapters.map(c => c.id)));
                          setDownloadSelected(prev => prev.size === all.size ? new Set() : all);
                        }}
                        className="text-[10px] font-semibold text-slate-500 hover:text-indigo-600 transition-colors"
                      >
                        {downloadSelected.size === displayUnits.flatMap(u => u.chapters).length ? 'Deselect all' : 'Select all'}
                      </button>
                      <button
                        type="button"
                        disabled={downloadSelected.size === 0 || downloading}
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 h-8 px-4 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {downloading
                          ? <><RefreshCw size={11} strokeWidth={2.5} className="animate-spin" /> Building PDF…</>
                          : <><Download size={11} strokeWidth={2.5} /> Download {downloadSelected.size > 0 ? `(${downloadSelected.size})` : ''}</>
                        }
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>

      {confirmHost}

      {/* Plan mode actions — fixed FABs */}
      {modeUpper === 'PLAN' && (
        <div className="fixed bottom-8 right-8 z-40 flex flex-col items-center gap-3">
          <>
            <motion.button
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 260, damping: 20 }}
              whileHover={{ scale: syncing ? 1 : 1.1 }}
              whileTap={{ scale: 0.92 }}
              onClick={handleSyncSubject}
              disabled={syncing}
              aria-label="Sync units & chapters from bibliography"
              title="Sync units & chapters from bibliography"
              className="w-14 h-14 rounded-full bg-white text-violet-600 shadow-xl shadow-slate-300/50 border border-violet-200 hover:border-violet-400 hover:shadow-violet-100/50 transition-all flex items-center justify-center disabled:opacity-60"
            >
              <RefreshCw size={22} strokeWidth={2.5} className={syncing ? 'animate-spin' : ''} />
            </motion.button>
            <motion.button
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.35, type: 'spring', stiffness: 260, damping: 20 }}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate(`${subjectBase}/${mode}/import`)}
              aria-label="Paste JSON"
              title="Paste JSON"
              data-tour="topic-import"
              className="w-14 h-14 rounded-full bg-white text-slate-600 shadow-xl shadow-slate-300/50 border border-slate-200 hover:border-indigo-200 hover:text-indigo-600 hover:shadow-indigo-100/50 transition-all flex items-center justify-center"
            >
              <Braces size={22} strokeWidth={2.5} />
            </motion.button>
          </>

          <motion.button
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25, type: 'spring', stiffness: 260, damping: 20 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setUnitModal(true)}
            aria-label="Add Unit"
            title="Add Unit"
            data-tour="topic-add-unit"
            className={`w-16 h-16 rounded-full bg-gradient-to-br ${gradient} text-white shadow-xl shadow-indigo-200 hover:shadow-2xl hover:shadow-indigo-200 transition-all flex items-center justify-center`}
          >
            <Plus size={26} strokeWidth={3} />
          </motion.button>
        </div>
      )}

      {/* Learn (coursework) mode — sync lessons FAB */}
      {modeUpper === 'LEARN' && (
        <motion.button
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 20 }}
          whileHover={{ scale: lessonSyncing ? 1 : 1.1 }}
          whileTap={{ scale: 0.92 }}
          onClick={handleSyncLessons}
          disabled={lessonSyncing}
          aria-label="Sync lessons from chapter topics"
          title="Re-sync all chapter topics into lesson parts"
          className="fixed bottom-8 right-8 z-40 w-14 h-14 rounded-full bg-white text-indigo-600 shadow-xl shadow-slate-300/50 border border-indigo-200 hover:border-indigo-400 hover:shadow-indigo-100/50 transition-all flex items-center justify-center disabled:opacity-60"
        >
          <RefreshCw size={22} strokeWidth={2.5} className={lessonSyncing ? 'animate-spin' : ''} />
        </motion.button>
      )}

      {/* Expanded List */}
      <div className="flex flex-col gap-8 pb-32 md:pb-32">
        {loading && [3, 2, 2].map((count, i) => <SkeletonUnitCard key={`sk-${i}`} chaptersCount={count} />)}
        {!loading && displayUnits.map((unit, idx) => {
          const style = getUnitStyle(idx);
          const isUnitLocked = unit.isLocked;
          
          // Check if all chapters in this unit are completed
          const isUnitCompleted = !isUnitLocked && unit.chapters.every(chapter => 
            !chapter.isLocked && completionStatus[chapter.id]
          );
          
          return (
            <motion.div
              key={unit.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              className={`group relative bg-white rounded-[2rem] shadow-sm border overflow-hidden transition-shadow duration-300 ${
                isUnitLocked ? 'border-slate-200 opacity-70' : 'border-slate-100 hover:shadow-md'
              }`}
              id={`unit-${idx}`}
              data-tour={idx === 0 ? 'topic-unit' : undefined}
            >
              {/* Background Decorations */}
              {!isUnitLocked && style.illustration}
              <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${style.gradient} opacity-5 rounded-bl-[4rem]`}></div>

              {/* Unit Header (Always visible, non-clickable for toggle) */}
              <div className={`px-6 md:px-8 py-6 border-b bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10 ${
                isUnitLocked ? 'border-slate-100' : 'border-slate-50'
              }`}>
                {/* Number/Icon Box */}
                <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${style.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 mt-1 ${
                  isUnitLocked && 'opacity-50'
                }`}>
                  {isUnitLocked ? (
                    <Lock size={20} strokeWidth={2.5} />
                  ) : (
                    <span className="font-bold text-lg md:text-xl">{idx + 1}</span>
                  )}
                </div>
                
                <div className="flex-1">
                  <p className={`text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1 ${
                    isUnitLocked ? 'text-slate-400' : style.text
                  }`}>UNIT</p>
                  <h3 className={`text-lg md:text-xl font-bold mb-1 leading-snug whitespace-normal ${
                    isUnitLocked ? 'text-slate-400' : 'text-slate-800'
                  }`}>{unit.title}</h3>
                  <p className="text-xs md:text-sm text-slate-500 font-medium">
                    {unit.chapters.length} Chapters
                  </p>
                </div>
                
                {/* Unit Completion Check Mark */}

                {/* Edit / Delete Unit (Lesson Plan only) */}
                {modeUpper === 'PLAN' && (
                  <RowActionMenu
                    actions={[
                      { icon: <Pencil size={16} strokeWidth={2.5} />, label: 'Edit unit', onClick: () => openEditUnit(unit) },
                      { icon: <Trash2 size={16} strokeWidth={2.5} />, label: 'Delete unit', tone: 'danger', onClick: () => setDeleteUnitModal(unit) },
                    ]}
                  />
                )}
              </div>

              {/* Chapters List (Always Visible) */}
              <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
                {unit.chapters.map((chapter, cIdx) => {
                  const isLocked = chapter.isLocked;
                  const isCompleted = completionStatus[chapter.id] && !isLocked;
                  const isExpandable = modeUpper === 'LEARN' || modeUpper === 'PRESENTATION';
                  const isExpanded = isExpandable && expandedChapters.has(chapter.id);
                  const expandedParts = chapterParts[chapter.id];
                  const isPartsLoading = partsLoading.has(chapter.id);

                  return (
                    <div key={chapter.id}>
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + (cIdx * 0.05) }}
                      onClick={() => {
                        if (isLocked) return;
                        if (isExpandable) toggleChapter(chapter.id);
                        else navigate(`${subjectBase}/${mode}/${unit.id}/${chapter.id}`);
                      }}
                      className={`group/chapter flex items-start gap-4 p-3 md:p-4 rounded-xl border transition-all backdrop-blur-sm ${
                        isLocked
                          ? 'bg-slate-50/50 border-slate-100 cursor-not-allowed opacity-60'
                          : 'hover:bg-slate-50 cursor-pointer border-transparent hover:border-slate-100 active:scale-[0.99] bg-white/50'
                      }`}
                      id={`chapter-${idx}-${cIdx}`}
                      data-tour={idx === 0 && cIdx === 0 ? 'topic-chapter' : undefined}
                    >
                      {/* Chapter Icon */}
                      <div className={`w-8 h-8 md:w-9 md:h-9 rounded-lg ${style.bg} ${style.text} flex items-center justify-center flex-shrink-0 mt-0.5 ${!isLocked && 'group-hover/chapter:scale-110'} transition-transform`}>
                        {isLocked ? (
                          <Lock size={16} strokeWidth={2.5} />
                        ) : (
                          <ChapterIcon size={16} strokeWidth={2.5} />
                        )}
                      </div>

                      {/* Chapter Info */}
                      <div className="flex-1 min-w-0">
                        <h4 className={`text-sm md:text-lg font-bold leading-snug whitespace-normal break-words ${
                          isLocked ? 'text-slate-400' : 'text-slate-700 group-hover/chapter:text-indigo-600'
                        }`}>
                          {chapter.title}
                        </h4>
                        {isCompleted && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] md:text-xs font-bold text-emerald-600">
                            <CheckCircle2 size={11} strokeWidth={2.5} />
                            Completed
                          </div>
                        )}
                      </div>

                      {/* Expand/collapse chevron (LEARN + PRESENTATION) */}
                      {isExpandable && !isLocked && (
                        <div className="ml-auto flex items-center self-center">
                          <ChevronRight
                            size={18}
                            strokeWidth={2.5}
                            className={`transition-transform duration-200 ${
                              isExpanded
                                ? modeUpper === 'PRESENTATION'
                                  ? 'rotate-90 text-amber-500'
                                  : 'rotate-90 text-indigo-500'
                                : 'text-slate-400'
                            }`}
                          />
                        </div>
                      )}

                      {/* Completion / arrow (other modes) */}
                      {!isLocked && !isExpandable && modeUpper !== 'PRACTICE' && modeUpper !== 'RESOURCES' && modeUpper !== 'QUIZ' && (
                        <div className="ml-auto flex items-center self-center">
                          {isCompleted ? (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: "spring", stiffness: 500, damping: 25 }}
                              className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center shadow-sm"
                            >
                              <CheckCircle2 size={14} className="text-white" strokeWidth={3} />
                            </motion.div>
                          ) : (
                            <div className="hidden md:flex opacity-0 group-hover/chapter:opacity-100 transition-opacity">
                              <div className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center shadow-sm text-slate-400 group-hover/chapter:text-indigo-600 group-hover/chapter:border-indigo-100">
                                <ArrowRight size={12} strokeWidth={2.5} />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    </motion.div>

                    {/* Parts revealed on expand (LEARN + PRESENTATION) */}
                    <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        key="parts"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: 'easeInOut' }}
                        className="overflow-hidden"
                      >
                        <div className={`ml-11 md:ml-14 mt-1 mb-2 pl-3 border-l-2 space-y-0.5 ${
                          modeUpper === 'PRESENTATION' ? 'border-amber-100' : 'border-indigo-100'
                        }`}>
                          {isPartsLoading ? (
                            <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-400">
                              <Loader2 size={13} className="animate-spin" /> Loading parts…
                            </div>
                          ) : expandedParts && expandedParts.length > 0 ? (
                            expandedParts.map((part) => (
                              <button
                                key={part.id}
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  navigate(`${subjectBase}/${mode}/${unit.id}/${chapter.id}?part=${part.id}`);
                                }}
                                className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-lg active:scale-[0.99] transition-all group/part ${
                                  modeUpper === 'PRESENTATION'
                                    ? 'hover:bg-amber-50'
                                    : 'hover:bg-indigo-50'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                                  modeUpper === 'PRESENTATION' ? 'bg-amber-400' : 'bg-indigo-400'
                                }`} />
                                <span className={`text-xs md:text-sm font-semibold text-slate-600 break-words ${
                                  modeUpper === 'PRESENTATION'
                                    ? 'group-hover/part:text-amber-700'
                                    : 'group-hover/part:text-indigo-700'
                                }`}>
                                  {part.title}
                                </span>
                              </button>
                            ))
                          ) : (
                            <div className="py-2 text-xs font-medium text-slate-400">
                              No parts found for this chapter.
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                    </AnimatePresence>
                    </div>
                  );
                })}

                {/* Add Chapter Button (Plan mode only) */}
                {modeUpper === 'PLAN' && (
                  <button
                    onClick={() => setChapterModal({ unitId: unit.id, unitTitle: unit.title })}
                    data-tour={idx === 0 ? 'topic-add-chapter' : undefined}
                    className={`w-full flex items-center justify-center gap-2 p-3 md:p-4 rounded-xl border-2 border-dashed ${style.border} ${style.text} font-bold text-sm hover:bg-slate-50 active:scale-[0.99] transition-all`}
                  >
                    <Plus size={16} strokeWidth={3} /> Add Chapter
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>


      {/* Add Unit Modal (simple) */}
      <AnimatePresence>
        {unitModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
            onClick={() => setUnitModal(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-[2rem] p-6 md:p-8 shadow-2xl"
            >
              <div className="flex justify-between items-start mb-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider mb-1 text-indigo-600">NEW UNIT</p>
                  <h3 className="text-2xl font-bold text-slate-800">Add a Unit</h3>
                </div>
                <button
                  onClick={() => setUnitModal(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                >
                  <X size={20} />
                </button>
              </div>

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Unit Title</span>
                <input
                  autoFocus
                  value={newUnitTitle}
                  onChange={e => setNewUnitTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddUnit()}
                  placeholder="e.g. Fractions"
                  className="mt-2 w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-medium text-slate-800"
                />
              </label>

              <button
                onClick={handleAddUnit}
                disabled={!newUnitTitle.trim()}
                className={`mt-6 w-full h-14 rounded-2xl bg-gradient-to-br ${gradient} text-white font-bold shadow-lg shadow-indigo-500/30 disabled:opacity-40 disabled:shadow-none transition-opacity`}
              >
                Create Unit
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Chapter Modal (full form) */}
      <ChapterFormModal
        open={!!chapterModal}
        unitTitle={chapterModal?.unitTitle ?? ''}
        onClose={() => setChapterModal(null)}
        onSubmit={handleAddChapter}
      />


      {/* Edit Unit Modal */}
      <AnimatePresence>
        {editUnitModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
            onClick={() => setEditUnitModal(null)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-[2rem] p-6 md:p-8 shadow-2xl"
            >
              <div className="flex justify-between items-start mb-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider mb-1 text-indigo-600">EDIT UNIT</p>
                  <h3 className="text-2xl font-bold text-slate-800">Rename Unit</h3>
                </div>
                <button
                  onClick={() => setEditUnitModal(null)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                >
                  <X size={20} />
                </button>
              </div>

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Unit Title</span>
                <input
                  autoFocus
                  value={editUnitTitle}
                  onChange={e => setEditUnitTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleEditUnit()}
                  placeholder="e.g. Fractions"
                  className="mt-2 w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-medium text-slate-800"
                />
              </label>

              <div className="mt-6 flex items-center gap-3">
                <button
                  onClick={() => setEditUnitModal(null)}
                  className="flex-1 h-14 rounded-2xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEditUnit}
                  disabled={!editUnitTitle.trim() || editUnitTitle.trim() === editUnitModal.title}
                  className={`flex-1 h-14 rounded-2xl bg-gradient-to-br ${gradient} text-white font-bold shadow-lg shadow-indigo-500/30 disabled:opacity-40 disabled:shadow-none transition-opacity`}
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Unit Confirmation Modal */}
      <AnimatePresence>
        {deleteUnitModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
            onClick={() => setDeleteUnitModal(null)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-[2rem] shadow-2xl overflow-hidden"
            >
              <div className="p-6 md:p-8">
                <div className="w-14 h-14 rounded-2xl bg-rose-100 flex items-center justify-center mb-5">
                  <Trash2 size={24} className="text-rose-600" strokeWidth={2.5} />
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-2">Delete Unit?</h3>
                <p className="text-slate-500 text-sm leading-relaxed">
                  <span className="font-bold text-slate-700">"{deleteUnitModal.title}"</span> and all{' '}
                  {deleteUnitModal.chapters.length > 0 ? (
                    <span className="font-bold text-rose-600">{deleteUnitModal.chapters.length} chapter{deleteUnitModal.chapters.length !== 1 ? 's' : ''}</span>
                  ) : (
                    'its chapters'
                  )}{' '}
                  will be permanently removed. This cannot be undone.
                </p>
              </div>

              <div className="flex items-center gap-3 px-6 md:px-8 pb-6 md:pb-8">
                <button
                  onClick={() => setDeleteUnitModal(null)}
                  className="flex-1 h-14 rounded-2xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Keep Unit
                </button>
                <button
                  onClick={handleDeleteUnit}
                  className="flex-1 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-rose-600 text-white font-bold shadow-lg shadow-rose-200 hover:shadow-xl transition-shadow active:scale-[0.98]"
                >
                  Delete Unit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};