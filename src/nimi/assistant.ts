import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import {
  isPaperStyle,
  isShapeKind,
  type AiStudyEquation,
  type AiStudyPagePlan,
  type AiStudyShape,
  type AiStudyTextBox,
  type PaperStyle,
} from '@/core/notebook';
import {
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const LECTURE_ASSISTANT_SLOT_ID = 'lecture_assistant';
export const LECTURE_ASSISTANT_MAX_TOKENS = 2400;

export const SAMPLE_LECTURE_PROMPT =
  'Generate a structured study page on Eigenvalues & Diagonalization with 3 LaTeX equations, a geometric diagram callout, and 3 review questions';

export type AssistantStreamOutcome =
  | { readonly status: 'completed'; readonly plan: AiStudyPagePlan; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

/**
 * Extracts a JSON object from fenced ```json ... ``` blocks or balanced JSON braces.
 */
export function extractJsonObjectFromText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/giu;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(trimmed)) !== null) {
    const candidate = match[1]?.trim();
    if (candidate && candidate.startsWith('{')) {
      return candidate;
    }
  }

  const start = trimmed.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return trimmed.slice(start, i + 1).trim();
      }
    }
  }

  const lastBrace = trimmed.lastIndexOf('}');
  if (lastBrace > start) {
    return trimmed.slice(start, lastBrace + 1).trim();
  }
  return null;
}

/**
 * Repairs unescaped single LaTeX backslashes inside JSON strings (`\lambda`, `\frac`, `\begin`)
 * while preserving valid JSON escapes (`\"`, `\\`, `\n`, `\uXXXX`).
 */
function repairUnescapedLatexBackslashes(jsonText: string): string {
  let out = '';
  let inString = false;
  let i = 0;

  while (i < jsonText.length) {
    const ch = jsonText[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '\\') {
      const next = jsonText[i + 1];
      if (next === undefined) {
        out += '\\\\';
        i += 1;
        continue;
      }
      if (next === '"' || next === '\\' || next === '/' || next === 'n' || next === 'r') {
        out += ch + next;
        i += 2;
        continue;
      }
      if (next === 'u' && /^[0-9a-fA-F]{4}$/u.test(jsonText.slice(i + 2, i + 6))) {
        out += jsonText.slice(i, i + 6);
        i += 6;
        continue;
      }
      out += '\\\\';
      i += 1;
      continue;
    }

    if (ch === '\n') {
      out += '\\n';
      i += 1;
      continue;
    }
    if (ch === '\r') {
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function restoreControlCharLatexMacros(text: string): string {
  return text
    .replace(/\x08(?=(?:egin|f|eta|ar|inom|ig|oldsymbol|m)\b)/gu, '\\b')
    .replace(/\x0c(?=(?:rac|orall)\b)/gu, '\\f')
    .replace(/\t(?=(?:ext|heta|au|imes|o|riangle|ilde|r)\b)/gu, '\\t');
}

function parseLooseJson(jsonText: string): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    const noTrailing = jsonText.replace(/,\s*([}\]])/gu, '$1');
    try {
      return JSON.parse(noTrailing);
    } catch {
      return JSON.parse(repairUnescapedLatexBackslashes(noTrailing));
    }
  }
}

function normalizePaperStyle(raw: unknown): PaperStyle {
  if (isPaperStyle(raw)) return raw;
  if (typeof raw === 'string') {
    const low = raw.trim().toLowerCase();
    if (low.includes('graph') || low.includes('grid')) return 'graph';
    if (low.includes('dot')) return 'dot';
    if (low.includes('iso')) return 'isometric';
    if (low.includes('music') || low.includes('staff')) return 'music';
    if (low.includes('plain') || low.includes('ivory') || low.includes('blank')) return 'plain';
  }
  return 'ruled';
}

/**
 * Validates and normalizes AI Lecture Assistant JSON output into a clean `AiStudyPagePlan`.
 */
