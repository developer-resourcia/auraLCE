import React from 'react';

export interface RouterContextType {
  learnActiveTab: 'VIDEO' | 'SLIDES' | 'QUIZ';
  setLearnActiveTab: (tab: 'VIDEO' | 'SLIDES' | 'QUIZ') => void;
  completionRefreshKey: number;
  setCompletionRefreshKey: React.Dispatch<React.SetStateAction<number>>;
  setTitlebarSlot?: React.Dispatch<React.SetStateAction<React.ReactNode>>;
}
