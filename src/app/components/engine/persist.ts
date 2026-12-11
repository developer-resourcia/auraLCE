import { createContext, useContext, useEffect, useState } from 'react';

export const WorkspaceStorageContext = createContext('default');
export const useWorkspaceStorageKey = (key: string) => {
  const workspaceId = useContext(WorkspaceStorageContext);
  return workspaceId === 'default' || key.startsWith('engine.workspace.') ? key : `engine.workspace.${workspaceId}.${key.replace(/^engine\./, '')}`;
};

// Small localStorage helpers so Engine view state (folds, selection) survives a reload.
export const readSet = (key: string) => {
  try { return new Set<string>(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set<string>(); }
};
export const writeSet = (key: string, s: Set<string>) => {
  try { localStorage.setItem(key, JSON.stringify([...s])); } catch { /* storage full */ }
};

// useState that also mirrors its value into localStorage under `key`.
export const usePersisted = <T,>(key: string, initial: T) => {
  key = useWorkspaceStorageKey(key);
  const [v, setV] = useState<T>(() => {
    try { const raw = localStorage.getItem(key); return raw == null ? initial : (JSON.parse(raw) as T); } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full */ } }, [key, v]);
  return [v, setV] as const;
};