export function parseAiStudyPageResponse(
  rawText: string,
):
  | { readonly ok: true; readonly plan: AiStudyPagePlan }
  | { readonly ok: false; readonly error: string } {
  const jsonText = extractJsonObjectFromText(rawText);
  if (!jsonText) {
    return {
      ok: false,
      error:
        'Could not find a structured JSON study page in the AI response. Please try generating again.',
    };
  }

  let parsed: unknown;
  try {
    parsed = parseLooseJson(jsonText);
  } catch {
    return {
      ok: false,
      error: 'The AI response contained malformed JSON. Please retry to generate a clean study page.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Unexpected study page format: expected a JSON object.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const pageTitle =
    typeof obj.pageTitle === 'string' && obj.pageTitle.trim()
      ? restoreControlCharLatexMacros(obj.pageTitle).trim()
      : typeof obj.title === 'string' && obj.title.trim()
        ? restoreControlCharLatexMacros(obj.title).trim()
        : '';

  if (!pageTitle) {
    return {
      ok: false,
      error: 'The AI study page response was missing a `pageTitle`.',
    };
  }

  const paperStyle = normalizePaperStyle(obj.paperStyle);
  const summary =
    typeof obj.summary === 'string' ? restoreControlCharLatexMacros(obj.summary).trim() : '';

  const equations: AiStudyEquation[] = [];
  if (Array.isArray(obj.equations)) {
    for (const item of obj.equations) {
      if (typeof item === 'string' && item.trim()) {
        equations.push({ latex: restoreControlCharLatexMacros(item).trim() });
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        const eqObj = item as Record<string, unknown>;
        const latex =
          typeof eqObj.latex === 'string'
            ? restoreControlCharLatexMacros(eqObj.latex).trim()
            : typeof eqObj.formula === 'string'
              ? restoreControlCharLatexMacros(eqObj.formula).trim()
              : '';
        if (latex) {
          equations.push({
            latex,
            ...(typeof eqObj.label === 'string' && eqObj.label.trim()
              ? { label: eqObj.label.trim() }
              : {}),
          });
        }
      }
    }
  }

  const textBoxes: AiStudyTextBox[] = [];
  if (Array.isArray(obj.textBoxes)) {
    for (const item of obj.textBoxes) {
      if (typeof item === 'string' && item.trim()) {
        textBoxes.push({ text: restoreControlCharLatexMacros(item).trim() });
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        const tbObj = item as Record<string, unknown>;
        const text =
          typeof tbObj.text === 'string'
            ? restoreControlCharLatexMacros(tbObj.text).trim()
            : typeof tbObj.content === 'string'
              ? restoreControlCharLatexMacros(tbObj.content).trim()
              : '';
        if (text) {
          textBoxes.push({
            text,
            ...(typeof tbObj.heading === 'string' && tbObj.heading.trim()
              ? { heading: tbObj.heading.trim() }
              : {}),
          });
        }
      }
    }
  }

  const shapes: AiStudyShape[] = [];
  if (Array.isArray(obj.shapes)) {
    for (const item of obj.shapes) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const shObj = item as Record<string, unknown>;
        const kind = isShapeKind(shObj.kind)
          ? shObj.kind
          : isShapeKind(shObj.type)
            ? shObj.type
            : 'rect';
        shapes.push({
          kind,
          ...(typeof shObj.label === 'string' && shObj.label.trim()
            ? { label: shObj.label.trim() }
            : {}),
          ...(typeof shObj.color === 'string' && shObj.color.trim()
            ? { color: shObj.color.trim() }
            : {}),
        });
      }
    }
  }

  if (equations.length === 0 && textBoxes.length === 0 && !summary) {
    return {
      ok: false,
      error:
        'The AI study page did not include any equations, text boxes, or summary content.',
    };
  }

  return {
    ok: true,
    plan: {
      pageTitle,
      paperStyle,
      summary,
      equations,
      textBoxes,
      shapes,
    },
  };
}

