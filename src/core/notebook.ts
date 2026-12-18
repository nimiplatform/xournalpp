export type PaperStyle =
  | 'ruled'
  | 'graph'
  | 'dot'
  | 'plain'
  | 'isometric'
  | 'music';

export interface PaperStyleOption {
  readonly id: PaperStyle;
  readonly label: string;
  readonly shortLabel: string;
  readonly paperBg: string;
}

export const PAPER_STYLE_OPTIONS: readonly PaperStyleOption[] = Object.freeze([
  { id: 'ruled', label: 'Ruled College', shortLabel: 'Ruled', paperBg: '#ffffff' },
  { id: 'graph', label: '5mm Graph', shortLabel: 'Graph', paperBg: '#ffffff' },
  { id: 'dot', label: 'Dot Grid', shortLabel: 'Dot', paperBg: '#fdfefe' },
  { id: 'plain', label: 'Plain Ivory', shortLabel: 'Ivory', paperBg: '#fefcf6' },
  { id: 'isometric', label: 'Isometric', shortLabel: 'Iso', paperBg: '#ffffff' },
  { id: 'music', label: 'Music Staff', shortLabel: 'Music', paperBg: '#fffef9' },
]);

export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1060;

export type ToolKind =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'axes'
  | 'text'
  | 'latex';

export type ShapeKind = 'line' | 'rect' | 'circle' | 'arrow' | 'axes';

export interface StrokePoint {
  readonly x: number;
  readonly y: number;
  readonly pressure: number;
}

export interface InkStroke {
  readonly id: string;
  readonly layerId: string;
  readonly kind: 'pen' | 'highlighter';
  readonly color: string;
  readonly width: number;
  readonly opacity: number;
  readonly points: readonly StrokePoint[];
  readonly bookmarkId?: string;
}

export interface ShapeItem {
  readonly id: string;
  readonly layerId: string;
  readonly kind: ShapeKind;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly strokeWidth: number;
  readonly fill?: string;
  readonly label?: string;
}

export interface TextBoxItem {
  readonly id: string;
  readonly layerId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly text: string;
  readonly color: string;
  readonly fontSize: number;
  readonly bold?: boolean;
}

export interface LatexBlockItem {
  readonly id: string;
  readonly layerId: string;
  readonly x: number;
  readonly y: number;
  readonly latex: string;
  readonly color: string;
  readonly fontSize: number;
  readonly label?: string;
}

export interface PageLayer {
  readonly id: string;
  readonly name: string;
  readonly visible: boolean;
}

export interface AudioBookmark {
  readonly id: string;
  readonly timestampSec: number;
  readonly label: string;
  readonly note: string;
  readonly linkedStrokeIds: readonly string[];
}

export interface NotebookPage {
  readonly id: string;
  readonly title: string;
  readonly paperStyle: PaperStyle;
  readonly width: number;
  readonly height: number;
  readonly layers: readonly PageLayer[];
  readonly activeLayerId: string;
  readonly strokes: readonly InkStroke[];
  readonly shapes: readonly ShapeItem[];
  readonly textBoxes: readonly TextBoxItem[];
  readonly latexBlocks: readonly LatexBlockItem[];
  readonly audioBookmarks: readonly AudioBookmark[];
}

export interface Notebook {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly accentColor: string;
  readonly updatedAt: string;
  readonly activePageIndex: number;
  readonly pages: readonly NotebookPage[];
}

export interface NotebookWorkspaceState {
  readonly version: 1;
  readonly activeNotebookId: string;
  readonly notebooks: readonly Notebook[];
}

export interface AiStudyEquation {
  readonly label?: string;
  readonly latex: string;
}

export interface AiStudyTextBox {
  readonly heading?: string;
  readonly text: string;
}

export interface AiStudyShape {
  readonly kind: ShapeKind;
  readonly label?: string;
  readonly color?: string;
}

export interface AiStudyPagePlan {
  readonly pageTitle: string;
  readonly paperStyle: PaperStyle;
  readonly summary: string;
  readonly equations: readonly AiStudyEquation[];
  readonly textBoxes: readonly AiStudyTextBox[];
  readonly shapes: readonly AiStudyShape[];
}

