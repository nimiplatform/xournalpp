import { useRef, useState } from 'react';
import {
  ArrowUpRight,
  Axis3D,
  Circle,
  Download,
  Eraser,
  FileCode2,
  FileDown,
  FileImage,
  FileText,
  FolderPlus,
  Highlighter,
  Minus,
  Moon,
  PanelRight,
  PenTool,
  Printer,
  Redo2,
  Sigma,
  Sparkles,
  Square,
  Sun,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PAPER_STYLE_OPTIONS,
  type Notebook,
  type PaperStyle,
  type ToolKind,
} from '@/core/notebook';
import { XournalLogo } from './XournalLogo';

export interface InkPaletteSwatch {
  readonly label: string;
  readonly color: string;
}

export const PEN_SWATCHES: readonly InkPaletteSwatch[] = Object.freeze([
  { label: 'Sapphire Ink', color: '#2563eb' },
  { label: 'Deep Cobalt', color: '#1d4ed8' },
  { label: 'Obsidian Black', color: '#0f172a' },
  { label: 'Crimson Red', color: '#dc2626' },
  { label: 'Emerald Green', color: '#059669' },
  { label: 'Violet Ink', color: '#7c3aed' },
  { label: 'Amber Ochre', color: '#d97706' },
]);

export const HIGHLIGHTER_SWATCHES: readonly InkPaletteSwatch[] = Object.freeze([
  { label: 'Lemon Yellow', color: '#facc15' },
  { label: 'Sky Cyan', color: '#38bdf8' },
  { label: 'Mint Green', color: '#4ade80' },
  { label: 'Rose Pink', color: '#f472b6' },
]);

export const STROKE_WIDTH_PRESETS = Object.freeze([
  { label: 'Fine', value: 1.8 },
  { label: 'Med', value: 3.0 },
  { label: 'Thick', value: 5.0 },
  { label: 'Bold', value: 8.0 },
]);

interface TopToolbarProps {
  readonly notebooks: readonly Notebook[];
  readonly activeNotebook: Notebook;
  readonly activeTool: ToolKind;
  readonly activeColor: string;
  readonly strokeWidth: number;
  readonly pressureEnabled: boolean;
  readonly paperStyle: PaperStyle;
  readonly zoom: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly inspectorOpen: boolean;
  readonly aiDrawerOpen: boolean;
  readonly themeMode: 'auto' | 'light' | 'dark';
  readonly onSelectNotebook: (notebookId: string) => void;
  readonly onCreateNotebook: () => void;
  readonly onSelectTool: (tool: ToolKind) => void;
  readonly onSelectColor: (color: string) => void;
  readonly onSelectWidth: (width: number) => void;
  readonly onTogglePressure: () => void;
  readonly onChangePaperStyle: (style: PaperStyle) => void;
  readonly onZoomChange: (zoom: number) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onToggleInspector: () => void;
  readonly onToggleAiDrawer: () => void;
  readonly onCycleTheme: () => void;
  readonly onExportSvg: () => void;
  readonly onExportPng: () => void;
  readonly onPrintPdf: () => void;
  readonly onExportXoppJson: () => void;
  readonly onExportMarkdown: () => void;
  readonly onImportXoppJson: (file: File) => void;
}

