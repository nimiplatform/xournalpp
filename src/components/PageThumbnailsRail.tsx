import { ArrowDown, ArrowUp, Copy, FilePlus2, Trash2 } from 'lucide-react';
import {
  buildSmoothCenterlinePath,
  getPaperBackgroundColor,
  PAPER_STYLE_OPTIONS,
  type NotebookPage,
} from '@/core/notebook';

interface PageThumbnailsRailProps {
  readonly pages: readonly NotebookPage[];
  readonly activePageIndex: number;
  readonly onSelectPage: (index: number) => void;
  readonly onAddPage: () => void;
  readonly onDuplicatePage: (index: number) => void;
  readonly onDeletePage: (index: number) => void;
  readonly onMovePage: (fromIndex: number, toIndex: number) => void;
}

function getPaperShortLabel(style: NotebookPage['paperStyle']): string {
  return PAPER_STYLE_OPTIONS.find((opt) => opt.id === style)?.shortLabel ?? style;
}

export function PageThumbnailsRail({
  pages,
  activePageIndex,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onMovePage,
}: PageThumbnailsRailProps) {
  return (
    <aside
      aria-label="Page thumbnails"
      className="xpp-rail flex w-44 shrink-0 flex-col border-r border-[var(--xpp-border)] select-none"
    >
      <div className="flex items-center justify-between border-b border-[var(--xpp-border)] px-3 py-2">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--xpp-text-soft)] uppercase">
          Pages
        </span>
        <button
          type="button"
          onClick={onAddPage}
          className="inline-flex items-center gap-1 rounded-md bg-[var(--xpp-brand)] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[var(--xpp-brand-dark)]"
          title="Add new page"
          data-testid="xpp-add-page-btn"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
        {pages.map((page, index) => {
          const isActive = index === activePageIndex;
          const visibleLayers = new Set(page.layers.filter((l) => l.visible).map((l) => l.id));
          return (
            <div
              key={page.id}
              className={`group rounded-lg border p-1.5 transition ${
                isActive
                  ? 'border-[var(--xpp-brand)] bg-[var(--xpp-brand-soft)] shadow-sm'
                  : 'border-[var(--xpp-border)] bg-[var(--xpp-surface)] hover:border-[var(--xpp-border-strong)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPage(index)}
                className="block w-full text-left"
              >
                <div className="relative mb-1.5 aspect-[3/4] w-full overflow-hidden rounded border border-slate-200 bg-white shadow-inner">
                  <svg
                    viewBox={`0 0 ${page.width} ${page.height}`}
                    className="h-full w-full"
                    aria-hidden="true"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={page.width}
                      height={page.height}
                      fill={getPaperBackgroundColor(page.paperStyle)}
                    />
                    {page.paperStyle === 'ruled' && (
                      <>
                        <line x1="56" y1="0" x2="56" y2={page.height} stroke="#fca5a5" strokeWidth="4" />
                        {[160, 280, 400, 520, 640, 760, 880].map((y) => (
                          <line key={y} x1="0" y1={y} x2={page.width} y2={y} stroke="#dbeafe" strokeWidth="3" />
                        ))}
                      </>
                    )}
                    {page.paperStyle === 'graph' && (
                      <>
                        {[160, 320, 480, 640].map((x) => (
                          <line key={`gx-${x}`} x1={x} y1="0" x2={x} y2={page.height} stroke="#e2e8f0" strokeWidth="3" />
                        ))}
                        {[160, 320, 480, 640, 800, 960].map((y) => (
                          <line key={`gy-${y}`} x1="0" y1={y} x2={page.width} y2={y} stroke="#e2e8f0" strokeWidth="3" />
                        ))}
                      </>
                    )}
                    {page.shapes
                      .filter((s) => visibleLayers.has(s.layerId))
                      .map((s) => (
                        <rect
                          key={s.id}
                          x={Math.min(s.x1, s.x2)}
                          y={Math.min(s.y1, s.y2)}
                          width={Math.max(12, Math.abs(s.x2 - s.x1))}
                          height={Math.max(12, Math.abs(s.y2 - s.y1))}
                          fill="none"
                          stroke={s.color}
                          strokeWidth="7"
                          rx={s.kind === 'circle' ? 999 : 8}
                        />
                      ))}
                    {page.strokes
                      .filter((s) => visibleLayers.has(s.layerId))
                      .map((s) => (
                        <path
                          key={s.id}
                          d={buildSmoothCenterlinePath(s.points)}
                          fill="none"
                          stroke={s.color}
                          strokeWidth={Math.max(6, s.width * 2.2)}
                          strokeLinecap="round"
                          opacity={s.opacity}
                        />
                      ))}
                    {page.textBoxes
                      .filter((t) => visibleLayers.has(t.layerId))
                      .slice(0, 6)
                      .map((t) => (
                        <rect
                          key={t.id}
                          x={t.x}
                          y={t.y}
                          width={Math.min(t.width, 520)}
                          height={t.bold ? 28 : 18}
                          rx="4"
                          fill={t.color}
                          opacity="0.28"
                        />
                      ))}
                    {page.latexBlocks
                      .filter((eq) => visibleLayers.has(eq.layerId))
                      .slice(0, 5)
                      .map((eq) => (
                        <rect
                          key={eq.id}
                          x={eq.x}
                          y={eq.y}
                          width="260"
                          height="34"
                          rx="6"
                          fill="#2563eb"
                          opacity="0.24"
                        />
                      ))}
                  </svg>
                  <span className="absolute top-1 left-1 rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="absolute right-1 bottom-1 rounded bg-white/90 px-1 py-0.5 text-[9px] font-semibold text-slate-600 shadow-xs">
                    {getPaperShortLabel(page.paperStyle)}
                  </span>
                </div>

                <div className="truncate text-[11px] font-medium text-[var(--xpp-text)]" title={page.title}>
                  {page.title}
                </div>
              </button>

              <div className="mt-1.5 flex items-center justify-between gap-0.5 border-t border-[var(--xpp-border)] pt-1">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMovePage(index, index - 1)}
                    className="rounded p-1 text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)] hover:text-[var(--xpp-text)] disabled:opacity-30"
                    title="Move page up"
                    aria-label={`Move page ${index + 1} up`}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === pages.length - 1}
                    onClick={() => onMovePage(index, index + 1)}
                    className="rounded p-1 text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)] hover:text-[var(--xpp-text)] disabled:opacity-30"
                    title="Move page down"
                    aria-label={`Move page ${index + 1} down`}
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onDuplicatePage(index)}
                    className="rounded p-1 text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)] hover:text-[var(--xpp-text)]"
                    title="Duplicate page"
                    aria-label={`Duplicate page ${index + 1}`}
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={pages.length <= 1}
                    onClick={() => onDeletePage(index)}
                    className="rounded p-1 text-[var(--xpp-text-soft)] hover:bg-red-500/10 hover:text-red-500 disabled:opacity-30"
                    title="Delete page"
                    aria-label={`Delete page ${index + 1}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