export interface HistoryStack<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
}

const MAX_HISTORY_ENTRIES = 60;

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}-${ts}${rand}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isPaperStyle(value: unknown): value is PaperStyle {
  return (
    value === 'ruled' ||
    value === 'graph' ||
    value === 'dot' ||
    value === 'plain' ||
    value === 'isometric' ||
    value === 'music'
  );
}

export function isShapeKind(value: unknown): value is ShapeKind {
  return (
    value === 'line' ||
    value === 'rect' ||
    value === 'circle' ||
    value === 'arrow' ||
    value === 'axes'
  );
}

export function getPaperBackgroundColor(style: PaperStyle): string {
  return PAPER_STYLE_OPTIONS.find((opt) => opt.id === style)?.paperBg ?? '#ffffff';
}

export function createEmptyPage(options: {
  readonly id?: string;
  readonly title?: string;
  readonly paperStyle?: PaperStyle;
} = {}): NotebookPage {
  const baseLayerId = createId('layer');
  return {
    id: options.id ?? createId('page'),
    title: options.title?.trim() || 'Untitled Page',
    paperStyle: options.paperStyle ?? 'ruled',
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    layers: [
      { id: baseLayerId, name: 'Ink & Notes', visible: true },
      { id: createId('layer'), name: 'Highlights & Callouts', visible: true },
    ],
    activeLayerId: baseLayerId,
    strokes: [],
    shapes: [],
    textBoxes: [],
    latexBlocks: [],
    audioBookmarks: [],
  };
}

/* =========================================================================
 * Pressure-Sensitive Ink Smoothing & Variable-Width Ribbon Path Geometry
 * ========================================================================= */

/**
 * Smooths raw pointer samples using distance decimation followed by Chaikin
 * corner-cutting interpolation while preserving normalized stylus pressure.
 */
