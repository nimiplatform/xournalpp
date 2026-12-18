import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Sigma, Trash2, X } from 'lucide-react';
import { renderPaperBackgroundSvgElements, renderPaperPatternDefs, renderShapeSvgElement } from '@/core/export';
import { renderInlineLatexText, renderLatexToHtml } from '@/core/math';
import {
  buildSmoothCenterlinePath,
  buildVariableWidthStrokePath,
  clamp,
  computePressureWidth,
  createId,
  eraseAtPoint,
  smoothStrokePoints,
  type InkStroke,
  type LatexBlockItem,
  type NotebookPage,
  type ShapeItem,
  type ShapeKind,
  type StrokePoint,
  type TextBoxItem,
  type ToolKind,
} from '@/core/notebook';

interface NotebookCanvasProps {
  readonly page: NotebookPage;
  readonly activeTool: ToolKind;
  readonly activeColor: string;
  readonly strokeWidth: number;
  readonly pressureEnabled: boolean;
  readonly zoom: number;
  readonly highlightedStrokeIds: ReadonlySet<string>;
  readonly onCommitPage: (updater: (page: NotebookPage) => NotebookPage) => void;
}

interface ActiveTextEditor {
  readonly mode: 'new' | 'edit';
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
}

interface ActiveLatexEditor {
  readonly mode: 'new' | 'edit';
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly latex: string;
  readonly color: string;
}

