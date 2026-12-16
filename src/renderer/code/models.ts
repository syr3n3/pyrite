import type * as Monaco from 'monaco-editor/editor';
import { currentTexts, useCodeStore } from '../state/code-store';
import { useProjectStore } from '../state/project-store';

// One Monaco model per script, kept in step with the project store in both directions.
// Typing changes the model, which updates the store; reloads, recovery and conflict
// resolution change the store, which updates the model as an undoable edit.

export const SCHEME = 'pyrite';

export const uriFor = (monaco: typeof Monaco, path: string): Monaco.Uri =>
  monaco.Uri.from({ scheme: SCHEME, path: `/${path}` });

export const pathOf = (uri: Monaco.Uri): string => uri.path.slice(1);

const languageFor = (path: string) => (path.toLowerCase().endsWith('.py') ? 'pyrite' : 'plaintext');

let applying = false;

function setText(model: Monaco.editor.ITextModel, text: string): void {
  if (model.getValue() === text) return;
  applying = true;
  try {
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
  } finally {
    applying = false;
  }
}

export function ensureModel(monaco: typeof Monaco, path: string, text: string): Monaco.editor.ITextModel {
  const uri = uriFor(monaco, path);
  const existing = monaco.editor.getModel(uri);
  if (existing) {
    setText(existing, text);
    return existing;
  }
  const model = monaco.editor.createModel(text, languageFor(path), uri);
  model.onDidChangeContent(() => {
    if (!applying) useProjectStore.getState().edit(path, model.getValue(), useCodeStore.getState().disk[path] ?? null);
  });
  return model;
}

// Every script gets a model, so go-to-definition, find references and rename can show and
// change files that aren't open. Open non-script files get one too.
function sync(monaco: typeof Monaco): void {
  const { buffers, snapshot } = useProjectStore.getState();
  const texts: Record<string, string> = snapshot ? currentTexts() : {};
  for (const [path, b] of Object.entries(buffers)) texts[path] = b.current;
  for (const [path, text] of Object.entries(texts)) ensureModel(monaco, path, text);
  for (const model of monaco.editor.getModels()) {
    if (model.uri.scheme === SCHEME && !(pathOf(model.uri) in texts)) model.dispose();
  }
}

export function startModelSync(monaco: typeof Monaco): void {
  sync(monaco);
  useProjectStore.subscribe((s, prev) => {
    if (s.buffers !== prev.buffers || s.snapshot !== prev.snapshot) sync(monaco);
  });
  useCodeStore.subscribe((s, prev) => {
    if (s.disk !== prev.disk) sync(monaco);
  });
}
