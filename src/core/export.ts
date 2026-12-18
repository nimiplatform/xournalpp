import { latexToUnicode } from './math';
import {
  buildSmoothCenterlinePath,
  buildVariableWidthStrokePath,
  computePressureWidth,
  createId,
  formatTimestamp,
  getPaperBackgroundColor,
  isPaperStyle,
  isShapeKind,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type AudioBookmark,
  type InkStroke,
  type LatexBlockItem,
  type Notebook,
  type NotebookPage,
  type PageLayer,
  type PaperStyle,
  type ShapeItem,
  type TextBoxItem,
} from './notebook';

function escapeXml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&apos;');
}

/* =========================================================================
 * Vector Paper Backgrounds (Shared by Live Canvas & SVG Export)
 * ========================================================================= */

export function renderPaperPatternDefs(paperStyle: PaperStyle, idPrefix: string): string {
  if (paperStyle === 'ruled') {
    return `<pattern id="${idPrefix}-ruled" width="32" height="32" patternUnits="userSpaceOnUse">
      <line x1="0" y1="31.5" x2="32" y2="31.5" stroke="#dbeafe" stroke-width="1" />
    </pattern>`;
  }
  if (paperStyle === 'graph') {
    return `<pattern id="${idPrefix}-graph-sm" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" stroke-width="0.7" />
    </pattern>
    <pattern id="${idPrefix}-graph" width="100" height="100" patternUnits="userSpaceOnUse">
      <rect width="100" height="100" fill="url(#${idPrefix}-graph-sm)" />
      <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#cbd5e1" stroke-width="1.15" />
    </pattern>`;
  }
  if (paperStyle === 'dot') {
    return `<pattern id="${idPrefix}-dot" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="1.2" fill="#94a3b8" opacity="0.55" />
    </pattern>`;
  }
  if (paperStyle === 'isometric') {
    // 30-degree equilateral triangle lattice (cell 40 x 23.094)
    return `<pattern id="${idPrefix}-iso" width="40" height="23.094" patternUnits="userSpaceOnUse">
      <path d="M 0 11.547 L 20 0 L 40 11.547 L 20 23.094 Z M 20 0 L 20 23.094 M 0 11.547 L 40 11.547" fill="none" stroke="#cbd5e1" stroke-width="0.7" opacity="0.7" />
    </pattern>`;
  }
  if (paperStyle === 'music') {
    return `<pattern id="${idPrefix}-music" width="100" height="118" patternUnits="userSpaceOnUse">
      <line x1="0" y1="24" x2="100" y2="24" stroke="#94a3b8" stroke-width="0.9" />
      <line x1="0" y1="34" x2="100" y2="34" stroke="#94a3b8" stroke-width="0.9" />
      <line x1="0" y1="44" x2="100" y2="44" stroke="#94a3b8" stroke-width="0.9" />
      <line x1="0" y1="54" x2="100" y2="54" stroke="#94a3b8" stroke-width="0.9" />
      <line x1="0" y1="64" x2="100" y2="64" stroke="#94a3b8" stroke-width="0.9" />
    </pattern>`;
  }
  return '';
}

