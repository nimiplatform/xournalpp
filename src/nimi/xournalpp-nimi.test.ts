import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider, NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { createDefaultWorkspaceState } from '@/core/presets';
import {
  generateStudyPageWithAi,
  LECTURE_ASSISTANT_MAX_TOKENS,
  LECTURE_ASSISTANT_SLOT_ID,
  parseAiStudyPageResponse,
} from './assistant';
import {
  dispatchXournalppIntegrationOperation,
  NOTEBOOKS_EXPORT_MARKDOWN_OP,
  NOTEBOOKS_LIST_OP,
  serveXournalppIntegrationScope,
  XOURNALPP_INTEGRATION_ID,
  XOURNALPP_INTEGRATION_OPERATIONS,
} from './notebooks-provider';
import {
  attachPassiveNimiLifecycle,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  registerActiveNimiOperation,
  type NimiShellElement,
  type RequireRuntimeFn,
} from './runtime';

function createMockRuntime(events: readonly NimiLocalAppTextTurnEvent[]): {
  requireRuntimeFn: RequireRuntimeFn;
  capturedTurnInput: { current: unknown };
} {
  const capturedTurnInput: { current: unknown } = { current: null };
  const requireRuntimeFn: RequireRuntimeFn = vi.fn(async () => ({
    ok: true,
    scope: {
      signal: new AbortController().signal,
      client: {
        ai: {
          text: {
            streamTurn: async (input: unknown) => {
              capturedTurnInput.current = input;
              async function* gen() {
                for (const ev of events) {
                  yield ev;
                }
              }
              const iter = gen();
              return {
                cancel: async () => undefined,
                [Symbol.asyncIterator]: () => iter,
              };
            },
          },
        },
      },
    },
  })) as unknown as RequireRuntimeFn;

  return { requireRuntimeFn, capturedTurnInput };
}

describe('AI Lecture & LaTeX Assistant parser and runtime streaming', () => {
  it('parses fenced JSON study-page plans with equations, shapes, and text boxes', () => {
    const raw = `Here is your structured study page:
\`\`\`json
{
  "pageTitle": "Eigenvalues & Diagonalization",
  "paperStyle": "graph",
  "summary": "Diagonalization expresses A in an eigenbasis.",
  "equations": [
    { "label": "Eigenvalue", "latex": "A\\\\mathbf{v} = \\\\lambda \\\\mathbf{v}" },
    { "label": "Characteristic", "latex": "\\\\det(A - \\\\lambda I) = 0" }
  ],
  "textBoxes": [
    { "heading": "Review Questions", "text": "1. When is A diagonalizable?" }
  ],
  "shapes": [
    { "kind": "axes", "label": "Eigenvector Plane", "color": "#2563eb" }
  ]
}
\`\`\``;

    const parsed = parseAiStudyPageResponse(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.plan.pageTitle).toBe('Eigenvalues & Diagonalization');
      expect(parsed.plan.paperStyle).toBe('graph');
      expect(parsed.plan.equations).toHaveLength(2);
      expect(parsed.plan.equations[1].latex).toBe('\\det(A - \\lambda I) = 0');
      expect(parsed.plan.shapes[0].kind).toBe('axes');
    }
  });

  it('recovers unescaped LaTeX backslashes in sloppy LLM JSON responses', () => {
    const sloppy = `{
      "pageTitle": "Fourier Transform",
      "paperStyle": "5mm Grid",
      "summary": "Frequency decomposition",
      "equations": [
        { "label": "Forward", "latex": "\\int_{-\\infty}^{\\infty} f(t) e^{-i\\omega t} dt" },
        { "label": "Fraction", "latex": "\\frac{1}{2\\pi} \\sum_{k=1}^n c_k" }
      ],
      "textBoxes": [],
      "shapes": []
    }`;

    const parsed = parseAiStudyPageResponse(sloppy);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.plan.paperStyle).toBe('graph');
      expect(parsed.plan.equations[0].latex).toContain('\\int');
      expect(parsed.plan.equations[1].latex).toContain('\\frac{1}{2\\pi}');
    }
  });

  it('rejects non-JSON or incomplete payloads cleanly', () => {
    expect(parseAiStudyPageResponse('plain prose without json').ok).toBe(false);
    expect(parseAiStudyPageResponse('{"pageTitle":""}').ok).toBe(false);
    expect(parseAiStudyPageResponse('{"pageTitle":"Empty"}').ok).toBe(false);
  });

  it('calls requireNimiRuntime with lecture_assistant slot and maxTokens 2400', async () => {
    const payload = JSON.stringify({
      pageTitle: 'Orthogonal Projections',
      paperStyle: 'ruled',
      summary: 'Projection onto subspace W.',
      equations: [{ label: 'Projection', latex: 'P = A(A^T A)^{-1}A^T' }],
      textBoxes: [{ heading: 'Check', text: 'Verify P^2 = P.' }],
      shapes: [{ kind: 'arrow', label: 'Projection vector' }],
    });

    const { requireRuntimeFn, capturedTurnInput } = createMockRuntime([
      { type: 'delta', text: '```json\n' + payload } as NimiLocalAppTextTurnEvent,
      { type: 'delta', text: '\n```' } as NimiLocalAppTextTurnEvent,
      { type: 'completed' } as NimiLocalAppTextTurnEvent,
    ]);

    const outcome = await generateStudyPageWithAi({
      prompt: 'Orthogonal projections study sheet',
      notebookTitle: 'Linear Algebra Lecture 07',
      notebookSubject: 'MIT 18.06',
      existingPageTitles: ['Eigenvalues & Characteristic Polynomial'],
      requireRuntimeFn,
    });

    expect(requireRuntimeFn).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'AI Lecture Assistant',
        slotId: LECTURE_ASSISTANT_SLOT_ID,
      }),
    );
    expect(capturedTurnInput.current).toMatchObject({
      selection: { slotId: LECTURE_ASSISTANT_SLOT_ID },
      maxTokens: LECTURE_ASSISTANT_MAX_TOKENS,
    });
    expect(outcome.status).toBe('completed');
    if (outcome.status === 'completed') {
      expect(outcome.plan.pageTitle).toBe('Orthogonal Projections');
    }
  });

  it('returns connection-required cleanly when runtime is disconnected', async () => {
    const blocked: RequireRuntimeFn = vi.fn(async () => ({
      ok: false,
      reason: 'Connect Nimi PC',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    })) as unknown as RequireRuntimeFn;

    const outcome = await generateStudyPageWithAi({
      prompt: 'Eigenvalues',
      notebookTitle: 'Linear Algebra Lecture 07',
      notebookSubject: 'Math',
      existingPageTitles: [],
      requireRuntimeFn: blocked,
    });

    expect(outcome.status).toBe('connection-required');
  });
});

