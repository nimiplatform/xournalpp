import type { NotebookWorkspaceState } from './notebook';
import { createDefaultWorkspaceState } from './presets';

export const XOURNALPP_STORAGE_KEY = 'xournalpp.nimi.workspace.v1';

export function loadNotebookWorkspace(): NotebookWorkspaceState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultWorkspaceState();
  }
  try {
    const raw = window.localStorage.getItem(XOURNALPP_STORAGE_KEY);
    if (!raw) {
      return createDefaultWorkspaceState();
    }
    const parsed = JSON.parse(raw) as Partial<NotebookWorkspaceState>;
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.notebooks) &&
      parsed.notebooks.length > 0 &&
      typeof parsed.activeNotebookId === 'string'
    ) {
      const hasValidPages = parsed.notebooks.every(
        (nb) => nb && typeof nb.id === 'string' && Array.isArray(nb.pages) && nb.pages.length > 0,
      );
      if (hasValidPages) {
        return parsed as NotebookWorkspaceState;
      }
    }
  } catch {
    // Fall back cleanly to preloaded illustrated notebooks.
  }
  return createDefaultWorkspaceState();
}

export function saveNotebookWorkspace(state: NotebookWorkspaceState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(XOURNALPP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota overflow gracefully while keeping in-memory workspace intact.
  }
}
