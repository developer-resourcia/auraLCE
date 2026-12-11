export type EngineWorkspaceTab = { id: string; name: string };
export type EngineWorkspaceState = { tabs: EngineWorkspaceTab[]; activeId: string };
export const WORKSPACES_KEY = 'engine.workspaces';
export const workspaceTitle = (subject?: { subjectName: string; className: string } | null) => subject ? `${subject.subjectName} (${subject.className})` : 'Workspace';
export function workspaceTabLayout(availableWidth: number, count: number) {
  const minimumWidth = 120;
  const normalWidth = 208;
  const gap = 4;
  const addButtonSpace = 40;
  const canAdd = count < 8 && (count + 1) * minimumWidth + count * gap <= availableWidth && count * minimumWidth + (count - 1) * gap + addButtonSpace <= availableWidth;
  const tabWidth = Math.max(minimumWidth, Math.min(normalWidth, Math.floor((availableWidth - (canAdd ? addButtonSpace : 0) - (count - 1) * gap) / Math.max(1, count))));
  return { canAdd, tabWidth, stripWidth: Math.min(availableWidth, count * tabWidth + (count - 1) * gap) };
}
export const initialWorkspaces = (): EngineWorkspaceState => ({ tabs: [{ id: 'default', name: 'Workspace' }], activeId: 'default' });

export function restoreWorkspaces(raw: string | null): EngineWorkspaceState {
  try {
    const parsed = JSON.parse(raw || 'null');
    if (!Array.isArray(parsed?.tabs)) return initialWorkspaces();
    const tabs: EngineWorkspaceTab[] = parsed.tabs.filter((tab: any) => typeof tab?.id === 'string' && /^[a-zA-Z0-9-]+$/.test(tab.id) && typeof tab?.name === 'string' && tab.name.trim()).map((tab: EngineWorkspaceTab) => ({ id: tab.id, name: tab.name.trim().slice(0, 60) }));
    if (!tabs.length || tabs.length > 8 || new Set(tabs.map(tab => tab.id)).size !== tabs.length) return initialWorkspaces();
    return { tabs, activeId: tabs.some(tab => tab.id === parsed.activeId) ? parsed.activeId : tabs[0].id };
  } catch { return initialWorkspaces(); }
}

export function closeWorkspace(state: EngineWorkspaceState, id: string): EngineWorkspaceState {
  if (state.tabs.length <= 1 || !state.tabs.some(tab => tab.id === id)) return state;
  const index = state.tabs.findIndex(tab => tab.id === id);
  const tabs = state.tabs.filter(tab => tab.id !== id);
  return { tabs, activeId: state.activeId === id ? tabs[Math.min(index, tabs.length - 1)].id : state.activeId };
}

export const workspaceSessionKey = (id: string) => id === 'default' ? 'engine.session' : `engine.workspace.${id}.session`;
export const workspaceSettingKey = (id: string, setting: string) => id === 'default' ? `engine.${setting}` : `engine.workspace.${id}.${setting}`;