const TOOL_ITEMS: readonly {
  readonly id: ToolKind;
  readonly label: string;
  readonly icon: typeof PenTool;
}[] = [
  { id: 'pen', label: 'Pen', icon: PenTool },
  { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
  { id: 'eraser', label: 'Stroke Eraser', icon: Eraser },
  { id: 'line', label: 'Straight Line', icon: Minus },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle / Ellipse', icon: Circle },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'axes', label: 'Coordinate Axes', icon: Axis3D },
  { id: 'text', label: 'Text Box', icon: Type },
  { id: 'latex', label: 'LaTeX Equation', icon: Sigma },
];

export function TopToolbar({
  notebooks,
  activeNotebook,
  activeTool,
  activeColor,
  strokeWidth,
  pressureEnabled,
  paperStyle,
  zoom,
  canUndo,
  canRedo,
  inspectorOpen,
  aiDrawerOpen,
  themeMode,
  onSelectNotebook,
  onCreateNotebook,
  onSelectTool,
  onSelectColor,
  onSelectWidth,
  onTogglePressure,
  onChangePaperStyle,
  onZoomChange,
  onUndo,
  onRedo,
  onToggleInspector,
  onToggleAiDrawer,
  onCycleTheme,
  onExportSvg,
  onExportPng,
  onPrintPdf,
  onExportXoppJson,
  onExportMarkdown,
  onImportXoppJson,
}: TopToolbarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const swatches = activeTool === 'highlighter' ? HIGHLIGHTER_SWATCHES : PEN_SWATCHES;

  return (
    <header className="xpp-topbar-wrap shrink-0 select-none">
      {/* Row 1: Brand, Notebook Selector, History, Zoom, Page Counter, Export & AI Trigger */}
      <div className="xpp-topbar flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <XournalLogo size={24} />
            <span className="text-sm font-bold tracking-tight text-white">Xournal++</span>
          </div>

          <div className="h-4 w-px bg-white/15" />

          <select
            aria-label="Active notebook"
            value={activeNotebook.id}
            onChange={(e) => onSelectNotebook(e.target.value)}
            className="max-w-[230px] truncate rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs font-semibold text-white outline-none focus:border-blue-400"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id} className="bg-slate-900 text-white">
                {nb.title} ({nb.pages.length}p)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onCreateNotebook}
            className="xpp-top-btn"
            title="New notebook"
            aria-label="New notebook"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <div className="h-4 w-px bg-white/15" />

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="xpp-top-btn disabled:opacity-35"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="xpp-top-btn disabled:opacity-35"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Page Counter Badge */}
          <div
            className="rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-semibold text-blue-100"
            title="Active page / total pages"
          >
            Page {activeNotebook.activePageIndex + 1} /{' '}
            <span data-testid="xpp-page-count">{activeNotebook.pages.length}</span>
          </div>

          {/* Zoom Controls (50% - 200%) */}
          <div className="flex items-center rounded-md border border-white/15 bg-white/10">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.1).toFixed(2))))}
              className="px-1.5 py-1 text-slate-200 hover:text-white"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(1)}
              className="px-1.5 text-[11px] font-semibold text-white"
              title="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(2.0, Number((zoom + 0.1).toFixed(2))))}
              className="px-1.5 py-1 text-slate-200 hover:text-white"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Export / Import Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs font-medium text-white hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            {exportMenuOpen && (
              <div
                className="xpp-popover right-0 z-30 mt-1.5 w-52 p-1.5"
                onMouseLeave={() => setExportMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportSvg();
                  }}
                  className="xpp-menu-item"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-blue-600" />
                  Export Page as SVG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportPng();
                  }}
                  className="xpp-menu-item"
                >
                  <FileImage className="h-3.5 w-3.5 text-emerald-600" />
                  Export Page as PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onPrintPdf();
                  }}
                  className="xpp-menu-item"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-600" />
                  Print to PDF
                </button>
                <div className="my-1 border-t border-[var(--xpp-border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportXoppJson();
                  }}
                  className="xpp-menu-item"
                >
                  <FileDown className="h-3.5 w-3.5 text-indigo-600" />
                  Save .xopp.json Notebook
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportMarkdown();
                  }}
                  className="xpp-menu-item"
                >
                  <FileText className="h-3.5 w-3.5 text-violet-600" />
                  Export Markdown Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="xpp-menu-item"
                >
                  <Upload className="h-3.5 w-3.5 text-amber-600" />
                  Import .xopp.json…
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.xopp.json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportXoppJson(file);
                }
                e.target.value = '';
              }}
            />
          </div>

          <button
            type="button"
            onClick={onToggleInspector}
            className={`xpp-top-btn ${inspectorOpen ? 'bg-white/20 text-white' : ''}`}
            title="Toggle Layers & Audio Bookmarks"
            aria-label="Toggle Layers and Audio Bookmarks"
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            className="xpp-top-btn"
            title={`Surface tone: ${themeMode} (click to switch)`}
            aria-label="Switch color theme"
          >
            {themeMode === 'dark' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAiDrawer}
            data-testid="xpp-open-ai-btn"
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              aiDrawerOpen
                ? 'bg-white text-blue-700 shadow-xs'
                : 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Assistant
          </button>
        </div>
      </div>

      {/* Row 2: Classic Xournal++ Ink, Highlighter, Eraser, Shape, LaTeX & Paper Toolbar */}
      <div className="xpp-subbar flex flex-wrap items-center justify-between gap-2 border-b border-[var(--xpp-border)] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {TOOL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTool(item.id)}
                title={item.label}
                aria-label={item.label}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--xpp-brand)] text-white shadow-xs'
                    : 'text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface-subtle)] hover:text-[var(--xpp-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Ink Color Swatches */}
          <div className="flex items-center gap-1" role="group" aria-label="Ink color">
            {swatches.map((swatch) => {
              const selected = activeColor.toLowerCase() === swatch.color.toLowerCase();
              return (
                <button
                  key={swatch.color}
                  type="button"
                  onClick={() => onSelectColor(swatch.color)}
                  title={swatch.label}
                  aria-label={swatch.label}
                  className={`h-5 w-5 rounded-full border-2 transition ${
                    selected
                      ? 'scale-110 border-[var(--xpp-brand)] ring-2 ring-[var(--xpp-brand)]/30'
                      : 'border-white/70 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch.color }}
                />
              );
            })}
          </div>

          <div className="h-4 w-px bg-[var(--xpp-border-strong)]" />

          {/* Stroke Width Presets + Pressure Toggle */}
          <div className="flex items-center gap-1">
            {STROKE_WIDTH_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSelectWidth(preset.value)}
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
                  Math.abs(strokeWidth - preset.value) < 0.25
                    ? 'bg-[var(--xpp-brand-soft)] text-[var(--xpp-brand)]'
                    : 'text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)]'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onTogglePressure}
              className={`ml-0.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                pressureEnabled
                  ? 'border-[var(--xpp-brand)] bg-[var(--xpp-brand-soft)] text-[var(--xpp-brand)]'
                  : 'border-[var(--xpp-border-strong)] text-[var(--xpp-text-soft)]'
              }`}
              title="Toggle stylus pressure width modulation"
            >
              Pressure {pressureEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="h-4 w-px bg-[var(--xpp-border-strong)]" />

          {/* Paper Background Selector */}
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--xpp-text-soft)]">
            <span>Paper:</span>
            <select
              aria-label="Paper background style"
              value={paperStyle}
              onChange={(e) => onChangePaperStyle(e.target.value as PaperStyle)}
              className="xpp-input px-2 py-0.5 text-xs font-medium"
            >
              {PAPER_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </header>
  );
}
