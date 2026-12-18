import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { exportNotebookToMarkdown } from '@/core/export';
import type { NotebookWorkspaceState } from '@/core/notebook';
import { loadNotebookWorkspace } from '@/core/storage';

export const XOURNALPP_INTEGRATION_ID = 'io.github.nimiplatform.xournalpp.notebooks.v1';
export const XOURNALPP_INTEGRATION_DISPLAY_NAME = 'Xournal++ · Digital Notebooks';
export const NOTEBOOKS_LIST_OP = 'notebooks.list';
export const NOTEBOOKS_EXPORT_MARKDOWN_OP = 'notebooks.export_markdown';

export interface NotebooksListInput {
  readonly search?: string;
  readonly limit?: number;
}

export interface NotebooksListOutput {
  readonly totalNotebooks: number;
  readonly returnedNotebooks: number;
  readonly activeNotebookId: string;
  readonly notebooks: readonly {
    readonly notebookId: string;
    readonly title: string;
    readonly subject: string;
    readonly pageCount: number;
    readonly pageTitles: readonly string[];
    readonly strokeCount: number;
    readonly equationCount: number;
    readonly audioBookmarkCount: number;
    readonly updatedAt: string;
  }[];
}

export interface NotebooksExportMarkdownInput {
  readonly notebookId?: string;
}

export interface NotebooksExportMarkdownOutput {
  readonly notebookId: string;
  readonly title: string;
  readonly subject: string;
  readonly pageCount: number;
  readonly equationCount: number;
  readonly markdown: string;
}

const NOTEBOOKS_LIST_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    search: { type: 'string', maxLength: 128 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const NOTEBOOKS_LIST_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalNotebooks: { type: 'integer' },
    returnedNotebooks: { type: 'integer' },
    activeNotebookId: { type: 'string' },
    notebooks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          notebookId: { type: 'string' },
          title: { type: 'string' },
          subject: { type: 'string' },
          pageCount: { type: 'integer' },
          pageTitles: { type: 'array', items: { type: 'string' } },
          strokeCount: { type: 'integer' },
          equationCount: { type: 'integer' },
          audioBookmarkCount: { type: 'integer' },
          updatedAt: { type: 'string' },
        },
        required: [
          'notebookId',
          'title',
          'subject',
          'pageCount',
          'pageTitles',
          'strokeCount',
          'equationCount',
          'audioBookmarkCount',
          'updatedAt',
        ],
      },
    },
  },
  required: ['totalNotebooks', 'returnedNotebooks', 'activeNotebookId', 'notebooks'],
});

const NOTEBOOKS_EXPORT_MARKDOWN_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    notebookId: { type: 'string', maxLength: 128 },
  },
});

const NOTEBOOKS_EXPORT_MARKDOWN_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    notebookId: { type: 'string' },
    title: { type: 'string' },
    subject: { type: 'string' },
    pageCount: { type: 'integer' },
    equationCount: { type: 'integer' },
    markdown: { type: 'string' },
  },
  required: ['notebookId', 'title', 'subject', 'pageCount', 'equationCount', 'markdown'],
});

export const XOURNALPP_INTEGRATION_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: NOTEBOOKS_LIST_OP,
      displayName: 'List local Xournal++ notebooks',
      description:
        'Return local Xournal++ multi-page notebooks with subjects, page titles, ink stroke counts, LaTeX equation counts, and lecture audio bookmark counts.',
      inputSchemaJson: NOTEBOOKS_LIST_INPUT_SCHEMA,
      outputSchemaJson: NOTEBOOKS_LIST_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: NOTEBOOKS_EXPORT_MARKDOWN_OP,
      displayName: 'Export a Xournal++ notebook as structured Markdown',
      description:
        'Export all pages of a local Xournal++ notebook to clean Markdown including text notes, LaTeX equations, diagram labels, and lecture audio bookmarks.',
      inputSchemaJson: NOTEBOOKS_EXPORT_MARKDOWN_INPUT_SCHEMA,
      outputSchemaJson: NOTEBOOKS_EXPORT_MARKDOWN_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export interface XournalppWorkspaceStoreAdapter {
  readonly readState: () => NotebookWorkspaceState;
}

