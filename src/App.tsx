import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiAssistantDrawer } from '@/components/AiAssistantDrawer';
import { NotebookCanvas } from '@/components/NotebookCanvas';
import { PageThumbnailsRail } from '@/components/PageThumbnailsRail';
import { SideInspector } from '@/components/SideInspector';
import { HIGHLIGHTER_SWATCHES, PEN_SWATCHES, TopToolbar } from '@/components/TopToolbar';
import {
  exportNotebookToMarkdown,
  exportNotebookToXoppJson,
  exportPageToPngDataUrl,
  exportPageToSvg,
  importNotebookFromXoppJson,
  triggerDataUrlDownload,
  triggerFileDownload,
} from '@/core/export';
import {
  addAudioBookmarkToPage,
  addLayerToPage,
  addPageToNotebook,
  canRedo,
  canUndo,
  clamp,
  createHistory,
  createNotebook,
  createPageFromAiStudyPlan,
  deletePageFromNotebook,
  duplicatePageInNotebook,
  getActiveNotebook,
  getActivePage,
  pushHistory,
  redoHistory,
  reorderPageInNotebook,
  toggleLayerVisibilityOnPage,
  undoHistory,
  updateActivePageInWorkspace,
  updateNotebookInWorkspace,
  type AiStudyPagePlan,
  type NotebookPage,
  type NotebookWorkspaceState,
  type PaperStyle,
  type ToolKind,
} from '@/core/notebook';
import { loadNotebookWorkspace, saveNotebookWorkspace } from '@/core/storage';
import { attachXournalppIntegrationProvider } from '@/nimi/notebooks-provider';
import { attachPassiveNimiLifecycle, type RequireRuntimeFn } from '@/nimi/runtime';

