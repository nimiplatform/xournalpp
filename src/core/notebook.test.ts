import { describe, expect, it } from 'vitest';
import {
  exportNotebookToMarkdown,
  exportNotebookToXoppJson,
  exportPageToSvg,
  importNotebookFromXoppJson,
} from './export';
import { latexToUnicode, renderInlineLatexText, renderLatexToHtml } from './math';
import {
  addAudioBookmarkToPage,
  addLayerToPage,
  addPageToNotebook,
  buildVariableWidthStrokePath,
  canRedo,
  canUndo,
  computePressureWidth,
  createEmptyPage,
  createHistory,
  createPageFromAiStudyPlan,
  deletePageFromNotebook,
  duplicatePageInNotebook,
  eraseAtPoint,
  hitTestShape,
  hitTestStroke,
  pushHistory,
  redoHistory,
  reorderPageInNotebook,
  smoothStrokePoints,
  toggleLayerVisibilityOnPage,
  undoHistory,
  type InkStroke,
  type ShapeItem,
} from './notebook';
import { createDefaultWorkspaceState } from './presets';

describe('Ink stroke smoothing, pressure modulation, and eraser hit-testing', () => {
  it('smooths raw pointer samples while preserving endpoints and bounded pressure', () => {
    const raw = [
      { x: 10, y: 10, pressure: 0.2 },
      { x: 10.2, y: 10.3, pressure: 0.9 }, // dropped by minDistance decimation
      { x: 40, y: 10, pressure: 0.8 },
      { x: 40, y: 40, pressure: 0.5 },
    ];
    const smoothed = smoothStrokePoints(raw, { minDistance: 1.5, iterations: 2 });
    expect(smoothed.length).toBeGreaterThan(3);
    expect(smoothed[0].x).toBe(10);
    expect(smoothed[smoothed.length - 1]).toMatchObject({ x: 40, y: 40 });
    for (const pt of smoothed) {
      expect(pt.pressure).toBeGreaterThanOrEqual(0.12);
      expect(pt.pressure).toBeLessThanOrEqual(1);
    }
  });

  it('modulates stroke width by stylus pressure and generates closed variable-width SVG paths', () => {
    const light = computePressureWidth(4, 0.15);
    const heavy = computePressureWidth(4, 0.95);
    expect(heavy).toBeGreaterThan(light * 2);

    const path = buildVariableWidthStrokePath(
      [
        { x: 0, y: 0, pressure: 0.2 },
        { x: 30, y: 0, pressure: 0.8 },
        { x: 60, y: 20, pressure: 0.4 },
      ],
      4,
    );
    expect(path.startsWith('M ')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });

  it('accurately hit-tests strokes and shapes and respects hidden layers during erase', () => {
    const stroke: InkStroke = {
      id: 's1',
      layerId: 'l1',
      kind: 'pen',
      color: '#2563eb',
      width: 3,
      opacity: 1,
      points: [
        { x: 100, y: 100, pressure: 0.5 },
        { x: 200, y: 100, pressure: 0.5 },
      ],
    };
    const shape: ShapeItem = {
      id: 'sh1',
      layerId: 'l2',
      kind: 'rect',
      x1: 300,
      y1: 100,
      x2: 400,
      y2: 200,
      color: '#dc2626',
      strokeWidth: 2,
    };

    expect(hitTestStroke(stroke, 150, 106, 10)).toBe(true);
    expect(hitTestStroke(stroke, 150, 160, 10)).toBe(false);
    expect(hitTestShape(shape, 300, 150, 8)).toBe(true);
    expect(hitTestShape(shape, 350, 150, 8)).toBe(false);

    const basePage = {
      ...createEmptyPage({ title: 'Erase Test' }),
      layers: [
        { id: 'l1', name: 'Visible', visible: true },
        { id: 'l2', name: 'Hidden', visible: false },
      ],
      activeLayerId: 'l1',
      strokes: [stroke],
      shapes: [shape],
      audioBookmarks: [
        {
          id: 'bm1',
          timestampSec: 45,
          label: 'Marker',
          note: 'Linked',
          linkedStrokeIds: ['s1'],
        },
      ],
    };

    // Erasing on hidden layer's shape does not remove it
    const missedHidden = eraseAtPoint(basePage, 300, 150, 12);
    expect(missedHidden.erasedCount).toBe(0);
    expect(missedHidden.page.shapes).toHaveLength(1);

    // Erasing visible stroke removes stroke and cleans audio bookmark reference
    const erased = eraseAtPoint(basePage, 150, 102, 12);
    expect(erased.erasedCount).toBe(1);
    expect(erased.page.strokes).toHaveLength(0);
    expect(erased.page.audioBookmarks[0].linkedStrokeIds).toEqual([]);
  });
});

describe('Undo/redo history and multi-page CRUD', () => {
  it('tracks undo and redo snapshots immutably and clears redo branch on new push', () => {
    let history = createHistory('v1');
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);

    history = pushHistory(history, 'v2');
    history = pushHistory(history, 'v3');
    expect(history.present).toBe('v3');
    expect(canUndo(history)).toBe(true);

    history = undoHistory(history);
    expect(history.present).toBe('v2');
    expect(canRedo(history)).toBe(true);

    history = redoHistory(history);
    expect(history.present).toBe('v3');

    history = undoHistory(history);
    history = pushHistory(history, 'v4');
    expect(history.present).toBe('v4');
    expect(canRedo(history)).toBe(false);
  });

  it('adds, duplicates, reorders, and deletes pages while protecting the final remaining page', () => {
    const state = createDefaultWorkspaceState();
    let nb = state.notebooks[0];
    expect(nb.pages).toHaveLength(2);

    nb = addPageToNotebook(nb, createEmptyPage({ title: 'Page 3', paperStyle: 'isometric' }));
    expect(nb.pages).toHaveLength(3);
    expect(nb.activePageIndex).toBe(2);

    nb = duplicatePageInNotebook(nb, 0);
    expect(nb.pages).toHaveLength(4);
    expect(nb.pages[1].title).toContain('(Copy)');
    expect(nb.pages[1].id).not.toBe(nb.pages[0].id);

    const movedTitle = nb.pages[3].title;
    nb = reorderPageInNotebook(nb, 3, 1);
    expect(nb.pages[1].title).toBe(movedTitle);

    nb = deletePageFromNotebook(nb, 1);
    nb = deletePageFromNotebook(nb, 1);
    nb = deletePageFromNotebook(nb, 1);
    expect(nb.pages).toHaveLength(1);

    // Guard against deleting the last remaining page
    const unchanged = deletePageFromNotebook(nb, 0);
    expect(unchanged.pages).toHaveLength(1);
  });

  it('manages page layers and timestamped lecture audio bookmarks', () => {
    let page = createEmptyPage({ title: 'Layers & Bookmarks' });
    const initialCount = page.layers.length;
    page = addLayerToPage(page, 'Annotations');
    expect(page.layers).toHaveLength(initialCount + 1);
    const addedLayer = page.layers[page.layers.length - 1];
    expect(page.activeLayerId).toBe(addedLayer.id);

    page = toggleLayerVisibilityOnPage(page, addedLayer.id);
    expect(page.layers.find((l) => l.id === addedLayer.id)?.visible).toBe(false);

    page = addAudioBookmarkToPage(page, {
      timestampSec: 125,
      label: 'Key Lemma',
      note: 'Watch sign convention',
      linkedStrokeIds: ['st-a'],
    });
    expect(page.audioBookmarks).toHaveLength(1);
    expect(page.audioBookmarks[0].timestampSec).toBe(125);
  });
});

