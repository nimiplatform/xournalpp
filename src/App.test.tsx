import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { App } from './App';
import { SAMPLE_LECTURE_PROMPT } from './nimi/assistant';
import type { RequireRuntimeFn } from './nimi/runtime';

function createStreamingMockRuntime(jsonPayload: string): RequireRuntimeFn {
  return vi.fn(async () => ({
    ok: true,
    scope: {
      signal: new AbortController().signal,
      client: {
        ai: {
          text: {
            streamTurn: async () => {
              const events: NimiLocalAppTextTurnEvent[] = [
                { type: 'delta', text: '```json\n' + jsonPayload + '\n```' } as NimiLocalAppTextTurnEvent,
                { type: 'completed' } as NimiLocalAppTextTurnEvent,
              ];
              async function* gen() {
                for (const ev of events) yield ev;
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
}

describe('Xournal++ UI workspace, AI append-page flow, and transient disconnect retention', () => {
  it('opens immediately local-first with 3 notebooks, canvas stage, and zero intrusive Nimi pills', () => {
    const { container } = render(<App />);

    expect(screen.getByTestId('xpp-canvas-stage')).toBeInTheDocument();
    expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('2');
    expect(screen.queryByTestId('xpp-ai-drawer')).not.toBeInTheDocument();
    // `<nimi-model-pill>` must NOT exist in main chrome when drawer is closed
    expect(container.querySelector('nimi-model-pill')).toBeNull();
  });

  it('generates a structured AI study page and appends it to increment xpp-page-count', async () => {
    const user = userEvent.setup();
    const mockRuntime = createStreamingMockRuntime(
      JSON.stringify({
        pageTitle: 'Eigenvalues & Diagonalization Study Page',
        paperStyle: 'graph',
        summary: 'Core diagonalization identities and geometric interpretation.',
        equations: [
          { label: 'Eigenvalue', latex: 'A\\mathbf{v} = \\lambda \\mathbf{v}' },
          { label: 'Characteristic', latex: '\\det(A - \\lambda I) = 0' },
          { label: 'Diagonalization', latex: 'A = P \\Lambda P^{-1}' },
        ],
        textBoxes: [
          {
            heading: 'Review Questions',
            text: '1. Why is det(A - λI) = 0 required?\n2. When does diagonalization fail?\n3. Compute A^k via P Λ^k P^-1.',
          },
        ],
        shapes: [{ kind: 'axes', label: 'Eigenvector Basis', color: '#2563eb' }],
      }),
    );

    const { container } = render(<App requireRuntimeFn={mockRuntime} />);

    expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('2');

    // Open on-demand AI drawer
    await user.click(screen.getByTestId('xpp-open-ai-btn'));
    expect(screen.getByTestId('xpp-ai-drawer')).toBeInTheDocument();
    expect(
      container.querySelector('nimi-model-pill[slot-id="lecture_assistant"]'),
    ).not.toBeNull();

    // Load sample prompt and generate
    await user.click(screen.getByTestId('xpp-ai-sample-btn'));
    expect(screen.getByTestId('xpp-ai-input')).toHaveValue(SAMPLE_LECTURE_PROMPT);

    await user.click(screen.getByTestId('xpp-ai-generate-btn'));

    const applyBtn = await screen.findByTestId('xpp-ai-apply-btn');
    await user.click(applyBtn);

    // Page count increments from 2 -> 3 and new title renders on canvas stage
    await waitFor(() => {
      expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('3');
    });
    expect(screen.getByTestId('xpp-canvas-stage')).toHaveTextContent(
      'Eigenvalues & Diagonalization Study Page',
    );
  });

  it('displays xpp-ai-error cleanly when AI output cannot be parsed', async () => {
    const user = userEvent.setup();
    const badRuntime = createStreamingMockRuntime('not valid json at all');

    render(<App requireRuntimeFn={badRuntime} />);
    await user.click(screen.getByTestId('xpp-open-ai-btn'));
    await user.click(screen.getByTestId('xpp-ai-sample-btn'));
    await user.click(screen.getByTestId('xpp-ai-generate-btn'));

    expect(await screen.findByTestId('xpp-ai-error')).toBeInTheDocument();
  });

  it('retains local pages and edits across nimi:scope-change transient disconnect', async () => {
    const shell = document.createElement('nimi-shell');
    document.body.appendChild(shell);

    try {
      render(<App />);
      expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('2');

      // Add a new local page before disconnect
      fireEvent.click(screen.getByTestId('xpp-add-page-btn'));
      expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('3');

      // Simulate transient disconnect from sibling <nimi-shell>
      shell.dispatchEvent(
        new CustomEvent('nimi:scope-change', {
          detail: { scope: null, retained: true, reason: 'transient-disconnect' },
        }),
      );

      // Local notebook pages remain intact
      expect(screen.getByTestId('xpp-page-count')).toHaveTextContent('3');
      expect(screen.getByTestId('xpp-canvas-stage')).toBeInTheDocument();
    } finally {
      shell.remove();
    }
  });
});