export function renderPaperBackgroundSvgElements(
  paperStyle: PaperStyle,
  width: number,
  height: number,
  idPrefix: string,
): string {
  const bg = getPaperBackgroundColor(paperStyle);
  const parts: string[] = [`<rect x="0" y="0" width="${width}" height="${height}" fill="${bg}" />`];

  if (paperStyle === 'ruled') {
    parts.push(
      `<rect x="0" y="96" width="${width}" height="${height - 96}" fill="url(#${idPrefix}-ruled)" />`,
    );
    parts.push(
      `<line x1="56" y1="0" x2="56" y2="${height}" stroke="#fca5a5" stroke-width="1.4" opacity="0.85" />`,
    );
  } else if (paperStyle === 'graph') {
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="url(#${idPrefix}-graph)" />`);
  } else if (paperStyle === 'dot') {
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="url(#${idPrefix}-dot)" />`);
  } else if (paperStyle === 'isometric') {
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="url(#${idPrefix}-iso)" />`);
  } else if (paperStyle === 'music') {
    parts.push(
      `<rect x="44" y="84" width="${width - 88}" height="${height - 130}" fill="url(#${idPrefix}-music)" />`,
    );
  }

  return parts.join('\n');
}

export function renderShapeSvgElement(shape: ShapeItem): string {
  const minX = Math.min(shape.x1, shape.x2);
  const maxX = Math.max(shape.x1, shape.x2);
  const minY = Math.min(shape.y1, shape.y2);
  const maxY = Math.max(shape.y1, shape.y2);
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const sw = shape.strokeWidth;
  const color = escapeXml(shape.color);
  const parts: string[] = [];

  if (shape.kind === 'line') {
    parts.push(
      `<line x1="${shape.x1.toFixed(1)}" y1="${shape.y1.toFixed(1)}" x2="${shape.x2.toFixed(1)}" y2="${shape.y2.toFixed(1)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`,
    );
  } else if (shape.kind === 'rect') {
    parts.push(
      `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${shape.fill ? escapeXml(shape.fill) : 'rgba(37,99,235,0.03)'}" stroke="${color}" stroke-width="${sw}" />`,
    );
  } else if (shape.kind === 'circle') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    parts.push(
      `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${shape.fill ? escapeXml(shape.fill) : 'none'}" stroke="${color}" stroke-width="${sw}" />`,
    );
  } else if (shape.kind === 'arrow') {
    const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
    const headLen = Math.max(10, sw * 4.2);
    const a1x = shape.x2 - headLen * Math.cos(angle - Math.PI / 6);
    const a1y = shape.y2 - headLen * Math.sin(angle - Math.PI / 6);
    const a2x = shape.x2 - headLen * Math.cos(angle + Math.PI / 6);
    const a2y = shape.y2 - headLen * Math.sin(angle + Math.PI / 6);
    parts.push(
      `<line x1="${shape.x1.toFixed(1)}" y1="${shape.y1.toFixed(1)}" x2="${shape.x2.toFixed(1)}" y2="${shape.y2.toFixed(1)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`,
    );
    parts.push(
      `<polyline points="${a1x.toFixed(1)},${a1y.toFixed(1)} ${shape.x2.toFixed(1)},${shape.y2.toFixed(1)} ${a2x.toFixed(1)},${a2y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
  } else if (shape.kind === 'axes') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    parts.push(
      `<line x1="${minX.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${maxX.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`,
    );
    parts.push(
      `<line x1="${cx.toFixed(1)}" y1="${maxY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${minY.toFixed(1)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`,
    );
    // Axis arrowheads
    parts.push(
      `<polyline points="${(maxX - 8).toFixed(1)},${(cy - 5).toFixed(1)} ${maxX.toFixed(1)},${cy.toFixed(1)} ${(maxX - 8).toFixed(1)},${(cy + 5).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
    parts.push(
      `<polyline points="${(cx - 5).toFixed(1)},${(minY + 8).toFixed(1)} ${cx.toFixed(1)},${minY.toFixed(1)} ${(cx + 5).toFixed(1)},${(minY + 8).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
    // Subtle tick marks
    for (let step = 1; step <= 3; step += 1) {
      const dx = (w / 8) * step;
      const dy = (h / 8) * step;
      parts.push(
        `<line x1="${(cx + dx).toFixed(1)}" y1="${(cy - 3).toFixed(1)}" x2="${(cx + dx).toFixed(1)}" y2="${(cy + 3).toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="0.6" />`,
        `<line x1="${(cx - dx).toFixed(1)}" y1="${(cy - 3).toFixed(1)}" x2="${(cx - dx).toFixed(1)}" y2="${(cy + 3).toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="0.6" />`,
        `<line x1="${(cx - 3).toFixed(1)}" y1="${(cy - dy).toFixed(1)}" x2="${(cx + 3).toFixed(1)}" y2="${(cy - dy).toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="0.6" />`,
        `<line x1="${(cx - 3).toFixed(1)}" y1="${(cy + dy).toFixed(1)}" x2="${(cx + 3).toFixed(1)}" y2="${(cy + dy).toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="0.6" />`,
      );
    }
  }

  if (shape.label?.trim()) {
    const lx = shape.kind === 'arrow' ? (shape.x1 + shape.x2) / 2 + 6 : minX + 8;
    const ly = shape.kind === 'arrow' ? (shape.y1 + shape.y2) / 2 - 8 : minY + 18;
    parts.push(
      `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${color}" font-family="Inter, system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(shape.label.trim())}</text>`,
    );
  }

  return `<g data-shape-id="${escapeXml(shape.id)}">${parts.join('')}</g>`;
}