const LATEX_QUICK_CHIPS = [
  { label: 'Frac', snippet: '\\frac{a}{b}' },
  { label: 'λ', snippet: '\\lambda' },
  { label: 'Sum', snippet: '\\sum_{i=1}^n' },
  { label: 'Int', snippet: '\\int_0^\\infty' },
  { label: 'Matrix', snippet: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Sqrt', snippet: '\\sqrt{x^2 + y^2}' },
  { label: 'ℝ', snippet: '\\mathbb{R}' },
];

function isShapeTool(tool: ToolKind): tool is ShapeKind {
  return (
    tool === 'line' ||
    tool === 'rect' ||
    tool === 'circle' ||
    tool === 'arrow' ||
    tool === 'axes'
  );
}

export function NotebookCanvas({
  page,
  activeTool,
  activeColor,
  strokeWidth,
  pressureEnabled,
  zoom,
  highlightedStrokeIds,
  onCommitPage,
}: NotebookCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{
    active: boolean;
    pointerId: number | null;
    tool: ToolKind;
    points: StrokePoint[];
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    erasedAnything: boolean;
  }>({
    active: false,
    pointerId: null,
    tool: activeTool,
    points: [],
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    erasedAnything: false,
  });

  const [textEditor, setTextEditor] = useState<ActiveTextEditor | null>(null);
  const [latexEditor, setLatexEditor] = useState<ActiveLatexEditor | null>(null);

  const visibleLayerIds = useMemo(
    () => new Set(page.layers.filter((l) => l.visible).map((l) => l.id)),
    [page.layers],
  );

  const paperSvgHtml = useMemo(() => {
    const prefix = `live-${page.id.replace(/[^a-zA-Z0-9_-]/gu, '')}`;
    const defs = renderPaperPatternDefs(page.paperStyle, prefix);
    const bg = renderPaperBackgroundSvgElements(page.paperStyle, page.width, page.height, prefix);
    return `${defs ? `<defs>${defs}</defs>` : ''}${bg}`;
  }, [page.id, page.paperStyle, page.width, page.height]);

  useEffect(() => {
    setTextEditor(null);
    setLatexEditor(null);
  }, [page.id]);

  const clearOverlayCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const toPageCoords = (e: ReactPointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, pressure: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left) / rect.width) * page.width, 0, page.width);
    const y = clamp(((e.clientY - rect.top) / rect.height) * page.height, 0, page.height);

    let pressure = 0.55;
    if (pressureEnabled) {
      if (e.pointerType === 'pen' && e.pressure > 0) {
        pressure = clamp(e.pressure, 0.12, 1);
      } else if (drawingRef.current.points.length > 0) {
        // Gentle velocity-derived pressure modulation for mouse/touchpad users
        const prev = drawingRef.current.points[drawingRef.current.points.length - 1];
        const speed = Math.hypot(x - prev.x, y - prev.y);
        pressure = clamp(0.82 - speed * 0.015, 0.25, 0.9);
      }
    }
    return {
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      pressure: Number(pressure.toFixed(3)),
    };
  };

  const drawLiveStrokeSegment = (a: StrokePoint, b: StrokePoint, tool: ToolKind) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'highlighter') {
      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = Math.max(14, strokeWidth * 4.5);
    } else {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = pressureEnabled
        ? computePressureWidth(strokeWidth, (a.pressure + b.pressure) / 2)
        : strokeWidth;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  };

  const drawLiveShapePreview = (kind: ShapeKind, x1: number, y1: number, x2: number, y2: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = Math.max(1.8, strokeWidth * 0.85);
    ctx.setLineDash([5, 4]);
    ctx.lineCap = 'round';

    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    if (kind === 'line' || kind === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (kind === 'rect') {
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
    } else if (kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        Math.max(2, (maxX - minX) / 2),
        Math.max(2, (maxY - minY) / 2),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    } else if (kind === 'axes') {
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      ctx.beginPath();
      ctx.moveTo(minX, cy);
      ctx.lineTo(maxX, cy);
      ctx.moveTo(cx, minY);
      ctx.lineTo(cx, maxY);
      ctx.stroke();
    }
    ctx.restore();
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = toPageCoords(e);

    if (activeTool === 'text') {
      setLatexEditor(null);
      setTextEditor({
        mode: 'new',
        x: clamp(pt.x, 36, page.width - 260),
        y: clamp(pt.y, 24, page.height - 100),
        text: '',
        color: activeColor,
      });
      return;
    }

    if (activeTool === 'latex') {
      setTextEditor(null);
      setLatexEditor({
        mode: 'new',
        x: clamp(pt.x, 36, page.width - 280),
        y: clamp(pt.y, 24, page.height - 120),
        label: '',
        latex: '',
        color: activeColor,
      });
      return;
    }

    setTextEditor(null);
    setLatexEditor(null);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom or synthetic pointer events may omit capture support.
    }

    drawingRef.current = {
      active: true,
      pointerId: e.pointerId,
      tool: activeTool,
      points: [pt],
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      erasedAnything: false,
    };

    if (activeTool === 'eraser') {
      const hitCheck = eraseAtPoint(page, pt.x, pt.y, Math.max(12, strokeWidth * 4));
      if (hitCheck.erasedCount > 0) {
        drawingRef.current.erasedAnything = true;
        onCommitPage((cur) => eraseAtPoint(cur, pt.x, pt.y, Math.max(12, strokeWidth * 4)).page);
      }
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const state = drawingRef.current;
    if (!state.active) return;

    const pt = toPageCoords(e);
    state.lastX = pt.x;
    state.lastY = pt.y;

    if (state.tool === 'pen' || state.tool === 'highlighter') {
      const prev = state.points[state.points.length - 1];
      state.points.push(pt);
      if (prev) {
        drawLiveStrokeSegment(prev, pt, state.tool);
      }
      return;
    }

    if (state.tool === 'eraser') {
      onCommitPage((cur) => {
        const res = eraseAtPoint(cur, pt.x, pt.y, Math.max(12, strokeWidth * 4));
        return res.erasedCount > 0 ? res.page : cur;
      });
      return;
    }

    if (isShapeTool(state.tool)) {
      drawLiveShapePreview(state.tool, state.startX, state.startY, pt.x, pt.y);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const state = drawingRef.current;
    if (!state.active) return;
    state.active = false;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture.
    }

    clearOverlayCanvas();

    if (state.tool === 'pen' || state.tool === 'highlighter') {
      const smoothed = smoothStrokePoints(state.points, { minDistance: 1.5, iterations: 2 });
      if (smoothed.length > 0) {
        const newStroke: InkStroke = {
          id: createId('stroke'),
          layerId: page.activeLayerId,
          kind: state.tool,
          color: activeColor,
          width: state.tool === 'highlighter' ? Math.max(14, strokeWidth * 4.5) : strokeWidth,
          opacity: state.tool === 'highlighter' ? 0.38 : 1,
          points: smoothed,
        };
        onCommitPage((cur) => ({
          ...cur,
          strokes: [...cur.strokes, newStroke],
        }));
      }
      return;
    }

    if (isShapeTool(state.tool)) {
      const dist = Math.hypot(state.lastX - state.startX, state.lastY - state.startY);
      if (dist >= 8) {
        const newShape: ShapeItem = {
          id: createId('shape'),
          layerId: page.activeLayerId,
          kind: state.tool,
          x1: state.startX,
          y1: state.startY,
          x2: state.lastX,
          y2: state.lastY,
          color: activeColor,
          strokeWidth: Math.max(1.8, strokeWidth * 0.85),
        };
        onCommitPage((cur) => ({
          ...cur,
          shapes: [...cur.shapes, newShape],
        }));
      }
    }
  };

  const handleSaveTextEditor = () => {
    if (!textEditor) return;
    const trimmed = textEditor.text.trim();
    if (!trimmed) {
      if (textEditor.mode === 'edit' && textEditor.id) {
        onCommitPage((cur) => ({
          ...cur,
          textBoxes: cur.textBoxes.filter((tb) => tb.id !== textEditor.id),
        }));
      }
      setTextEditor(null);
      return;
    }

    if (textEditor.mode === 'edit' && textEditor.id) {
      onCommitPage((cur) => ({
        ...cur,
        textBoxes: cur.textBoxes.map((tb) =>
          tb.id === textEditor.id ? { ...tb, text: trimmed, color: textEditor.color } : tb,
        ),
      }));
    } else {
      const nextBox: TextBoxItem = {
        id: createId('txt'),
        layerId: page.activeLayerId,
        x: textEditor.x,
        y: textEditor.y,
        width: 420,
        text: trimmed,
        color: textEditor.color,
        fontSize: 14.5,
      };
      onCommitPage((cur) => ({
        ...cur,
        textBoxes: [...cur.textBoxes, nextBox],
      }));
    }
    setTextEditor(null);
  };

  const handleSaveLatexEditor = () => {
    if (!latexEditor) return;
    const trimmed = latexEditor.latex.trim();
    if (!trimmed) {
      if (latexEditor.mode === 'edit' && latexEditor.id) {
        onCommitPage((cur) => ({
          ...cur,
          latexBlocks: cur.latexBlocks.filter((eq) => eq.id !== latexEditor.id),
        }));
      }
      setLatexEditor(null);
      return;
    }

    if (latexEditor.mode === 'edit' && latexEditor.id) {
      onCommitPage((cur) => ({
        ...cur,
        latexBlocks: cur.latexBlocks.map((eq) =>
          eq.id === latexEditor.id
            ? {
                ...eq,
                latex: trimmed,
                label: latexEditor.label.trim() || undefined,
                color: latexEditor.color,
              }
            : eq,
        ),
      }));
    } else {
      const nextEq: LatexBlockItem = {
        id: createId('tex'),
        layerId: page.activeLayerId,
        x: latexEditor.x,
        y: latexEditor.y,
        latex: trimmed,
        label: latexEditor.label.trim() || undefined,
        color: latexEditor.color,
        fontSize: 19,
      };
      onCommitPage((cur) => ({
        ...cur,
        latexBlocks: [...cur.latexBlocks, nextEq],
      }));
    }
    setLatexEditor(null);
  };

  const cursorClass =
    activeTool === 'eraser'
      ? 'cursor-cell'
      : activeTool === 'text' || activeTool === 'latex'
        ? 'cursor-text'
        : 'cursor-crosshair';

  return (
    <main
      data-testid="xpp-canvas-stage"
      className="xpp-canvas-stage relative flex-1 overflow-auto p-6"
    >
      <div className="mx-auto flex flex-col items-center">
        {/* Subtle Page Title Bar above paper sheet */}
        <div
          className="mb-2 flex items-center justify-between text-xs text-[var(--xpp-text-soft)]"
          style={{ width: Math.round(page.width * zoom) }}
        >
          <span className="font-semibold text-[var(--xpp-text-muted)]">{page.title}</span>
          <span>
            {page.strokes.length} strokes · {page.shapes.length} shapes · {page.latexBlocks.length}{' '}
            equations
          </span>
        </div>

        {/* Zoomed Digital Paper Sheet */}
        <div
          className="xpp-paper-frame relative shrink-0 overflow-hidden rounded-[3px] bg-white shadow-xl"
          style={{
            width: Math.round(page.width * zoom),
            height: Math.round(page.height * zoom),
          }}
        >
          <div
            className="origin-top-left"
            style={{
              width: page.width,
              height: page.height,
              transform: `scale(${zoom})`,
            }}
          >
            {/* Vector Paper Background + Committed Ink & Shapes */}
            <svg
              viewBox={`0 0 ${page.width} ${page.height}`}
              width={page.width}
              height={page.height}
              className="pointer-events-none absolute inset-0"
              aria-label={`Canvas sheet for ${page.title}`}
            >
              <g dangerouslySetInnerHTML={{ __html: paperSvgHtml }} />

              {page.layers.map((layer) => {
                if (!layer.visible) return null;
                return (
                  <g key={layer.id} data-layer-id={layer.id}>
                    {/* Translucent Multiply Highlighters */}
                    {page.strokes
                      .filter((s) => s.layerId === layer.id && s.kind === 'highlighter')
                      .map((stroke) => {
                        const isBookmarked = highlightedStrokeIds.has(stroke.id);
                        return (
                          <path
                            key={stroke.id}
                            d={buildSmoothCenterlinePath(stroke.points)}
                            fill="none"
                            stroke={stroke.color}
                            strokeWidth={isBookmarked ? stroke.width + 4 : stroke.width}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={isBookmarked ? 0.65 : stroke.opacity}
                            style={{ mixBlendMode: 'multiply' }}
                          />
                        );
                      })}

                    {/* Geometric Shapes */}
                    {page.shapes
                      .filter((sh) => sh.layerId === layer.id)
                      .map((shape) => (
                        <g
                          key={shape.id}
                          dangerouslySetInnerHTML={{ __html: renderShapeSvgElement(shape) }}
                        />
                      ))}

                    {/* Pressure-Modulated Pen Strokes */}
                    {page.strokes
                      .filter((s) => s.layerId === layer.id && s.kind === 'pen')
                      .map((stroke) => {
                        const isBookmarked = highlightedStrokeIds.has(stroke.id);
                        const pathD = buildVariableWidthStrokePath(stroke.points, stroke.width);
                        return (
                          <g key={stroke.id}>
                            {isBookmarked && (
                              <path
                                d={buildSmoothCenterlinePath(stroke.points)}
                                fill="none"
                                stroke="#2563eb"
                                strokeWidth={stroke.width + 8}
                                strokeLinecap="round"
                                opacity={0.28}
                              />
                            )}
                            <path d={pathD} fill={stroke.color} opacity={stroke.opacity} />
                          </g>
                        );
                      })}
                  </g>
                );
              })}
            </svg>

            {/* Interactive Live HTML5 Drawing Canvas Overlay */}
            <canvas
              ref={canvasRef}
              width={page.width}
              height={page.height}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute inset-0 touch-none ${cursorClass}`}
            />

            {/* Text Boxes (with inline $...$ LaTeX support) */}
            {page.textBoxes
              .filter((tb) => visibleLayerIds.has(tb.layerId))
              .map((tb) => (
                <div
                  key={tb.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (activeTool === 'eraser') {
                      e.stopPropagation();
                      onCommitPage((cur) => ({
                        ...cur,
                        textBoxes: cur.textBoxes.filter((item) => item.id !== tb.id),
                      }));
                      return;
                    }
                    if (activeTool === 'text') {
                      e.stopPropagation();
                      setTextEditor({
                        mode: 'edit',
                        id: tb.id,
                        x: tb.x,
                        y: tb.y,
                        text: tb.text,
                        color: tb.color,
                      });
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setTextEditor({
                      mode: 'edit',
                      id: tb.id,
                      x: tb.x,
                      y: tb.y,
                      text: tb.text,
                      color: tb.color,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setTextEditor({
                        mode: 'edit',
                        id: tb.id,
                        x: tb.x,
                        y: tb.y,
                        text: tb.text,
                        color: tb.color,
                      });
                    }
                  }}
                  style={{
                    left: tb.x,
                    top: tb.y,
                    maxWidth: tb.width,
                    color: tb.color,
                    fontSize: tb.fontSize,
                    fontWeight: tb.bold ? 700 : 400,
                    pointerEvents:
                      activeTool === 'text' || activeTool === 'eraser' ? 'auto' : 'none',
                  }}
                  className="absolute rounded px-1 py-0.5 leading-snug hover:ring-1 hover:ring-blue-400/70"
                  dangerouslySetInnerHTML={{ __html: renderInlineLatexText(tb.text) }}
                />
              ))}

            {/* Embedded LaTeX Equation Blocks */}
            {page.latexBlocks
              .filter((eq) => visibleLayerIds.has(eq.layerId))
              .map((eq) => (
                <div
                  key={eq.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (activeTool === 'eraser') {
                      e.stopPropagation();
                      onCommitPage((cur) => ({
                        ...cur,
                        latexBlocks: cur.latexBlocks.filter((item) => item.id !== eq.id),
                      }));
                      return;
                    }
                    if (activeTool === 'latex') {
                      e.stopPropagation();
                      setLatexEditor({
                        mode: 'edit',
                        id: eq.id,
                        x: eq.x,
                        y: eq.y,
                        label: eq.label ?? '',
                        latex: eq.latex,
                        color: eq.color,
                      });
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setLatexEditor({
                      mode: 'edit',
                      id: eq.id,
                      x: eq.x,
                      y: eq.y,
                      label: eq.label ?? '',
                      latex: eq.latex,
                      color: eq.color,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setLatexEditor({
                        mode: 'edit',
                        id: eq.id,
                        x: eq.x,
                        y: eq.y,
                        label: eq.label ?? '',
                        latex: eq.latex,
                        color: eq.color,
                      });
                    }
                  }}
                  style={{
                    left: eq.x,
                    top: eq.y,
                    color: eq.color,
                    fontSize: eq.fontSize,
                    pointerEvents:
                      activeTool === 'latex' || activeTool === 'eraser' ? 'auto' : 'none',
                  }}
                  className="absolute rounded-md border border-blue-200/75 bg-white/85 px-2.5 py-1.5 shadow-xs backdrop-blur-[1px] hover:border-blue-500"
                >
                  {eq.label && (
                    <div className="mb-0.5 text-[10px] font-semibold tracking-wide text-blue-600 uppercase">
                      {eq.label}
                    </div>
                  )}
                  <div dangerouslySetInnerHTML={{ __html: renderLatexToHtml(eq.latex) }} />
                </div>
              ))}

            {/* Inline Text Box Editor Popover */}
            {textEditor && (
              <div
                style={{ left: textEditor.x, top: textEditor.y }}
                className="xpp-popover z-20 w-80 p-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[var(--xpp-text-soft)]">
                  <span>Text Box (inline $LaTeX$ supported)</span>
                  <button
                    type="button"
                    onClick={() => setTextEditor(null)}
                    className="rounded p-0.5 hover:bg-[var(--xpp-surface-subtle)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  autoFocus
                  rows={3}
                  value={textEditor.text}
                  onChange={(e) => setTextEditor({ ...textEditor, text: e.target.value })}
                  placeholder="Type note or inline $E = mc^2$..."
                  className="xpp-input w-full resize-y p-2 text-xs"
                />
                <div className="mt-2 flex items-center justify-between">
                  {textEditor.mode === 'edit' && textEditor.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onCommitPage((cur) => ({
                          ...cur,
                          textBoxes: cur.textBoxes.filter((tb) => tb.id !== textEditor.id),
                        }));
                        setTextEditor(null);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleSaveTextEditor}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--xpp-brand)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--xpp-brand-dark)]"
                  >
                    <Check className="h-3.5 w-3.5" /> Place Text
                  </button>
                </div>
              </div>
            )}

            {/* Inline LaTeX Equation Composer Popover */}
            {latexEditor && (
              <div
                style={{ left: latexEditor.x, top: latexEditor.y }}
                className="xpp-popover z-20 w-96 p-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[var(--xpp-brand)]">
                  <span className="inline-flex items-center gap-1">
                    <Sigma className="h-3.5 w-3.5" /> LaTeX Equation Block
                  </span>
                  <button
                    type="button"
                    onClick={() => setLatexEditor(null)}
                    className="rounded p-0.5 text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={latexEditor.label}
                  onChange={(e) => setLatexEditor({ ...latexEditor, label: e.target.value })}
                  placeholder="Optional caption (e.g. Characteristic Equation)"
                  className="xpp-input mb-1.5 w-full px-2 py-1 text-xs"
                />
                <input
                  autoFocus
                  type="text"
                  value={latexEditor.latex}
                  onChange={(e) => setLatexEditor({ ...latexEditor, latex: e.target.value })}
                  placeholder="\det(A - \lambda I) = 0"
                  className="xpp-input w-full px-2 py-1.5 font-mono text-xs"
                />

                <div className="mt-1.5 flex flex-wrap gap-1">
                  {LATEX_QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() =>
                        setLatexEditor({
                          ...latexEditor,
                          latex: `${latexEditor.latex}${latexEditor.latex ? ' ' : ''}${chip.snippet}`,
                        })
                      }
                      className="rounded border border-[var(--xpp-border-strong)] bg-[var(--xpp-surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--xpp-text-muted)] hover:border-[var(--xpp-brand)]"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {latexEditor.latex.trim() && (
                  <div
                    className="mt-2 overflow-x-auto rounded border border-blue-200 bg-white px-2.5 py-2 text-base text-slate-900"
                    dangerouslySetInnerHTML={{ __html: renderLatexToHtml(latexEditor.latex) }}
                  />
                )}

                <div className="mt-2.5 flex items-center justify-between">
                  {latexEditor.mode === 'edit' && latexEditor.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onCommitPage((cur) => ({
                          ...cur,
                          latexBlocks: cur.latexBlocks.filter((eq) => eq.id !== latexEditor.id),
                        }));
                        setLatexEditor(null);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleSaveLatexEditor}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--xpp-brand)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--xpp-brand-dark)]"
                  >
                    <Check className="h-3.5 w-3.5" /> Embed Equation
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