export function selectNotebooksListSnapshot(
  state: NotebookWorkspaceState,
  filter: NotebooksListInput = {},
): NotebooksListOutput {
  const needle = filter.search?.trim().toLowerCase() ?? '';
  const limit =
    typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(100, Math.floor(filter.limit))
      : 50;

  const summarized = state.notebooks.map((nb) => ({
    notebookId: nb.id,
    title: nb.title,
    subject: nb.subject,
    pageCount: nb.pages.length,
    pageTitles: nb.pages.map((p) => p.title),
    strokeCount: nb.pages.reduce((sum, p) => sum + p.strokes.length, 0),
    equationCount: nb.pages.reduce((sum, p) => sum + p.latexBlocks.length, 0),
    audioBookmarkCount: nb.pages.reduce((sum, p) => sum + p.audioBookmarks.length, 0),
    updatedAt: nb.updatedAt,
  }));

  const matched = summarized.filter((entry) => {
    if (!needle) return true;
    const hay = `${entry.title} ${entry.subject} ${entry.pageTitles.join(' ')}`.toLowerCase();
    return hay.includes(needle);
  });

  const sliced = matched.slice(0, limit);
  return {
    totalNotebooks: matched.length,
    returnedNotebooks: sliced.length,
    activeNotebookId: state.activeNotebookId,
    notebooks: sliced,
  };
}

export function exportNotebookMarkdownSnapshot(
  state: NotebookWorkspaceState,
  input: NotebooksExportMarkdownInput = {},
): NotebooksExportMarkdownOutput {
  const requestedId = input.notebookId?.trim();
  const notebook = requestedId
    ? state.notebooks.find((nb) => nb.id === requestedId)
    : (state.notebooks.find((nb) => nb.id === state.activeNotebookId) ?? state.notebooks[0]);

  if (!notebook) {
    throw new Error('XOURNALPP_NOTEBOOK_NOT_FOUND');
  }

  return {
    notebookId: notebook.id,
    title: notebook.title,
    subject: notebook.subject,
    pageCount: notebook.pages.length,
    equationCount: notebook.pages.reduce((sum, p) => sum + p.latexBlocks.length, 0),
    markdown: exportNotebookToMarkdown(notebook),
  };
}

export function dispatchXournalppIntegrationOperation(
  store: XournalppWorkspaceStoreAdapter,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('XOURNALPP_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('XOURNALPP_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === NOTEBOOKS_LIST_OP) {
    return selectNotebooksListSnapshot(store.readState(), {
      search: typeof obj.search === 'string' ? obj.search : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === NOTEBOOKS_EXPORT_MARKDOWN_OP) {
    return exportNotebookMarkdownSnapshot(store.readState(), {
      notebookId: typeof obj.notebookId === 'string' ? obj.notebookId : undefined,
    });
  }

  throw new Error('XOURNALPP_UNSUPPORTED_OPERATION');
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveXournalppIntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime check helper for integration setup, intentionally omitting `action`
 * because `NimiRequireRuntimeAction` does not declare an integration action.
 */
export async function requireXournalppIntegrationRuntime(options: {
  readonly silent?: boolean;
  readonly signal?: AbortSignal;
} = {}): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({
    feature: 'Xournal++ Notebooks Integration',
    ...(options.silent !== undefined ? { silent: options.silent } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export async function serveXournalppIntegrationScope(
  provider: NimiAppIntegrationProvider,
  store: XournalppWorkspaceStoreAdapter,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: XOURNALPP_INTEGRATION_ID,
    displayName: XOURNALPP_INTEGRATION_DISPLAY_NAME,
    skill:
      'List local Xournal++ multi-page notebooks with equation/stroke/bookmark counts and export clean Markdown study notes.',
    operations: [...XOURNALPP_INTEGRATION_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('XOURNALPP_TARGET_MISMATCH');
          }
          const payload = dispatchXournalppIntegrationOperation(
            store,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^XOURNALPP_[A-Z_]+$/u.test(cause.message)
              ? cause.message
              : 'XOURNALPP_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.xournalpp.notebooks.v1`
 * whenever a connected Runtime scope provides `scope.client.integration`.
 */
export function attachXournalppIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly store?: XournalppWorkspaceStoreAdapter;
  } = {},
): () => void {
  const store: XournalppWorkspaceStoreAdapter = options.store ?? {
    readState: () => loadNotebookWorkspace(),
  };

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveXournalppIntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveXournalppIntegrationScope(provider, store, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
