import { useEffect, useState } from 'react';
import {
  Bookmark,
  Clock,
  Eye,
  EyeOff,
  Layers,
  Mic,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatTimestamp, type NotebookPage } from '@/core/notebook';

interface SideInspectorProps {
  readonly page: NotebookPage;
  readonly activeBookmarkId: string | null;
  readonly onSelectBookmark: (bookmarkId: string | null) => void;
  readonly onAddLayer: (name: string) => void;
  readonly onToggleLayerVisibility: (layerId: string) => void;
  readonly onSetActiveLayer: (layerId: string) => void;
  readonly onAddAudioBookmark: (input: {
    readonly timestampSec: number;
    readonly label: string;
    readonly note: string;
  }) => void;
  readonly onDeleteAudioBookmark: (bookmarkId: string) => void;
}

export function SideInspector({
  page,
  activeBookmarkId,
  onSelectBookmark,
  onAddLayer,
  onToggleLayerVisibility,
  onSetActiveLayer,
  onAddAudioBookmark,
  onDeleteAudioBookmark,
}: SideInspectorProps) {
  const [tab, setTab] = useState<'bookmarks' | 'layers'>('bookmarks');
  const [layerName, setLayerName] = useState('');
  const [isRecordingTimer, setIsRecordingTimer] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [bookmarkNote, setBookmarkNote] = useState('');

  useEffect(() => {
    if (!isRecordingTimer) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecordingTimer]);

  const handleAddBookmark = () => {
    onAddAudioBookmark({
      timestampSec: elapsedSec,
      label: bookmarkLabel.trim() || `Lecture Note @ ${formatTimestamp(elapsedSec)}`,
      note: bookmarkNote.trim(),
    });
    setBookmarkLabel('');
    setBookmarkNote('');
  };

  const handleAddLayer = () => {
    onAddLayer(layerName.trim() || `Layer ${page.layers.length + 1}`);
    setLayerName('');
  };

  return (
    <aside
      aria-label="Page layers and lecture audio bookmarks"
      className="xpp-rail flex w-64 shrink-0 flex-col border-l border-[var(--xpp-border)]"
    >
      <div className="grid grid-cols-2 border-b border-[var(--xpp-border)] p-1.5">
        <button
          type="button"
          onClick={() => setTab('bookmarks')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition ${
            tab === 'bookmarks'
              ? 'bg-[var(--xpp-brand)] text-white shadow-xs'
              : 'text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface-subtle)]'
          }`}
        >
          <Mic className="h-3.5 w-3.5" />
          Audio ({page.audioBookmarks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('layers')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition ${
            tab === 'layers'
              ? 'bg-[var(--xpp-brand)] text-white shadow-xs'
              : 'text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface-subtle)]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Layers ({page.layers.length})
        </button>
      </div>

      {tab === 'bookmarks' ? (
        <div className="flex flex-1 flex-col overflow-y-auto p-3">
          <div className="mb-3 rounded-lg border border-[var(--xpp-border)] bg-[var(--xpp-surface-subtle)] p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--xpp-text)]">
                <Clock className="h-3.5 w-3.5 text-[var(--xpp-brand)]" />
                Lecture Timer
              </span>
              <span className="font-mono text-sm font-bold text-[var(--xpp-brand)]">
                {formatTimestamp(elapsedSec)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsRecordingTimer((v) => !v)}
                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-white transition ${
                  isRecordingTimer
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[var(--xpp-brand)] hover:bg-[var(--xpp-brand-dark)]'
                }`}
              >
                {isRecordingTimer ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Start
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRecordingTimer(false);
                  setElapsedSec(0);
                }}
                className="rounded-md border border-[var(--xpp-border-strong)] px-2 py-1.5 text-xs font-medium text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface)]"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="mb-3 space-y-1.5 rounded-lg border border-[var(--xpp-border)] bg-[var(--xpp-surface)] p-2.5">
            <div className="text-[11px] font-semibold text-[var(--xpp-text-soft)] uppercase">
              Add Timestamped Marker
            </div>
            <input
              type="text"
              value={bookmarkLabel}
              onChange={(e) => setBookmarkLabel(e.target.value)}
              placeholder="Topic (e.g. Proof Step 2)"
              className="xpp-input w-full px-2 py-1 text-xs"
            />
            <textarea
              rows={2}
              value={bookmarkNote}
              onChange={(e) => setBookmarkNote(e.target.value)}
              placeholder="Note linked to recent ink strokes..."
              className="xpp-input w-full resize-none px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={handleAddBookmark}
              className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[var(--xpp-brand)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--xpp-brand-dark)]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Drop Bookmark @ {formatTimestamp(elapsedSec)}
            </button>
          </div>

          <div className="space-y-2">
            {page.audioBookmarks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--xpp-border-strong)] p-3 text-center text-xs text-[var(--xpp-text-soft)]">
                No lecture audio bookmarks on this page yet.
              </p>
            ) : (
              page.audioBookmarks.map((bm) => {
                const selected = bm.id === activeBookmarkId;
                return (
                  <div
                    key={bm.id}
                    className={`rounded-lg border p-2 text-xs transition ${
                      selected
                        ? 'border-[var(--xpp-brand)] bg-[var(--xpp-brand-soft)]'
                        : 'border-[var(--xpp-border)] bg-[var(--xpp-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectBookmark(selected ? null : bm.id)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[var(--xpp-brand)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {formatTimestamp(bm.timestampSec)}
                          </span>
                          <span className="font-semibold text-[var(--xpp-text)]">{bm.label}</span>
                        </div>
                        {bm.note && (
                          <p className="mt-1 text-[11px] leading-snug text-[var(--xpp-text-muted)]">
                            {bm.note}
                          </p>
                        )}
                        <div className="mt-1 text-[10px] text-[var(--xpp-text-soft)]">
                          {bm.linkedStrokeIds.length} linked stroke
                          {bm.linkedStrokeIds.length === 1 ? '' : 's'}
                          {selected ? ' · Highlighted on page' : ' · Click to highlight'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAudioBookmark(bm.id)}
                        className="rounded p-1 text-[var(--xpp-text-soft)] hover:bg-red-500/10 hover:text-red-500"
                        title="Delete bookmark"
                        aria-label={`Delete bookmark ${bm.label}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-y-auto p-3">
          <div className="mb-3 flex gap-1.5">
            <input
              type="text"
              value={layerName}
              onChange={(e) => setLayerName(e.target.value)}
              placeholder="New layer name..."
              className="xpp-input flex-1 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={handleAddLayer}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--xpp-brand)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--xpp-brand-dark)]"
              title="Add page layer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            {page.layers.map((layer) => {
              const isActive = layer.id === page.activeLayerId;
              const itemCount =
                page.strokes.filter((s) => s.layerId === layer.id).length +
                page.shapes.filter((s) => s.layerId === layer.id).length +
                page.textBoxes.filter((t) => t.layerId === layer.id).length +
                page.latexBlocks.filter((eq) => eq.layerId === layer.id).length;

              return (
                <div
                  key={layer.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                    isActive
                      ? 'border-[var(--xpp-brand)] bg-[var(--xpp-brand-soft)]'
                      : 'border-[var(--xpp-border)] bg-[var(--xpp-surface)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSetActiveLayer(layer.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-semibold text-[var(--xpp-text)]">
                      {layer.name}
                    </div>
                    <div className="text-[10px] text-[var(--xpp-text-soft)]">
                      {itemCount} element{itemCount === 1 ? '' : 's'}
                      {isActive ? ' · Active' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLayerVisibility(layer.id)}
                    className="rounded p-1.5 text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface-subtle)]"
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5 text-[var(--xpp-brand)]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 opacity-50" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
