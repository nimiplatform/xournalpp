import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  Loader2,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { renderInlineLatexText, renderLatexToHtml } from '@/core/math';
import type { AiStudyPagePlan, Notebook } from '@/core/notebook';
import {
  generateStudyPageWithAi,
  LECTURE_ASSISTANT_SLOT_ID,
  SAMPLE_LECTURE_PROMPT,
} from '@/nimi/assistant';
import type { RequireRuntimeFn } from '@/nimi/runtime';

interface AiAssistantDrawerProps {
  readonly open: boolean;
  readonly notebook: Notebook;
  readonly onClose: () => void;
  readonly onAppendStudyPage: (plan: AiStudyPagePlan) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export function AiAssistantDrawer({
  open,
  notebook,
  onClose,
  onAppendStudyPage,
  requireRuntimeFn,
}: AiAssistantDrawerProps) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [generatedPlan, setGeneratedPlan] = useState<AiStudyPagePlan | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const handleUseSample = () => {
    setPrompt(SAMPLE_LECTURE_PROMPT);
    setErrorMessage(null);
    setAppliedNotice(null);
  };

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isGenerating) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setErrorMessage(null);
    setAppliedNotice(null);
    setStreamPreview('');
    setGeneratedPlan(null);

    try {
      const outcome = await generateStudyPageWithAi({
        prompt: trimmed,
        notebookTitle: notebook.title,
        notebookSubject: notebook.subject,
        existingPageTitles: notebook.pages.map((p) => p.title),
        signal: controller.signal,
        requireRuntimeFn,
        onDelta: (_delta, accumulated) => {
          setStreamPreview(accumulated);
        },
      });

      if (outcome.status === 'completed') {
        setGeneratedPlan(outcome.plan);
      } else if (outcome.status === 'connection-required') {
        // `<nimi-shell>` slides out its contextual connection drawer automatically.
        setErrorMessage(null);
      } else if (outcome.status === 'failed') {
        setErrorMessage(outcome.message);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGenerating(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
  };

  const handleApply = () => {
    if (!generatedPlan) return;
    onAppendStudyPage(generatedPlan);
    setAppliedNotice(`Appended "${generatedPlan.pageTitle}" to ${notebook.title}.`);
  };

  return (
    <div
      role="dialog"
      aria-label="AI Lecture & LaTeX Assistant"
      data-testid="xpp-ai-drawer"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-[var(--xpp-border-strong)] bg-[var(--xpp-surface)] shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--xpp-border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--xpp-brand)] text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--xpp-text)]">
              AI Lecture &amp; LaTeX Assistant
            </h2>
            <p className="text-[11px] text-[var(--xpp-text-soft)]">
              Draft structured study pages with LaTeX &amp; diagrams on demand
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            handleCancel();
            onClose();
          }}
          className="rounded-md p-1.5 text-[var(--xpp-text-soft)] hover:bg-[var(--xpp-surface-subtle)] hover:text-[var(--xpp-text)]"
          aria-label="Close AI Assistant"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Model pill lives strictly inside the on-demand AI drawer */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--xpp-border)] bg-[var(--xpp-surface-subtle)] px-4 py-2">
        <span className="text-[11px] font-medium text-[var(--xpp-text-muted)]">
          Model slot
        </span>
        <nimi-model-pill slot-id={LECTURE_ASSISTANT_SLOT_ID}></nimi-model-pill>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="xpp-ai-prompt-textarea"
              className="text-xs font-semibold text-[var(--xpp-text)]"
            >
              Lecture Topic or Messy Class Notes
            </label>
            <button
              type="button"
              onClick={handleUseSample}
              data-testid="xpp-ai-sample-btn"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--xpp-border-strong)] bg-[var(--xpp-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--xpp-brand)] hover:border-[var(--xpp-brand)]"
            >
              <Wand2 className="h-3 w-3" />
              Try Sample Prompt
            </button>
          </div>

          <textarea
            id="xpp-ai-prompt-textarea"
            data-testid="xpp-ai-input"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Paste rough class notes or describe a topic (e.g., Fourier Transform properties with 3 equations, a diagram callout, and 3 review questions)..."
            className="xpp-input w-full resize-y p-2.5 text-xs leading-relaxed"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={!prompt.trim() || isGenerating}
              data-testid="xpp-ai-generate-btn"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--xpp-brand)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--xpp-brand-dark)] disabled:opacity-45"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Drafting Study Page…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Study Page
                </>
              )}
            </button>

            {isGenerating && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--xpp-border-strong)] px-3 py-2 text-xs font-semibold text-[var(--xpp-text-muted)] hover:bg-[var(--xpp-surface-subtle)]"
              >
                <Square className="h-3 w-3" />
                Stop
              </button>
            )}
          </div>
          <p className="text-[11px] text-[var(--xpp-text-soft)]">
            AI output is drafted by your selected Nimi model. Review equations before saving or exporting.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            data-testid="xpp-ai-error"
            className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {appliedNotice && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{appliedNotice}</span>
          </div>
        )}

        {isGenerating && streamPreview && !generatedPlan && (
          <div className="rounded-lg border border-[var(--xpp-border)] bg-[var(--xpp-surface-subtle)] p-3">
            <div className="mb-1 text-[11px] font-semibold text-[var(--xpp-text-soft)]">
              Streaming structured notebook JSON…
            </div>
            <pre className="max-h-40 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-[var(--xpp-text-muted)]">
              {streamPreview.slice(-900)}
            </pre>
          </div>
        )}

        {generatedPlan && (
          <div className="space-y-3 rounded-xl border border-[var(--xpp-brand)]/40 bg-[var(--xpp-surface-subtle)] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-[var(--xpp-brand)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--xpp-brand)] uppercase">
                  {generatedPlan.paperStyle} paper
                </span>
                <h3 className="mt-1 text-sm font-bold text-[var(--xpp-text)]">
                  {generatedPlan.pageTitle}
                </h3>
              </div>
            </div>

            {generatedPlan.summary && (
              <p
                className="text-xs leading-relaxed text-[var(--xpp-text-muted)]"
                dangerouslySetInnerHTML={{
                  __html: renderInlineLatexText(generatedPlan.summary),
                }}
              />
            )}

            {generatedPlan.equations.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--xpp-text-soft)] uppercase">
                  Equations ({generatedPlan.equations.length})
                </div>
                {generatedPlan.equations.map((eq, idx) => (
                  <div
                    key={`${eq.latex}-${idx}`}
                    className="rounded-lg border border-[var(--xpp-border)] bg-white px-3 py-2 text-slate-900"
                  >
                    {eq.label && (
                      <div className="mb-0.5 text-[10px] font-semibold text-blue-600">
                        {eq.label}
                      </div>
                    )}
                    <div
                      className="overflow-x-auto text-sm"
                      dangerouslySetInnerHTML={{ __html: renderLatexToHtml(eq.latex) }}
                    />
                  </div>
                ))}
              </div>
            )}

            {generatedPlan.shapes.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[var(--xpp-text-soft)] uppercase">
                  Diagram Shapes ({generatedPlan.shapes.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {generatedPlan.shapes.map((sh, idx) => (
                    <span
                      key={`${sh.kind}-${idx}`}
                      className="rounded-md border border-[var(--xpp-border-strong)] bg-[var(--xpp-surface)] px-2 py-0.5 text-[11px] text-[var(--xpp-text-muted)]"
                    >
                      [{sh.kind}] {sh.label || 'Diagram'}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {generatedPlan.textBoxes.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--xpp-text-soft)] uppercase">
                  Notes &amp; Review ({generatedPlan.textBoxes.length})
                </div>
                {generatedPlan.textBoxes.map((tb, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[var(--xpp-border)] bg-[var(--xpp-surface)] p-2 text-xs text-[var(--xpp-text)]"
                  >
                    {tb.heading && (
                      <div className="mb-0.5 font-semibold text-[var(--xpp-brand)]">
                        {tb.heading}
                      </div>
                    )}
                    <div
                      className="leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: renderInlineLatexText(tb.text) }}
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleApply}
              data-testid="xpp-ai-apply-btn"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--xpp-brand)] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--xpp-brand-dark)]"
            >
              <FilePlus2 className="h-4 w-4" />
              Append as New Notebook Page
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