/* =========================================================================
 * Full Page SVG Export
 * ========================================================================= */

export function exportPageToSvg(page: NotebookPage): string {
  const idPrefix = `xpp-${page.id.replace(/[^a-zA-Z0-9_-]/gu, '')}`;
  const defs = renderPaperPatternDefs(page.paperStyle, idPrefix);
  const bg = renderPaperBackgroundSvgElements(page.paperStyle, page.width, page.height, idPrefix);

  const layerChunks: string[] = [];
  for (const layer of page.layers) {
    if (!layer.visible) continue;
    const items: string[] = [];

    // Highlighters first
    for (const stroke of page.strokes) {
      if (stroke.layerId !== layer.id || stroke.kind !== 'highlighter') continue;
      const d = buildSmoothCenterlinePath(stroke.points);
      if (!d) continue;
      items.push(
        `<path d="${d}" fill="none" stroke="${escapeXml(stroke.color)}" stroke-width="${stroke.width}" stroke-linecap="round" stroke-linejoin="round" opacity="${stroke.opacity}" style="mix-blend-mode:multiply" />`,
      );
    }

    // Shapes
    for (const shape of page.shapes) {
      if (shape.layerId !== layer.id) continue;
      items.push(renderShapeSvgElement(shape));
    }

    // Pressure-modulated pen strokes
    for (const stroke of page.strokes) {
      if (stroke.layerId !== layer.id || stroke.kind !== 'pen') continue;
      const d = buildVariableWidthStrokePath(stroke.points, stroke.width);
      if (!d) continue;
      items.push(
        `<path d="${d}" fill="${escapeXml(stroke.color)}" opacity="${stroke.opacity}" />`,
      );
    }

    // Text boxes
    for (const tb of page.textBoxes) {
      if (tb.layerId !== layer.id) continue;
      const lines = tb.text.split('\n');
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${tb.x.toFixed(1)}" dy="${idx === 0 ? 0 : Math.round(tb.fontSize * 1.45)}">${escapeXml(line)}</tspan>`,
        )
        .join('');
      items.push(
        `<text x="${tb.x.toFixed(1)}" y="${(tb.y + tb.fontSize).toFixed(1)}" fill="${escapeXml(tb.color)}" font-family="Inter, system-ui, sans-serif" font-size="${tb.fontSize}" font-weight="${tb.bold ? '700' : '400'}">${tspans}</text>`,
      );
    }

    // LaTeX equation blocks (rendered cleanly as serif math Unicode in standalone SVG)
    for (const eq of page.latexBlocks) {
      if (eq.layerId !== layer.id) continue;
      const rendered = latexToUnicode(eq.latex);
      const labelEl = eq.label
        ? `<text x="${eq.x.toFixed(1)}" y="${(eq.y + 12).toFixed(1)}" fill="#2563eb" font-family="Inter, system-ui, sans-serif" font-size="11" font-weight="600">${escapeXml(eq.label)}</text>`
        : '';
      const eqY = eq.y + (eq.label ? 34 : 22);
      items.push(
        `<g data-latex-id="${escapeXml(eq.id)}">${labelEl}<text x="${eq.x.toFixed(1)}" y="${eqY.toFixed(1)}" fill="${escapeXml(eq.color)}" font-family="Cambria Math, STIX Two Math, Georgia, serif" font-size="${eq.fontSize}">${escapeXml(rendered)}</text></g>`,
      );
    }

    layerChunks.push(`<g data-layer="${escapeXml(layer.name)}">\n${items.join('\n')}\n</g>`);
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${page.width} ${page.height}" width="${page.width}" height="${page.height}">`,
    `  <title>${escapeXml(page.title)}</title>`,
    defs ? `  <defs>${defs}</defs>` : '',
    `  ${bg}`,
    layerChunks.join('\n'),
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');
}

