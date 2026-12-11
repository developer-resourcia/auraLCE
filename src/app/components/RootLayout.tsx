import React, { useState, useEffect, type ReactNode } from 'react';
import { Navbar } from './Navbar';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { logActivity } from '../utils/progressStore';

export function RootLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Track active tab for Learn mode
  const [learnActiveTab, setLearnActiveTab] = useState<'VIDEO' | 'SLIDES' | 'QUIZ'>('VIDEO');
  
  // Refresh key for TopicListPage to re-fetch completion status
  const [completionRefreshKey, setCompletionRefreshKey] = useState(0);
  const [titlebarSlot, setTitlebarSlot] = useState<ReactNode>(null);

  // Determine current view from location
  const getCurrentView = () => {
    const path = location.pathname;
    if (path === '/') return 'CLASSES';
    if (path === '/profile') return 'PROFILE';
    if (path.match(/^\/subjects$/)) return 'SUBJECT_SELECTION';
    if (path.match(/^\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+\/edit\/import$/)) return 'IMPORT_PARTS';
    if (path.match(/^\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+\/edit$/)) return 'PLAN_EDITOR';
    if (path.match(/^\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+$/)) return 'DETAIL_PLAN';
    if (path.match(/^\/subjects\/[^/]+\/learn\/[^/]+\/[^/]+\/import$/)) return 'IMPORT_PARTS';
    if (path.match(/^\/subjects\/[^/]+\/learn\/[^/]+\/[^/]+$/)) return 'DETAIL_LEARN';
    if (path.match(/^\/subjects\/[^/]+\/practice\/[^/]+\/[^/]+\/import$/)) return 'IMPORT_PRACTICE';
    if (path.match(/^\/subjects\/[^/]+\/practice\/[^/]+\/[^/]+$/)) return 'DETAIL_PRACTICE';
    if (path.match(/^\/subjects\/[^/]+\/(learn|practice|resources|plan)\/import$/)) return 'IMPORT_UNITS';
    if (path.match(/^\/subjects\/[^/]+\/resources\/[^/]+\/[^/]+$/)) return 'DETAIL_RESOURCE';
    if (path.match(/^\/subjects\/[^/]+\/quizzes\/[^/]+\/results\/[^/]+$/)) return 'QUIZ_STUDENT_REVIEW';
    if (path.match(/^\/subjects\/[^/]+\/quizzes\/[^/]+\/results$/)) return 'QUIZ_RESULTS';
    if (path.match(/^\/subjects\/[^/]+\/quizzes\/[^/]+\/import$/)) return 'IMPORT_QUIZ';
    if (path.match(/^\/subjects\/[^/]+\/quizzes\/[^/]+$/)) return 'QUIZ_AUTHOR';
    if (path.match(/^\/subjects\/[^/]+\/quizzes$/)) return 'QUIZ_LIST';
    if (path.match(/^\/subjects\/[^/]+\/students$/)) return 'SUBJECT_STUDENTS';
    if (path.match(/^\/subjects\/[^/]+\/(learn|practice|resources|plan)$/)) return 'TOPIC_LIST';
    if (path.match(/^\/subjects\/[^/]+$/)) return 'SUBJECT';
    if (path.match(/^\/meet$/)) return 'MEET';
    return 'CLASSES';
  };

  const view = getCurrentView();

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Reset learnActiveTab when leaving DETAIL_LEARN view
  useEffect(() => {
    if (view !== 'DETAIL_LEARN') {
      setLearnActiveTab('VIDEO');
    }
  }, [view]);

  // Activity Tracking
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'hidden') return;

      let type: 'VIDEO' | 'READING' | 'PRACTICE_QUIZ' | 'EXERCISE' | 'GENERAL' = 'GENERAL';

      if (view === 'DETAIL_LEARN') {
        if (learnActiveTab === 'VIDEO') type = 'VIDEO';
        else if (learnActiveTab === 'SLIDES') type = 'READING';
        else if (learnActiveTab === 'QUIZ') type = 'PRACTICE_QUIZ';
      } else if (view === 'DETAIL_RESOURCE') {
        type = 'READING';
      } else if (view === 'DETAIL_PRACTICE') {
        type = 'EXERCISE';
      }

      // Log 10 seconds of activity (we run this every 10s)
      logActivity(10, type);
    }, 10000); // 10 seconds

    return () => clearInterval(interval);
  }, [view, learnActiveTab]);

  const handleGlobalBack = () => {
    const path = location.pathname;

    // Plan editor -> plan chapter detail (drop trailing /edit)
    let m = path.match(/^(\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+)\/edit$/);
    if (m) return navigate(m[1]);

    // Import parts (plan) -> plan editor (drop trailing /import)
    m = path.match(/^(\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+\/edit)\/import$/);
    if (m) return navigate(m[1]);

    // Import parts (learn) -> learn editor (drop trailing /import)
    m = path.match(/^(\/subjects\/[^/]+\/learn\/[^/]+\/[^/]+)\/import$/);
    if (m) return navigate(m[1]);

    // Objectives import (plan) -> objectives page (drop /import or /import-image, keep ?part)
    m = path.match(/^(\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+\/edit\/objectives)\/(?:import|import-image)$/);
    if (m) return navigate(m[1] + location.search);

    // Objectives import (learn) -> objectives page (drop /import or /import-image, keep ?part)
    m = path.match(/^(\/subjects\/[^/]+\/learn\/[^/]+\/[^/]+\/objectives)\/(?:import|import-image)$/);
    if (m) return navigate(m[1] + location.search);

    // Objectives (plan) -> plan editor (drop /objectives, keep ?part)
    m = path.match(/^(\/subjects\/[^/]+\/plan\/[^/]+\/[^/]+\/edit)\/objectives$/);
    if (m) return navigate(m[1] + location.search);

    // Objectives (learn) -> learn editor (drop /objectives, keep ?part)
    m = path.match(/^(\/subjects\/[^/]+\/learn\/[^/]+\/[^/]+)\/objectives$/);
    if (m) return navigate(m[1] + location.search);

    // Import practice questions -> practice detail (drop /import)
    m = path.match(/^(\/subjects\/[^/]+\/practice\/[^/]+\/[^/]+)\/import$/);
    if (m) return navigate(m[1]);

    // Import quiz bank questions -> quiz bank (drop /import)
    m = path.match(/^(\/subjects\/[^/]+\/quiz\/[^/]+\/[^/]+)\/import$/);
    if (m) return navigate(m[1]);

    // Import quiz questions -> quiz author (drop /import)
    m = path.match(/^(\/subjects\/[^/]+\/quizzes\/[^/]+)\/import$/);
    if (m) return navigate(m[1]);

    // Student review -> quiz results (drop /:studentId)
    m = path.match(/^(\/subjects\/[^/]+\/quizzes\/[^/]+\/results)\/[^/]+$/);
    if (m) return navigate(m[1]);

    // Quiz results -> quiz list (drop /:quizId/results)
    m = path.match(/^(\/subjects\/[^/]+\/quizzes)\/[^/]+\/results$/);
    if (m) return navigate(m[1]);

    // Quiz author -> quiz list (drop /:quizId)
    m = path.match(/^(\/subjects\/[^/]+\/quizzes)\/[^/]+$/);
    if (m) return navigate(m[1]);

    // Import units -> topic list (drop /import)
    m = path.match(/^(\/subjects\/[^/]+\/(learn|practice|quiz|resources|plan))\/import$/);
    if (m) return navigate(m[1]);

    // Detail page -> topic list (drop last two segments: /:unitId/:chapterId)
    m = path.match(/^(\/subjects\/[^/]+\/(learn|practice|quiz|resources|plan))\/[^/]+\/[^/]+$/);
    if (m) return navigate(m[1]);

    // Bibliography author -> bibliography list (drop /:sourceId)
    m = path.match(/^(\/subjects\/[^/]+\/bibliography)\/[^/]+$/);
    if (m) return navigate(m[1]);

    // Bibliography list -> subject page
    m = path.match(/^(\/subjects\/[^/]+)\/bibliography$/);
    if (m) return navigate(m[1]);

    // Topic list or quiz list -> subject page
    m = path.match(/^(\/subjects\/[^/]+)\/(learn|practice|quiz|resources|quizzes|plan|students)$/);
    if (m) return navigate(m[1]);

    // Subject page -> subjects list
    if (path.match(/^\/subjects\/[^/]+$/)) return navigate('/subjects');

    // Demo topic authoring -> demo topic list
    if (path.match(/^\/demo\/[^/]+$/)) return navigate('/demo');

    // Top-level tools -> home
    if (path.match(/^\/(subjects|meet|presentation|presenter|practice|demo)$/)) return navigate('/');

    // Profile -> back via history (or home if no history)
    if (path === '/profile') return navigate(-1);

    // Fallback
    navigate(-1);
  };

  return (
    <div className="min-h-dvh bg-slate-50 font-sans text-slate-900 selection:bg-indigo-100 selection:text-indigo-600">
      <Navbar
        showBackButton={location.pathname !== '/'}
        onBack={handleGlobalBack}
        centerSlot={titlebarSlot}
      />

      <main>
        <Outlet context={{ learnActiveTab, setLearnActiveTab, completionRefreshKey, setCompletionRefreshKey, setTitlebarSlot }} />
      </main>
    </div>
  );
}