describe('SVG export, .xopp.json round-trip, Markdown export, and LaTeX rendering', () => {
  it('exports pages to standalone SVG including paper pattern, strokes, shapes, and equations', () => {
    const state = createDefaultWorkspaceState();
    const page = state.notebooks[0].pages[0];
    const svg = exportPageToSvg(page);

    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('mix-blend-mode:multiply');
    expect(svg).toContain('data-latex-id=');
    expect(svg).toContain('λ');
  });

  it('round-trips notebooks cleanly via .xopp.json and fails closed on invalid input', () => {
    const state = createDefaultWorkspaceState();
    const original = state.notebooks[1]; // Circuit Lab Sketchbook
    const serialized = exportNotebookToXoppJson(original);
    const imported = importNotebookFromXoppJson(serialized);

    expect(imported.title).toBe(original.title);
    expect(imported.pages).toHaveLength(original.pages.length);
    expect(imported.pages[0].strokes.length).toBe(original.pages[0].strokes.length);
    expect(imported.pages[0].latexBlocks[0].latex).toBe(original.pages[0].latexBlocks[0].latex);

    expect(() => importNotebookFromXoppJson('not json')).toThrow('malformed JSON');
    expect(() => importNotebookFromXoppJson('{"pages":[]}')).toThrow('at least one page');
  });

  it('renders LaTeX equations cleanly to HTML, inline text, and Unicode, and builds AI pages', () => {
    const html = renderLatexToHtml('\\det(A - \\lambda I) = 0');
    expect(html).toContain('det');
    expect(html).toContain('λ');

    const inline = renderInlineLatexText('Check $\\frac{1}{2} + \\alpha$ here');
    expect(inline).toContain('xpp-math-frac');
    expect(inline).toContain('α');

    expect(latexToUnicode('A\\mathbf{v} = \\lambda\\mathbf{v}')).toBe('Av = λv');

    const aiPage = createPageFromAiStudyPlan({
      pageTitle: 'SVD Summary',
      paperStyle: 'graph',
      summary: 'Factorizes any real matrix.',
      equations: [{ label: 'SVD', latex: 'A = U\\Sigma V^T' }],
      textBoxes: [{ heading: 'Review', text: 'What are singular values?' }],
      shapes: [{ kind: 'axes', label: 'Principal Axes' }],
    });
    expect(aiPage.paperStyle).toBe('graph');
    expect(aiPage.latexBlocks).toHaveLength(1);
    expect(aiPage.shapes).toHaveLength(1);

    const md = exportNotebookToMarkdown({
      ...createDefaultWorkspaceState().notebooks[0],
      pages: [aiPage],
    });
    expect(md).toContain('$$A = U\\Sigma V^T$$');
    expect(md).toContain('Principal Axes');
  });
});