/* =========================================================================
 * HTML5 Canvas Page Renderer & PNG Export
 * ========================================================================= */

export function renderPageToCanvas(
  ctx: CanvasRenderingContext2D,
  page: NotebookPage,
  scale = 1,
): void {
  ctx.save();
  ctx.scale(scale, scale);

  // Paper background
  ctx.fillStyle = getPaperBackgroundColor(page.paperStyle);
  ctx.fillRect(0, 0, page.width, page.height);

  if (page.paperStyle === 'ruled') {
    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 1;
    for (let y = 128; y < page.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(page.width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(56, 0);
    ctx.lineTo(56, page.height);
    ctx.stroke();
  } else if (page.paperStyle === 'graph') {
    for (let x = 20; x < page.width; x += 20) {
      ctx.strokeStyle = x % 100 === 0 ? '#cbd5e1' : '#e2e8f0';
      ctx.lineWidth = x % 100 === 0 ? 1.1 : 0.7;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, page.height);
      ctx.stroke();
    }
    for (let y = 20; y < page.height; y += 20) {
      ctx.strokeStyle = y % 100 === 0 ? '#cbd5e1' : '#e2e8f0';
      ctx.lineWidth = y % 100 === 0 ? 1.1 : 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(page.width, y);
      ctx.stroke();
    }
  } else if (page.paperStyle === 'dot') {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    for (let x = 12; x < page.width; x += 24) {
      for (let y = 12; y < page.height; y += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (page.paperStyle === 'music') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.9;
    for (let staffTop = 108; staffTop < page.height - 80; staffTop += 118) {
      for (let line = 0; line < 5; line += 1) {
        const y = staffTop + line * 10;
        ctx.beginPath();
        ctx.moveTo(44, y);
        ctx.lineTo(page.width - 44, y);
        ctx.stroke();
      }
    }
  }

  for (const layer of page.layers) {
    if (!layer.visible) continue;

    for (const stroke of page.strokes) {
      if (stroke.layerId !== layer.id || stroke.points.length === 0) continue;
      ctx.save();
      ctx.globalAlpha = stroke.opacity;
      if (stroke.kind === 'highlighter') {
        ctx.globalCompositeOperation = 'multiply';
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i += 1) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = stroke.color;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < stroke.points.length; i += 1) {
          const a = stroke.points[i - 1];
          const b = stroke.points[i];
          ctx.lineWidth = computePressureWidth(stroke.width, (a.pressure + b.pressure) / 2);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    for (const shape of page.shapes) {
      if (shape.layerId !== layer.id) continue;
      ctx.save();
      ctx.strokeStyle = shape.color;
      ctx.fillStyle = shape.color;
      ctx.lineWidth = shape.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const minX = Math.min(shape.x1, shape.x2);
      const maxX = Math.max(shape.x1, shape.x2);
      const minY = Math.min(shape.y1, shape.y2);
      const maxY = Math.max(shape.y1, shape.y2);

      if (shape.kind === 'line' || shape.kind === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(shape.x1, shape.y1);
        ctx.lineTo(shape.x2, shape.y2);
        ctx.stroke();
        if (shape.kind === 'arrow') {
          const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
          const head = Math.max(10, shape.strokeWidth * 4);
          ctx.beginPath();
          ctx.moveTo(
            shape.x2 - head * Math.cos(angle - Math.PI / 6),
            shape.y2 - head * Math.sin(angle - Math.PI / 6),
          );
          ctx.lineTo(shape.x2, shape.y2);
          ctx.lineTo(
            shape.x2 - head * Math.cos(angle + Math.PI / 6),
            shape.y2 - head * Math.sin(angle + Math.PI / 6),
          );
          ctx.stroke();
        }
      } else if (shape.kind === 'rect') {
        ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
      } else if (shape.kind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(
          (minX + maxX) / 2,
          (minY + maxY) / 2,
          Math.max(1, (maxX - minX) / 2),
          Math.max(1, (maxY - minY) / 2),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      } else if (shape.kind === 'axes') {
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        ctx.beginPath();
        ctx.moveTo(minX, cy);
        ctx.lineTo(maxX, cy);
        ctx.moveTo(cx, maxY);
        ctx.lineTo(cx, minY);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const tb of page.textBoxes) {
      if (tb.layerId !== layer.id) continue;
      ctx.save();
      ctx.fillStyle = tb.color;
      ctx.font = `${tb.bold ? '700' : '400'} ${tb.fontSize}px Inter, system-ui, sans-serif`;
      const lines = tb.text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, tb.x, tb.y + tb.fontSize + idx * tb.fontSize * 1.45, tb.width);
      });
      ctx.restore();
    }

    for (const eq of page.latexBlocks) {
      if (eq.layerId !== layer.id) continue;
      ctx.save();
      if (eq.label) {
        ctx.fillStyle = '#2563eb';
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        ctx.fillText(eq.label, eq.x, eq.y + 12);
      }
      ctx.fillStyle = eq.color;
      ctx.font = `${eq.fontSize}px "Cambria Math", Georgia, serif`;
      ctx.fillText(latexToUnicode(eq.latex), eq.x, eq.y + (eq.label ? 34 : 22));
      ctx.restore();
    }
  }

  ctx.restore();
}

export function exportPageToPngDataUrl(page: NotebookPage, scale = 2): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * scale);
  canvas.height = Math.round(page.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_2D_UNAVAILABLE');
  }
  renderPageToCanvas(ctx, page, scale);
  return canvas.toDataURL('image/png');
}

/* =========================================================================
 * Xournal++ JSON Notebook (.xopp.json) Export & Strict Fail-Closed Import
 * ========================================================================= */

export interface XoppJsonDocument {
  readonly format: 'xournalpp-nimi-json';
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly notebook: Notebook;
}

export function exportNotebookToXoppJson(notebook: Notebook): string {
  const doc: XoppJsonDocument = {
    format: 'xournalpp-nimi-json',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    notebook,
  };
  return JSON.stringify(doc, null, 2);
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function validatePage(raw: unknown, index: number): NotebookPage {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Invalid page entry at index ${index}`);
  }
  const obj = raw as Record<string, unknown>;
  const paperStyle: PaperStyle = isPaperStyle(obj.paperStyle) ? obj.paperStyle : 'ruled';
  const defaultLayerId = createId('layer');

  const layers: PageLayer[] = Array.isArray(obj.layers)
    ? obj.layers
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
        .map((l, idx) => ({
          id: typeof l.id === 'string' && l.id.trim() ? l.id : createId(`layer-${idx}`),
          name: typeof l.name === 'string' && l.name.trim() ? l.name : `Layer ${idx + 1}`,
          visible: typeof l.visible === 'boolean' ? l.visible : true,
        }))
    : [];

  const safeLayers =
    layers.length > 0 ? layers : [{ id: defaultLayerId, name: 'Ink & Notes', visible: true }];
  const firstLayerId = safeLayers[0].id;
  const layerIds = new Set(safeLayers.map((l) => l.id));

  const strokes: InkStroke[] = Array.isArray(obj.strokes)
    ? obj.strokes
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => {
          const pts = Array.isArray(s.points)
            ? s.points
                .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
                .map((p) => ({
                  x: asFiniteNumber(p.x, 0),
                  y: asFiniteNumber(p.y, 0),
                  pressure: asFiniteNumber(p.pressure, 0.5),
                }))
            : [];
          const layerId =
            typeof s.layerId === 'string' && layerIds.has(s.layerId) ? s.layerId : firstLayerId;
          const kind: InkStroke['kind'] = s.kind === 'highlighter' ? 'highlighter' : 'pen';
          return {
            id: typeof s.id === 'string' && s.id.trim() ? s.id : createId('stroke'),
            layerId,
            kind,
            color: typeof s.color === 'string' && s.color.trim() ? s.color : '#1e293b',
            width: Math.max(0.5, asFiniteNumber(s.width, 2.5)),
            opacity: Math.max(0.05, Math.min(1, asFiniteNumber(s.opacity, 1))),
            points: pts,
            ...(typeof s.bookmarkId === 'string' ? { bookmarkId: s.bookmarkId } : {}),
          };
        })
        .filter((s) => s.points.length > 0)
    : [];

  const shapes: ShapeItem[] = Array.isArray(obj.shapes)
    ? obj.shapes
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .filter((s) => isShapeKind(s.kind))
        .map((s) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id : createId('shape'),
          layerId:
            typeof s.layerId === 'string' && layerIds.has(s.layerId) ? s.layerId : firstLayerId,
          kind: s.kind as ShapeItem['kind'],
          x1: asFiniteNumber(s.x1, 80),
          y1: asFiniteNumber(s.y1, 80),
          x2: asFiniteNumber(s.x2, 240),
          y2: asFiniteNumber(s.y2, 180),
          color: typeof s.color === 'string' && s.color.trim() ? s.color : '#2563eb',
          strokeWidth: Math.max(0.8, asFiniteNumber(s.strokeWidth, 2)),
          ...(typeof s.fill === 'string' ? { fill: s.fill } : {}),
          ...(typeof s.label === 'string' && s.label.trim() ? { label: s.label.trim() } : {}),
        }))
    : [];

  const textBoxes: TextBoxItem[] = Array.isArray(obj.textBoxes)
    ? obj.textBoxes
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .map((t) => ({
          id: typeof t.id === 'string' && t.id.trim() ? t.id : createId('txt'),
          layerId:
            typeof t.layerId === 'string' && layerIds.has(t.layerId) ? t.layerId : firstLayerId,
          x: asFiniteNumber(t.x, 72),
          y: asFiniteNumber(t.y, 72),
          width: Math.max(80, asFiniteNumber(t.width, 400)),
          text: typeof t.text === 'string' ? t.text : '',
          color: typeof t.color === 'string' && t.color.trim() ? t.color : '#1e293b',
          fontSize: Math.max(10, asFiniteNumber(t.fontSize, 14)),
          ...(typeof t.bold === 'boolean' ? { bold: t.bold } : {}),
        }))
        .filter((t) => t.text.trim().length > 0)
    : [];

  const latexBlocks: LatexBlockItem[] = Array.isArray(obj.latexBlocks)
    ? obj.latexBlocks
        .filter((eq): eq is Record<string, unknown> => Boolean(eq && typeof eq === 'object'))
        .map((eq) => ({
          id: typeof eq.id === 'string' && eq.id.trim() ? eq.id : createId('tex'),
          layerId:
            typeof eq.layerId === 'string' && layerIds.has(eq.layerId) ? eq.layerId : firstLayerId,
          x: asFiniteNumber(eq.x, 80),
          y: asFiniteNumber(eq.y, 120),
          latex: typeof eq.latex === 'string' ? eq.latex.trim() : '',
          color: typeof eq.color === 'string' && eq.color.trim() ? eq.color : '#0f172a',
          fontSize: Math.max(12, asFiniteNumber(eq.fontSize, 18)),
          ...(typeof eq.label === 'string' && eq.label.trim() ? { label: eq.label.trim() } : {}),
        }))
        .filter((eq) => eq.latex.length > 0)
    : [];

  const audioBookmarks: AudioBookmark[] = Array.isArray(obj.audioBookmarks)
    ? obj.audioBookmarks
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => ({
          id: typeof b.id === 'string' && b.id.trim() ? b.id : createId('bm'),
          timestampSec: Math.max(0, Math.round(asFiniteNumber(b.timestampSec, 0))),
          label: typeof b.label === 'string' && b.label.trim() ? b.label.trim() : 'Bookmark',
          note: typeof b.note === 'string' ? b.note : '',
          linkedStrokeIds: Array.isArray(b.linkedStrokeIds)
            ? b.linkedStrokeIds.filter((id): id is string => typeof id === 'string')
            : [],
        }))
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId('page'),
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : `Page ${index + 1}`,
    paperStyle,
    width: Math.max(400, asFiniteNumber(obj.width, PAGE_WIDTH)),
    height: Math.max(400, asFiniteNumber(obj.height, PAGE_HEIGHT)),
    layers: safeLayers,
    activeLayerId:
      typeof obj.activeLayerId === 'string' && layerIds.has(obj.activeLayerId)
        ? obj.activeLayerId
        : firstLayerId,
    strokes,
    shapes,
    textBoxes,
    latexBlocks,
    audioBookmarks,
  };
}

export function importNotebookFromXoppJson(rawJson: string): Notebook {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid .xopp.json file: malformed JSON syntax.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid .xopp.json file: expected a JSON object.');
  }

  const root = parsed as Record<string, unknown>;
  const candidate =
    root.format === 'xournalpp-nimi-json' && root.notebook && typeof root.notebook === 'object'
      ? (root.notebook as Record<string, unknown>)
      : root;

  if (!Array.isArray(candidate.pages) || candidate.pages.length === 0) {
    throw new Error('Invalid .xopp.json file: notebook must contain at least one page.');
  }

  const pages = candidate.pages.map((p, idx) => validatePage(p, idx));
  const title =
    typeof candidate.title === 'string' && candidate.title.trim()
      ? candidate.title.trim()
      : 'Imported Notebook';

  return {
    id: createId('nb-import'),
    title,
    subject:
      typeof candidate.subject === 'string' && candidate.subject.trim()
        ? candidate.subject.trim()
        : 'Imported .xopp.json',
    accentColor:
      typeof candidate.accentColor === 'string' && candidate.accentColor.trim()
        ? candidate.accentColor.trim()
        : '#2563eb',
    updatedAt: new Date().toISOString(),
    activePageIndex: 0,
    pages,
  };
}

/* =========================================================================
 * Structured Markdown Export (Offline Export & notebooks.export_markdown)
 * ========================================================================= */

export function exportNotebookToMarkdown(notebook: Notebook): string {
  const lines: string[] = [
    `# ${notebook.title}`,
    '',
    `> Subject: ${notebook.subject} · Pages: ${notebook.pages.length}`,
    '',
  ];

  notebook.pages.forEach((page, index) => {
    lines.push(`## Page ${index + 1}: ${page.title}`);
    lines.push(
      `_Paper: ${page.paperStyle} · Ink strokes: ${page.strokes.length} · Diagrams: ${page.shapes.length} · Equations: ${page.latexBlocks.length}_`,
    );
    lines.push('');

    if (page.textBoxes.length > 0) {
      for (const tb of page.textBoxes) {
        lines.push(tb.text.trim());
        lines.push('');
      }
    }

    if (page.latexBlocks.length > 0) {
      lines.push('### Equations');
      lines.push('');
      for (const eq of page.latexBlocks) {
        if (eq.label) {
          lines.push(`- **${eq.label}**`);
        }
        lines.push(`$$${eq.latex}$$`);
        lines.push('');
      }
    }

    const labeledShapes = page.shapes.filter((sh) => sh.label?.trim());
    if (labeledShapes.length > 0) {
      lines.push('### Diagram Elements');
      for (const sh of labeledShapes) {
        lines.push(`- [${sh.kind}] ${sh.label}`);
      }
      lines.push('');
    }

    if (page.audioBookmarks.length > 0) {
      lines.push('### Lecture Audio Bookmarks');
      for (const bm of page.audioBookmarks) {
        const linked = bm.linkedStrokeIds.length
          ? ` (${bm.linkedStrokeIds.length} linked stroke${bm.linkedStrokeIds.length === 1 ? '' : 's'})`
          : '';
        lines.push(
          `- \`${formatTimestamp(bm.timestampSec)}\` **${bm.label}**${bm.note ? ` — ${bm.note}` : ''}${linked}`,
        );
      }
      lines.push('');
    }
  });

  return lines.join('\n').trim() + '\n';
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