export interface AppProps {
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export function App({ requireRuntimeFn }: AppProps = {}) {
  const [history, setHistory] = useState(() => createHistory<NotebookWorkspaceState>(loadNotebookWorkspace()));
  const workspace = history.present;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const [activeTool, setActiveTool] = useState<ToolKind>('pen');
  const [penColor, setPenColor] = useState<string>(PEN_SWATCHES[0].color);
  const [highlighterColor, setHighlighterColor] = useState<string>(HIGHLIGHTER_SWATCHES[0].color);
  const [strokeWidth, setStrokeWidth] = useState<number>(3.0);
  const [pressureEnabled, setPressureEnabled] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(0.9);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [activeBookmarkId, setActiveBookmarkId] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<'auto' | 'light' | 'dark'>('auto');
  const [importError, setImportError] = useState<string | null>(null);

  const activeNotebook = getActiveNotebook(workspace);
  const activePage = getActivePage(activeNotebook);
  const activeColor = activeTool === 'highlighter' ? highlighterColor : penColor;

  // Persist locally to localStorage on every workspace update
  useEffect(() => {
    saveNotebookWorkspace(workspace);
  }, [workspace]);

  // Apply surface_tone theme attribute when user toggles manually; otherwise follow system auto
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'auto') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', themeMode);
    }
  }, [themeMode]);

  // Passive Nimi lifecycle & cross-app notebooks provider (zero startup prompts, retains all local state on disconnect)
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle();
    const detachProvider = attachXournalppIntegrationProvider({
      store: { readState: () => workspaceRef.current },
    });
    return () => {
      detachLifecycle();
      detachProvider();
    };
  }, []);

  const commitWorkspace = useCallback(
    (updater: (prev: NotebookWorkspaceState) => NotebookWorkspaceState) => {
      setHistory((prev) => pushHistory(prev, updater(prev.present)));
    },
    [],
  );

  const commitActivePage = useCallback(
    (updater: (page: NotebookPage) => NotebookPage) => {
      commitWorkspace((prev) => updateActivePageInWorkspace(prev, updater));
    },
    [commitWorkspace],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  // Keyboard shortcuts for Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const highlightedStrokeIds = useMemo(() => {
    if (!activeBookmarkId) return new Set<string>();
    const bm = activePage.audioBookmarks.find((item) => item.id === activeBookmarkId);
    return new Set<string>(bm?.linkedStrokeIds ?? []);
  }, [activeBookmarkId, activePage.audioBookmarks]);

  const handleSelectColor = (color: string) => {
    if (activeTool === 'highlighter') {
      setHighlighterColor(color);
    } else {
      setPenColor(color);
    }
  };

  const handleSelectNotebook = (notebookId: string) => {
    setActiveBookmarkId(null);
    commitWorkspace((prev) => ({ ...prev, activeNotebookId: notebookId }));
  };

  const handleCreateNotebook = () => {
    const nextNum = workspace.notebooks.length + 1;
    const nb = createNotebook({
      title: `Notebook ${nextNum}`,
      subject: 'Personal Ink Notes',
      paperStyle: 'ruled',
    });
    setActiveBookmarkId(null);
    commitWorkspace((prev) => ({
      ...prev,
      activeNotebookId: nb.id,
      notebooks: [...prev.notebooks, nb],
    }));
  };

  const handleSelectPage = (index: number) => {
    setActiveBookmarkId(null);
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) => ({
        ...nb,
        activePageIndex: clamp(index, 0, Math.max(0, nb.pages.length - 1)),
      })),
    );
  };

  const handleAddPage = () => {
    setActiveBookmarkId(null);
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) => addPageToNotebook(nb)),
    );
  };

  const handleDuplicatePage = (index: number) => {
    setActiveBookmarkId(null);
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) => duplicatePageInNotebook(nb, index)),
    );
  };

  const handleDeletePage = (index: number) => {
    setActiveBookmarkId(null);
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) => deletePageFromNotebook(nb, index)),
    );
  };

  const handleMovePage = (fromIndex: number, toIndex: number) => {
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) =>
        reorderPageInNotebook(nb, fromIndex, toIndex),
      ),
    );
  };

  const handleChangePaperStyle = (paperStyle: PaperStyle) => {
    commitActivePage((page) => ({ ...page, paperStyle }));
  };

  const handleAppendAiStudyPage = (plan: AiStudyPagePlan) => {
    const newPage = createPageFromAiStudyPlan(plan);
    setActiveBookmarkId(null);
    commitWorkspace((prev) =>
      updateNotebookInWorkspace(prev, activeNotebook.id, (nb) => addPageToNotebook(nb, newPage)),
    );
  };

  const safeSlug = activeNotebook.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '') || 'notebook';

  const handleExportSvg = () => {
    const svg = exportPageToSvg(activePage);
    triggerFileDownload(`${safeSlug}-page-${activeNotebook.activePageIndex + 1}.svg`, svg, 'image/svg+xml');
  };

  const handleExportPng = () => {
    try {
      const dataUrl = exportPageToPngDataUrl(activePage, 2);
      triggerDataUrlDownload(`${safeSlug}-page-${activeNotebook.activePageIndex + 1}.png`, dataUrl);
    } catch {
      setImportError('PNG export requires a browser Canvas 2D context.');
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportXoppJson = () => {
    const json = exportNotebookToXoppJson(activeNotebook);
    triggerFileDownload(`${safeSlug}.xopp.json`, json, 'application/json');
  };

  const handleExportMarkdown = () => {
    const md = exportNotebookToMarkdown(activeNotebook);
    triggerFileDownload(`${safeSlug}.md`, md, 'text/markdown');
  };

  const handleImportXoppJson = (file: File) => {
    setImportError(null);
    void file
      .text()
      .then((raw) => {
        const imported = importNotebookFromXoppJson(raw);
        setActiveBookmarkId(null);
        commitWorkspace((prev) => ({
          ...prev,
          activeNotebookId: imported.id,
          notebooks: [...prev.notebooks, imported],
        }));
      })
      .catch((err) => {
        setImportError(err instanceof Error ? err.message : 'Failed to import .xopp.json notebook.');
      });
  };

  const handleCycleTheme = () => {
    setThemeMode((prev) => (prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto'));
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--xpp-bg)] text-[var(--xpp-text)]">
      <TopToolbar
        notebooks={workspace.notebooks}
        activeNotebook={activeNotebook}
        activeTool={activeTool}
        activeColor={activeColor}
        strokeWidth={strokeWidth}
        pressureEnabled={pressureEnabled}
        paperStyle={activePage.paperStyle}
        zoom={zoom}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        inspectorOpen={inspectorOpen}
        aiDrawerOpen={aiDrawerOpen}
        themeMode={themeMode}
        onSelectNotebook={handleSelectNotebook}
        onCreateNotebook={handleCreateNotebook}
        onSelectTool={setActiveTool}
        onSelectColor={handleSelectColor}
        onSelectWidth={setStrokeWidth}
        onTogglePressure={() => setPressureEnabled((v) => !v)}
        onChangePaperStyle={handleChangePaperStyle}
        onZoomChange={(next) => setZoom(clamp(next, 0.5, 2.0))}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onToggleAiDrawer={() => setAiDrawerOpen((v) => !v)}
        onCycleTheme={handleCycleTheme}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
        onPrintPdf={handlePrintPdf}
        onExportXoppJson={handleExportXoppJson}
        onExportMarkdown={handleExportMarkdown}
        onImportXoppJson={handleImportXoppJson}
      />

      {importError && (
        <div
          role="alert"
          className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs text-red-600 dark:text-red-300"
        >
          <span>{importError}</span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <PageThumbnailsRail
          pages={activeNotebook.pages}
          activePageIndex={activeNotebook.activePageIndex}
          onSelectPage={handleSelectPage}
          onAddPage={handleAddPage}
          onDuplicatePage={handleDuplicatePage}
          onDeletePage={handleDeletePage}
          onMovePage={handleMovePage}
        />

        <NotebookCanvas
          page={activePage}
          activeTool={activeTool}
          activeColor={activeColor}
          strokeWidth={strokeWidth}
          pressureEnabled={pressureEnabled}
          zoom={zoom}
          highlightedStrokeIds={highlightedStrokeIds}
          onCommitPage={commitActivePage}
        />

        {inspectorOpen && (
          <SideInspector
            page={activePage}
            activeBookmarkId={activeBookmarkId}
            onSelectBookmark={setActiveBookmarkId}
            onAddLayer={(name) => commitActivePage((p) => addLayerToPage(p, name))}
            onToggleLayerVisibility={(layerId) =>
              commitActivePage((p) => toggleLayerVisibilityOnPage(p, layerId))
            }
            onSetActiveLayer={(layerId) =>
              commitActivePage((p) => ({ ...p, activeLayerId: layerId }))
            }
            onAddAudioBookmark={(input) =>
              commitActivePage((p) => addAudioBookmarkToPage(p, input))
            }
            onDeleteAudioBookmark={(bookmarkId) => {
              if (activeBookmarkId === bookmarkId) setActiveBookmarkId(null);
              commitActivePage((p) => ({
                ...p,
                audioBookmarks: p.audioBookmarks.filter((bm) => bm.id !== bookmarkId),
              }));
            }}
          />
        )}
      </div>

      <AiAssistantDrawer
        open={aiDrawerOpen}
        notebook={activeNotebook}
        onClose={() => setAiDrawerOpen(false)}
        onAppendStudyPage={handleAppendAiStudyPage}
        requireRuntimeFn={requireRuntimeFn}
      />
    </div>
  );
}