describe('Xournal++ cross-app integration provider (xournalpp.notebooks.v1)', () => {
  it('declares notebooks.list and notebooks.export_markdown with retryPolicy none and supportsCancel false', () => {
    expect(XOURNALPP_INTEGRATION_ID).toBe('io.github.nimiplatform.xournalpp.notebooks.v1');
    expect(XOURNALPP_INTEGRATION_OPERATIONS).toHaveLength(2);
    for (const op of XOURNALPP_INTEGRATION_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
    expect(XOURNALPP_INTEGRATION_OPERATIONS.map((op) => op.name)).toEqual([
      NOTEBOOKS_LIST_OP,
      NOTEBOOKS_EXPORT_MARKDOWN_OP,
    ]);
  });

  it('dispatches notebooks.list and notebooks.export_markdown over local notebooks', () => {
    const state = createDefaultWorkspaceState();
    const store = { readState: () => state };

    const listed = dispatchXournalppIntegrationOperation(
      store,
      NOTEBOOKS_LIST_OP,
      JSON.stringify({ search: 'Circuit' }),
    ) as { totalNotebooks: number; notebooks: { title: string; pageCount: number }[] };

    expect(listed.totalNotebooks).toBe(1);
    expect(listed.notebooks[0].title).toBe('Circuit Lab Sketchbook');
    expect(listed.notebooks[0].pageCount).toBe(2);

    const exported = dispatchXournalppIntegrationOperation(
      store,
      NOTEBOOKS_EXPORT_MARKDOWN_OP,
      JSON.stringify({ notebookId: 'nb-linear-algebra' }),
    ) as { title: string; pageCount: number; markdown: string };

    expect(exported.title).toBe('Linear Algebra Lecture 07');
    expect(exported.pageCount).toBe(2);
    expect(exported.markdown).toContain('\\det(A - \\lambda I) = 0');
    expect(exported.markdown).toContain('Lecture Audio Bookmarks');

    expect(() =>
      dispatchXournalppIntegrationOperation(store, 'notebooks.unknown', '{}'),
    ).toThrow('XOURNALPP_UNSUPPORTED_OPERATION');
  });

  it('registers, polls, completes, and unregisters via scope.client.integration', async () => {
    const state = createDefaultWorkspaceState();
    const controller = new AbortController();
    const completed: { callId: string; resultJson: string; errorCode: string }[] = [];
    let polls = 0;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async () => ({ targetRef: 'target-xpp-1' })),
      unregisterProvider: vi.fn(async () => undefined),
      pollProvider: vi.fn(async () => {
        polls += 1;
        if (polls === 1) {
          return {
            calls: [
              {
                callId: 'call-xpp-1',
                targetRef: 'target-xpp-1',
                operation: NOTEBOOKS_LIST_OP,
                inputJson: '{}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }),
      completeProvider: vi.fn(async (req) => {
        completed.push(req);
      }),
    } as unknown as NimiAppIntegrationProvider;

    await serveXournalppIntegrationScope(provider, { readState: () => state }, controller.signal);

    expect(provider.registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({ integrationId: XOURNALPP_INTEGRATION_ID }),
    );
    expect(completed).toHaveLength(1);
    expect(completed[0].errorCode).toBe('');
    expect(JSON.parse(completed[0].resultJson).totalNotebooks).toBe(3);
    expect(provider.unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-xpp-1' });
  });

  it('aborts in-flight work on transient disconnect while retaining local notebooks and strokes', () => {
    const shell = new EventTarget() as unknown as NimiShellElement;
    const cancelSpy = vi.fn();
    const transientSpy = vi.fn();
    const clearedSpy = vi.fn();

    const unregister = registerActiveNimiOperation(cancelSpy);
    const detach = attachPassiveNimiLifecycle({
      shell,
      onTransientDisconnect: transientSpy,
      onAccountSessionCleared: clearedSpy,
    });

    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(transientSpy).toHaveBeenCalledTimes(1);
    expect(clearedSpy).not.toHaveBeenCalled();

    unregister();
    detach();
  });
});