export function smoothStrokePoints(
  points: readonly StrokePoint[],
  options: { readonly minDistance?: number; readonly iterations?: number } = {},
): StrokePoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [
      {
        x: points[0].x,
        y: points[0].y,
        pressure: clamp(points[0].pressure, 0.12, 1),
      },
    ];
  }

  const minDistance = options.minDistance ?? 1.4;
  const filtered: StrokePoint[] = [
    {
      x: points[0].x,
      y: points[0].y,
      pressure: clamp(points[0].pressure, 0.12, 1),
    },
  ];

  for (let i = 1; i < points.length; i += 1) {
    const prev = filtered[filtered.length - 1];
    const curr = points[i];
    const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (dist >= minDistance || i === points.length - 1) {
      // Exponentially smooth pressure transitions so tips feel natural.
      const smoothedPressure =
        prev.pressure * 0.35 + clamp(curr.pressure, 0.12, 1) * 0.65;
      filtered.push({
        x: curr.x,
        y: curr.y,
        pressure: Number(smoothedPressure.toFixed(3)),
      });
    }
  }

  if (filtered.length <= 2) {
    return filtered;
  }

  const iterations = Math.max(0, Math.min(3, options.iterations ?? 2));
  let current = filtered;

  for (let iter = 0; iter < iterations; iter += 1) {
    const next: StrokePoint[] = [current[0]];
    for (let i = 0; i < current.length - 1; i += 1) {
      const a = current[i];
      const b = current[i + 1];
      next.push({
        x: Number((a.x * 0.75 + b.x * 0.25).toFixed(2)),
        y: Number((a.y * 0.75 + b.y * 0.25).toFixed(2)),
        pressure: Number((a.pressure * 0.75 + b.pressure * 0.25).toFixed(3)),
      });
      next.push({
        x: Number((a.x * 0.25 + b.x * 0.75).toFixed(2)),
        y: Number((a.y * 0.25 + b.y * 0.75).toFixed(2)),
        pressure: Number((a.pressure * 0.25 + b.pressure * 0.75).toFixed(3)),
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }

  return current;
}

/**
 * Computes effective stroke radius at a point based on stylus pressure.
 * Modulates between 45% and 145% of nominal width so pressure changes are crisp.
 */
export function computePressureWidth(baseWidth: number, pressure: number): number {
  const normalized = clamp(Number.isFinite(pressure) ? pressure : 0.5, 0.1, 1);
  return Math.max(0.6, baseWidth * (0.45 + normalized * 1.0));
}

/**
 * Generates a smooth quadratic SVG centerline path (`M ... Q ...`) suitable for
 * highlighter strokes or uniform paths.
 */
export function buildSmoothCenterlinePath(points: readonly StrokePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.1).toFixed(1)} ${(p.y + 0.1).toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

/**
 * Builds a closed SVG outline polygon (`M ... Z`) whose width varies continuously
 * along the stroke according to each point's stylus pressure.
 */
export function buildVariableWidthStrokePath(
  points: readonly StrokePoint[],
  baseWidth: number,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    const r = computePressureWidth(baseWidth, p.pressure) * 0.5;
    return [
      `M ${(p.x - r).toFixed(1)} ${p.y.toFixed(1)}`,
      `A ${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(p.x + r).toFixed(1)} ${p.y.toFixed(1)}`,
      `A ${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(p.x - r).toFixed(1)} ${p.y.toFixed(1)}`,
      'Z',
    ].join(' ');
  }

  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];

  for (let i = 0; i < points.length; i += 1) {
    const curr = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) {
      dx = 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }

    // Normal vector perpendicular to tangent
    const nx = -dy;
    const ny = dx;

    // Slight taper on start/end tips
    const endTaper = i === 0 || i === points.length - 1 ? 0.72 : 1;
    const halfW = computePressureWidth(baseWidth, curr.pressure) * 0.5 * endTaper;
    left.push({ x: curr.x + nx * halfW, y: curr.y + ny * halfW });
    right.push({ x: curr.x - nx * halfW, y: curr.y - ny * halfW });
  }

  const parts: string[] = [`M ${left[0].x.toFixed(1)} ${left[0].y.toFixed(1)}`];
  for (let i = 1; i < left.length; i += 1) {
    parts.push(`L ${left[i].x.toFixed(1)} ${left[i].y.toFixed(1)}`);
  }
  for (let i = right.length - 1; i >= 0; i -= 1) {
    parts.push(`L ${right[i].x.toFixed(1)} ${right[i].y.toFixed(1)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/* =========================================================================
 * Accurate Geometry Distance & Stroke / Shape Eraser Hit-Testing
 * ========================================================================= */

export function distancePointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function hitTestStroke(
  stroke: InkStroke,
  x: number,
  y: number,
  eraserRadius: number,
): boolean {
  if (stroke.points.length === 0) return false;
  const threshold = eraserRadius + stroke.width * 0.6;

  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    return Math.hypot(x - p.x, y - p.y) <= threshold;
  }

  for (let i = 0; i < stroke.points.length - 1; i += 1) {
    const a = stroke.points[i];
    const b = stroke.points[i + 1];
    if (distancePointToSegment(x, y, a.x, a.y, b.x, b.y) <= threshold) {
      return true;
    }
  }
  return false;
}

export function hitTestShape(
  shape: ShapeItem,
  x: number,
  y: number,
  eraserRadius: number,
): boolean {
  const tol = eraserRadius + shape.strokeWidth * 0.6 + 3;
  if (shape.kind === 'line' || shape.kind === 'arrow') {
    return distancePointToSegment(x, y, shape.x1, shape.y1, shape.x2, shape.y2) <= tol;
  }

  const minX = Math.min(shape.x1, shape.x2);
  const maxX = Math.max(shape.x1, shape.x2);
  const minY = Math.min(shape.y1, shape.y2);
  const maxY = Math.max(shape.y1, shape.y2);

  if (shape.kind === 'rect') {
    return (
      distancePointToSegment(x, y, minX, minY, maxX, minY) <= tol ||
      distancePointToSegment(x, y, maxX, minY, maxX, maxY) <= tol ||
      distancePointToSegment(x, y, maxX, maxY, minX, maxY) <= tol ||
      distancePointToSegment(x, y, minX, maxY, minX, minY) <= tol
    );
  }

  if (shape.kind === 'circle') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = Math.max(1, (maxX - minX) / 2);
    const ry = Math.max(1, (maxY - minY) / 2);
    const normDist = Math.hypot((x - cx) / rx, (y - cy) / ry);
    const avgR = (rx + ry) / 2;
    return Math.abs(normDist - 1) * avgR <= tol;
  }

  // Coordinate axes: horizontal & vertical axis crossbars
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  return (
    distancePointToSegment(x, y, minX, midY, maxX, midY) <= tol ||
    distancePointToSegment(x, y, midX, minY, midX, maxY) <= tol
  );
}

export function eraseAtPoint(
  page: NotebookPage,
  x: number,
  y: number,
  eraserRadius = 14,
): { readonly page: NotebookPage; readonly erasedCount: number } {
  const visibleLayers = new Set(
    page.layers.filter((layer) => layer.visible).map((layer) => layer.id),
  );

  const removedStrokeIds = new Set<string>();
  const remainingStrokes = page.strokes.filter((stroke) => {
    if (!visibleLayers.has(stroke.layerId)) return true;
    const hit = hitTestStroke(stroke, x, y, eraserRadius);
    if (hit) removedStrokeIds.add(stroke.id);
    return !hit;
  });

  const remainingShapes = page.shapes.filter((shape) => {
    if (!visibleLayers.has(shape.layerId)) return true;
    return !hitTestShape(shape, x, y, eraserRadius);
  });

  const erasedCount =
    removedStrokeIds.size + (page.shapes.length - remainingShapes.length);
  if (erasedCount === 0) {
    return { page, erasedCount: 0 };
  }

  const cleanedBookmarks =
    removedStrokeIds.size > 0
      ? page.audioBookmarks.map((bm) => ({
          ...bm,
          linkedStrokeIds: bm.linkedStrokeIds.filter((id) => !removedStrokeIds.has(id)),
        }))
      : page.audioBookmarks;

  return {
    erasedCount,
    page: {
      ...page,
      strokes: remainingStrokes,
      shapes: remainingShapes,
      audioBookmarks: cleanedBookmarks,
    },
  };
}

/* =========================================================================
 * Page, Layer, Audio Bookmark, and Notebook Pure Operations
 * ========================================================================= */

export function getActiveNotebook(state: NotebookWorkspaceState): Notebook {
  return (
    state.notebooks.find((nb) => nb.id === state.activeNotebookId) ?? state.notebooks[0]
  );
}

export function getActivePage(notebook: Notebook): NotebookPage {
  const safeIndex = clamp(notebook.activePageIndex, 0, Math.max(0, notebook.pages.length - 1));
  return notebook.pages[safeIndex] ?? notebook.pages[0];
}

export function updateNotebookInWorkspace(
  state: NotebookWorkspaceState,
  notebookId: string,
  updater: (notebook: Notebook) => Notebook,
): NotebookWorkspaceState {
  const now = new Date().toISOString();
  return {
    ...state,
    notebooks: state.notebooks.map((nb) =>
      nb.id === notebookId ? { ...updater(nb), updatedAt: now } : nb,
    ),
  };
}

export function updateActivePageInWorkspace(
  state: NotebookWorkspaceState,
  updater: (page: NotebookPage) => NotebookPage,
): NotebookWorkspaceState {
  const active = getActiveNotebook(state);
  if (!active) return state;
  const pageIdx = clamp(active.activePageIndex, 0, Math.max(0, active.pages.length - 1));
  return updateNotebookInWorkspace(state, active.id, (nb) => ({
    ...nb,
    pages: nb.pages.map((p, idx) => (idx === pageIdx ? updater(p) : p)),
  }));
}

export function addPageToNotebook(
  notebook: Notebook,
  page?: NotebookPage,
): Notebook {
  const current = getActivePage(notebook);
  const newPage =
    page ??
    createEmptyPage({
      title: `Page ${notebook.pages.length + 1}`,
      paperStyle: current?.paperStyle ?? 'ruled',
    });
  const pages = [...notebook.pages, newPage];
  return {
    ...notebook,
    pages,
    activePageIndex: pages.length - 1,
    updatedAt: new Date().toISOString(),
  };
}

export function duplicatePageInNotebook(
  notebook: Notebook,
  pageIndex: number,
): Notebook {
  const source = notebook.pages[pageIndex];
  if (!source) return notebook;

  const layerMap = new Map<string, string>();
  const clonedLayers = source.layers.map((layer) => {
    const nextId = createId('layer');
    layerMap.set(layer.id, nextId);
    return { ...layer, id: nextId };
  });

  const strokeMap = new Map<string, string>();
  const clonedStrokes = source.strokes.map((stroke) => {
    const nextId = createId('stroke');
    strokeMap.set(stroke.id, nextId);
    return {
      ...stroke,
      id: nextId,
      layerId: layerMap.get(stroke.layerId) ?? clonedLayers[0].id,
      points: stroke.points.map((pt) => ({ ...pt })),
    };
  });

  const copy: NotebookPage = {
    ...source,
    id: createId('page'),
    title: `${source.title} (Copy)`,
    layers: clonedLayers,
    activeLayerId: layerMap.get(source.activeLayerId) ?? clonedLayers[0].id,
    strokes: clonedStrokes,
    shapes: source.shapes.map((shape) => ({
      ...shape,
      id: createId('shape'),
      layerId: layerMap.get(shape.layerId) ?? clonedLayers[0].id,
    })),
    textBoxes: source.textBoxes.map((tb) => ({
      ...tb,
      id: createId('txt'),
      layerId: layerMap.get(tb.layerId) ?? clonedLayers[0].id,
    })),
    latexBlocks: source.latexBlocks.map((eq) => ({
      ...eq,
      id: createId('tex'),
      layerId: layerMap.get(eq.layerId) ?? clonedLayers[0].id,
    })),
    audioBookmarks: source.audioBookmarks.map((bm) => ({
      ...bm,
      id: createId('bm'),
      linkedStrokeIds: bm.linkedStrokeIds
        .map((id) => strokeMap.get(id))
        .filter((id): id is string => Boolean(id)),
    })),
  };

  const pages = [
    ...notebook.pages.slice(0, pageIndex + 1),
    copy,
    ...notebook.pages.slice(pageIndex + 1),
  ];

  return {
    ...notebook,
    pages,
    activePageIndex: pageIndex + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function deletePageFromNotebook(
  notebook: Notebook,
  pageIndex: number,
): Notebook {
  if (notebook.pages.length <= 1) return notebook;
  if (pageIndex < 0 || pageIndex >= notebook.pages.length) return notebook;

  const pages = notebook.pages.filter((_, idx) => idx !== pageIndex);
  const nextActive = clamp(
    notebook.activePageIndex >= pages.length
      ? pages.length - 1
      : notebook.activePageIndex > pageIndex
        ? notebook.activePageIndex - 1
        : notebook.activePageIndex,
    0,
    pages.length - 1,
  );

  return {
    ...notebook,
    pages,
    activePageIndex: nextActive,
    updatedAt: new Date().toISOString(),
  };
}

export function reorderPageInNotebook(
  notebook: Notebook,
  fromIndex: number,
  toIndex: number,
): Notebook {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= notebook.pages.length ||
    toIndex >= notebook.pages.length
  ) {
    return notebook;
  }

  const pages = [...notebook.pages];
  const [moved] = pages.splice(fromIndex, 1);
  pages.splice(toIndex, 0, moved);

  let nextActive = notebook.activePageIndex;
  if (notebook.activePageIndex === fromIndex) {
    nextActive = toIndex;
  } else if (fromIndex < notebook.activePageIndex && toIndex >= notebook.activePageIndex) {
    nextActive = notebook.activePageIndex - 1;
  } else if (fromIndex > notebook.activePageIndex && toIndex <= notebook.activePageIndex) {
    nextActive = notebook.activePageIndex + 1;
  }

  return {
    ...notebook,
    pages,
    activePageIndex: nextActive,
    updatedAt: new Date().toISOString(),
  };
}

export function addLayerToPage(page: NotebookPage, name?: string): NotebookPage {
  const newLayer: PageLayer = {
    id: createId('layer'),
    name: name?.trim() || `Layer ${page.layers.length + 1}`,
    visible: true,
  };
  return {
    ...page,
    layers: [...page.layers, newLayer],
    activeLayerId: newLayer.id,
  };
}

export function toggleLayerVisibilityOnPage(
  page: NotebookPage,
  layerId: string,
): NotebookPage {
  return {
    ...page,
    layers: page.layers.map((layer) =>
      layer.id === layerId ? { ...layer, visible: !layer.visible } : layer,
    ),
  };
}

export function addAudioBookmarkToPage(
  page: NotebookPage,
  input: {
    readonly timestampSec: number;
    readonly label: string;
    readonly note: string;
    readonly linkedStrokeIds?: readonly string[];
  },
): NotebookPage {
  const defaultLinked =
    input.linkedStrokeIds !== undefined
      ? [...input.linkedStrokeIds]
      : page.strokes.slice(-3).map((s) => s.id);
  const bookmark: AudioBookmark = {
    id: createId('bm'),
    timestampSec: Math.max(0, Math.round(input.timestampSec)),
    label: input.label.trim() || `Marker ${formatTimestamp(input.timestampSec)}`,
    note: input.note.trim(),
    linkedStrokeIds: defaultLinked,
  };
  return {
    ...page,
    audioBookmarks: [...page.audioBookmarks, bookmark].sort(
      (a, b) => a.timestampSec - b.timestampSec,
    ),
  };
}

export function createNotebook(options: {
  readonly title: string;
  readonly subject?: string;
  readonly paperStyle?: PaperStyle;
  readonly accentColor?: string;
}): Notebook {
  const page = createEmptyPage({
    title: 'Page 1 — Notes',
    paperStyle: options.paperStyle ?? 'ruled',
  });
  return {
    id: createId('nb'),
    title: options.title.trim() || 'Untitled Notebook',
    subject: options.subject?.trim() || 'General Notes',
    accentColor: options.accentColor ?? '#2563eb',
    updatedAt: new Date().toISOString(),
    activePageIndex: 0,
    pages: [page],
  };
}

/* =========================================================================
 * Undo / Redo Immutable History Stack
 * ========================================================================= */

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(history: HistoryStack<T>, next: T): HistoryStack<T> {
  if (Object.is(history.present, next)) return history;
  const past = [...history.past, history.present].slice(-MAX_HISTORY_ENTRIES);
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(history: HistoryStack<T>): HistoryStack<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function redoHistory<T>(history: HistoryStack<T>): HistoryStack<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY_ENTRIES),
    present: next,
    future: history.future.slice(1),
  };
}

export function canUndo<T>(history: HistoryStack<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: HistoryStack<T>): boolean {
  return history.future.length > 0;
}

/* =========================================================================
 * Convert Structured AI Study Plan into a Ready-to-Edit Notebook Page
 * ========================================================================= */

export function createPageFromAiStudyPlan(plan: AiStudyPagePlan): NotebookPage {
  const baseLayerId = createId('layer');
  const diagramLayerId = createId('layer');

  const textBoxes: TextBoxItem[] = [];
  const latexBlocks: LatexBlockItem[] = [];
  const shapes: ShapeItem[] = [];
  const strokes: InkStroke[] = [];

  // Title banner
  textBoxes.push({
    id: createId('txt'),
    layerId: baseLayerId,
    x: 68,
    y: 42,
    width: 658,
    text: plan.pageTitle,
    color: '#1d4ed8',
    fontSize: 22,
    bold: true,
  });

  // Sapphire pen underline accent under page heading
  strokes.push({
    id: createId('stroke'),
    layerId: diagramLayerId,
    kind: 'highlighter',
    color: '#93c5fd',
    width: 14,
    opacity: 0.38,
    points: [
      { x: 68, y: 74, pressure: 0.6 },
      { x: 340, y: 74, pressure: 0.65 },
      { x: 520, y: 74, pressure: 0.55 },
    ],
  });

  let cursorY = 92;

  if (plan.summary.trim()) {
    textBoxes.push({
      id: createId('txt'),
      layerId: baseLayerId,
      x: 68,
      y: cursorY,
      width: 656,
      text: plan.summary.trim(),
      color: '#1e293b',
      fontSize: 14,
    });
    const summaryLines = Math.max(2, Math.ceil(plan.summary.length / 82));
    cursorY += summaryLines * 22 + 20;
  }

  // Render equations cleanly in left/full column
  const hasShapes = plan.shapes.length > 0;
  const eqWidthLimit = hasShapes ? 380 : 640;

  let eqCursorY = cursorY;
  for (const eq of plan.equations.slice(0, 5)) {
    latexBlocks.push({
      id: createId('tex'),
      layerId: baseLayerId,
      x: 72,
      y: eqCursorY,
      latex: eq.latex.trim(),
      color: '#0f172a',
      fontSize: 18,
      label: eq.label?.trim() || undefined,
    });
    eqCursorY += eq.label ? 76 : 62;
  }

  // Render diagram shapes on right side if present
  let shapeCursorY = cursorY;
  const diagramX = 485;
  for (let i = 0; i < Math.min(plan.shapes.length, 4); i += 1) {
    const sh = plan.shapes[i];
    const color = sh.color || (i % 2 === 0 ? '#2563eb' : '#0f766e');
    const boxH = sh.kind === 'axes' ? 148 : sh.kind === 'circle' ? 92 : 72;
    const x1 = diagramX;
    const y1 = shapeCursorY;
    const x2 = diagramX + 220;
    const y2 = shapeCursorY + boxH;

    shapes.push({
      id: createId('shape'),
      layerId: diagramLayerId,
      kind: sh.kind,
      x1,
      y1,
      x2,
      y2,
      color,
      strokeWidth: 2.2,
      label: sh.label?.trim() || undefined,
    });
    shapeCursorY += boxH + 28;
  }

  cursorY = Math.max(eqCursorY, shapeCursorY) + 18;
  // Cap so everything remains nicely inside the sheet
  const remainingY = Math.min(cursorY, PAGE_HEIGHT - 240);
  let noteY = remainingY;

  for (const tb of plan.textBoxes.slice(0, 6)) {
    const combined = tb.heading ? `${tb.heading}\n${tb.text}` : tb.text;
    textBoxes.push({
      id: createId('txt'),
      layerId: baseLayerId,
      x: 68,
      y: Math.min(noteY, PAGE_HEIGHT - 86),
      width: 656,
      text: combined.trim(),
      color: '#1e293b',
      fontSize: 13.5,
      bold: false,
    });
    const lineCount = Math.max(
      2,
      combined.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 84)), 0),
    );
    noteY += lineCount * 20 + 16;
  }

  // Keep layout tidy on right-column caption if shapes exist without overlap
  void eqWidthLimit;

  return {
    id: createId('page'),
    title: plan.pageTitle.trim() || 'AI Study Page',
    paperStyle: plan.paperStyle,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    layers: [
      { id: baseLayerId, name: 'Study Notes & Equations', visible: true },
      { id: diagramLayerId, name: 'Diagrams & Highlights', visible: true },
    ],
    activeLayerId: baseLayerId,
    strokes,
    shapes,
    textBoxes,
    latexBlocks,
    audioBookmarks: [
      {
        id: createId('bm'),
        timestampSec: 0,
        label: 'Study Page Overview',
        note: `Generated outline for ${plan.pageTitle}`,
        linkedStrokeIds: strokes.map((s) => s.id),
      },
    ],
  };
}