export function buildLectureAssistantMessages(options: {
  readonly prompt: string;
  readonly notebookTitle: string;
  readonly notebookSubject: string;
  readonly existingPageTitles: readonly string[];
}): readonly NimiLocalAppTextMessage[] {
  const schemaExample: AiStudyPagePlan = {
    pageTitle: 'Eigenvalues & Diagonalization Study Sheet',
    paperStyle: 'graph',
    summary:
      'Diagonalization decomposes a linear operator along its invariant eigendirections so matrix powers and differential systems decouple cleanly.',
    equations: [
      { label: 'Eigenvalue Relation', latex: 'A\\mathbf{v} = \\lambda \\mathbf{v}' },
      { label: 'Characteristic Equation', latex: '\\det(A - \\lambda I) = 0' },
      { label: 'Similarity Diagonalization', latex: 'A = P \\Lambda P^{-1}' },
    ],
    textBoxes: [
      {
        heading: 'Geometric Callout',
        text: 'Each eigenvector spans a 1D invariant subspace scaled by $\\lambda$; distinct eigenvalues guarantee linear independence.',
      },
      {
        heading: 'Review Questions',
        text: '1. Why must $A - \\lambda I$ be singular?\n2. When is an $n \\times n$ matrix non-diagonalizable?\n3. How does $A = P\\Lambda P^{-1}$ speed up computing $A^{10}$?',
      },
    ],
    shapes: [
      { kind: 'axes', label: 'Eigenvector Basis Plane', color: '#2563eb' },
      { kind: 'arrow', label: 'Stretch v → λv', color: '#dc2626' },
    ],
  };

  return [
    {
      role: 'system',
      text: [
        'You are Xournal++ AI Lecture & LaTeX Assistant, a university study-note designer and applied mathematician.',
        'Turn the user lecture topic or messy class notes into a crisp single-page digital notebook plan.',
        'Rules:',
        '- Choose `paperStyle` from: "ruled" | "graph" | "dot" | "plain" | "isometric" | "music".',
        '- Choose each shape `kind` from: "axes" | "arrow" | "rect" | "circle" | "line".',
        '- Provide clean LaTeX math strings inside `equations[]` (without outer $$ delimiters) and escape backslashes properly in JSON (e.g. `\\\\lambda`, `\\\\frac{a}{b}`).',
        '- Include concise summaries, diagram callouts, and review questions in `textBoxes[]`.',
        '- Output ONLY a single fenced ```json code block matching this exact schema:',
        JSON.stringify(schemaExample),
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Active notebook: "${options.notebookTitle}" (${options.notebookSubject})`,
        `Existing pages: ${options.existingPageTitles.join(', ') || 'None'}`,
        '',
        `Lecture topic / notes:\n${options.prompt.trim()}`,
      ].join('\n'),
    },
  ];
}

export async function generateStudyPageWithAi(options: {
  readonly prompt: string;
  readonly notebookTitle: string;
  readonly notebookSubject: string;
  readonly existingPageTitles: readonly string[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<AssistantStreamOutcome> {
  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  const runtime = await requireFn({
    feature: 'AI Lecture Assistant',
    slotId: LECTURE_ASSISTANT_SLOT_ID,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', blocked: runtime };
  }

  const { scope } = runtime;
  if (scope.signal.aborted || options.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  options.signal?.addEventListener('abort', triggerCancel, { once: true });
  scope.signal.addEventListener('abort', triggerCancel, { once: true });

  let accumulated = '';
  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: LECTURE_ASSISTANT_SLOT_ID },
      messages: [
        ...buildLectureAssistantMessages({
          prompt: options.prompt,
          notebookTitle: options.notebookTitle,
          notebookSubject: options.notebookSubject,
          existingPageTitles: options.existingPageTitles,
        }),
      ],
      maxTokens: LECTURE_ASSISTANT_MAX_TOKENS,
      temperature: 0.3,
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => stream.cancel();

    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || options.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        options.onDelta?.(event.text, accumulated);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI study page generation failed'}${hint}`,
          partialText: accumulated,
        };
      } else if (event.type === 'completed') {
        break;
      }
    }

    if (cancelled) {
      return { status: 'cancelled', partialText: accumulated };
    }

    const parsed = parseAiStudyPageResponse(accumulated);
    if (!parsed.ok) {
      return {
        status: 'failed',
        message: parsed.error,
        partialText: accumulated,
      };
    }

    return {
      status: 'completed',
      plan: parsed.plan,
      rawText: accumulated,
    };
  } catch (error) {
    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', triggerCancel);
    scope.signal.removeEventListener('abort', triggerCancel);
  }
}
