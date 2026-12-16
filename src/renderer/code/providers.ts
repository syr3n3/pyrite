import type { CompletionKind, Span, TextEdit } from '@pyrite/compiler';
import type * as Monaco from 'monaco-editor/editor';
import { syncWorker, useCodeStore } from '../state/code-store';
import { useProjectStore } from '../state/project-store';
import { callWorker } from './language-client';
import { pathOf, uriFor } from './models';

// Connects Monaco's editor features to the language worker. Every query first sends the
// worker the latest text, so answers never lag behind what is on screen.

const LANGUAGE = 'pyrite';

async function ask<T>(query: () => Promise<T>): Promise<T> {
  await syncWorker();
  return query();
}

const toRange = (monaco: typeof Monaco, s: Span) => new monaco.Range(s.line, s.col, s.endLine, s.endCol);

function blockImage(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `![Scratch block](data:image/svg+xml;base64,${btoa(binary)})`;
}

function workspaceEdit(monaco: typeof Monaco, edits: TextEdit[]): Monaco.languages.WorkspaceEdit {
  return {
    edits: edits.map((e) => ({
      resource: uriFor(monaco, e.file),
      textEdit: { range: toRange(monaco, e.span), text: e.text },
      versionId: undefined,
    })),
  };
}

export function registerProviders(monaco: typeof Monaco): void {
  const K = monaco.languages.CompletionItemKind;
  const KINDS: Record<CompletionKind, Monaco.languages.CompletionItemKind> = {
    block: K.Function,
    hat: K.Event,
    function: K.Method,
    variable: K.Variable,
    module: K.Module,
    keyword: K.Keyword,
    snippet: K.Snippet,
    value: K.EnumMember,
    sprite: K.Class,
    builtin: K.Function,
    method: K.Method,
    constant: K.Constant,
  };

  monaco.languages.registerCompletionItemProvider(LANGUAGE, {
    triggerCharacters: ['.', '@', '"', "'"],
    provideCompletionItems: async (model, position) => {
      const r = await ask(() => callWorker('completions', pathOf(model.uri), position.lineNumber, position.column));
      const range = new monaco.Range(position.lineNumber, r.fromCol, position.lineNumber, position.column);
      return {
        suggestions: r.items.map((i) => {
          const item: Monaco.languages.CompletionItem = {
            label: i.label,
            kind: KINDS[i.kind],
            insertText: i.insertText,
            sortText: i.sortText,
            range,
          };
          if (i.detail) item.detail = i.detail;
          if (i.documentation) item.documentation = { value: i.documentation };
          if (i.snippet) item.insertTextRules = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
          return item;
        }),
      };
    },
  });

  monaco.languages.registerHoverProvider(LANGUAGE, {
    provideHover: async (model, position) => {
      const h = await ask(() => callWorker('hover', pathOf(model.uri), position.lineNumber, position.column));
      if (!h) return null;
      const contents: Monaco.IMarkdownString[] = [];
      if (h.block) contents.push({ value: blockImage(h.block) });
      contents.push({ value: h.markdown });
      return { range: toRange(monaco, h.span), contents };
    },
  });

  monaco.languages.registerSignatureHelpProvider(LANGUAGE, {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [','],
    provideSignatureHelp: async (model, position) => {
      const s = await ask(() => callWorker('signatureHelp', pathOf(model.uri), position.lineNumber, position.column));
      if (!s) return null;
      return {
        value: {
          signatures: [
            {
              label: s.label,
              documentation: { value: s.doc },
              parameters: s.params.map((p) => ({ label: p })),
            },
          ],
          activeSignature: 0,
          activeParameter: Math.min(s.active, Math.max(0, s.params.length - 1)),
        },
        dispose: () => undefined,
      };
    },
  });

  monaco.languages.registerDefinitionProvider(LANGUAGE, {
    provideDefinition: async (model, position) => {
      const d = await ask(() => callWorker('definition', pathOf(model.uri), position.lineNumber, position.column));
      return d ? { uri: uriFor(monaco, d.file), range: toRange(monaco, d.span) } : null;
    },
  });

  monaco.languages.registerReferenceProvider(LANGUAGE, {
    provideReferences: async (model, position) => {
      const refs = await ask(() => callWorker('references', pathOf(model.uri), position.lineNumber, position.column));
      return refs.map((r) => ({ uri: uriFor(monaco, r.file), range: toRange(monaco, r.span) }));
    },
  });

  monaco.languages.registerRenameProvider(LANGUAGE, {
    provideRenameEdits: async (model, position, newName) => {
      const r = await ask(() => callWorker('rename', pathOf(model.uri), position.lineNumber, position.column, newName));
      if ('error' in r) return { edits: [], rejectReason: r.error };
      return workspaceEdit(monaco, r.edits);
    },
    resolveRenameLocation: async (model, position) => {
      const word = model.getWordAtPosition(position);
      if (!word)
        return {
          range: new monaco.Range(1, 1, 1, 1),
          text: '',
          rejectReason: 'Put the cursor on a name to rename it.',
        };
      const path = pathOf(model.uri);
      const probe = await ask(() => callWorker('rename', path, position.lineNumber, position.column, word.word));
      const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
      return 'error' in probe ? { range, text: word.word, rejectReason: probe.error } : { range, text: word.word };
    },
  });

  monaco.languages.registerCodeActionProvider(LANGUAGE, {
    provideCodeActions: async (model, _range, context) => {
      const path = pathOf(model.uri);
      const diagnostics = useCodeStore
        .getState()
        .diagnostics.filter(
          (d) =>
            d.file === path &&
            context.markers.some((m) => m.startLineNumber === d.line && m.startColumn === d.col && m.code === d.code),
        );
      const actions: Monaco.languages.CodeAction[] = [];
      for (const d of diagnostics) {
        const found = await ask(() => callWorker('codeActions', d));
        for (const a of found) {
          actions.push({ title: a.title, kind: 'quickfix', isPreferred: true, edit: workspaceEdit(monaco, a.edits) });
        }
      }
      return { actions, dispose: () => undefined };
    },
  });

  monaco.languages.registerDocumentFormattingEditProvider(LANGUAGE, {
    provideDocumentFormattingEdits: async (model) => {
      const text = await ask(() => callWorker('format', pathOf(model.uri)));
      if (text === null) {
        useProjectStore.setState({ lastError: 'Fix the syntax errors in this file before formatting it.' });
        return [];
      }
      return text === model.getValue() ? [] : [{ range: model.getFullModelRange(), text }];
    },
  });

  // Problems from the last check, drawn as squiggles in every open model.
  const markers = () => {
    const { diagnostics } = useCodeStore.getState();
    const S = monaco.MarkerSeverity;
    for (const model of monaco.editor.getModels()) {
      const path = pathOf(model.uri);
      monaco.editor.setModelMarkers(
        model,
        'pyrite',
        diagnostics
          .filter((d) => d.file === path)
          .map((d) => ({
            startLineNumber: d.line,
            startColumn: d.col,
            endLineNumber: d.endLine,
            endColumn: Math.max(d.endCol, d.line === d.endLine ? d.col + 1 : d.endCol),
            message: d.hint ? `${d.message}\n${d.hint}` : d.message,
            severity: d.severity === 'error' ? S.Error : d.severity === 'warning' ? S.Warning : S.Info,
            code: d.code,
            source: 'Pyrite',
          })),
      );
    }
  };
  useCodeStore.subscribe((s, prev) => {
    if (s.diagnostics !== prev.diagnostics) markers();
  });
  monaco.editor.onDidCreateModel(() => markers());
}
