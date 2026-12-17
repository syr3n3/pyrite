import type * as Monaco from 'monaco-editor/editor';

// The code editor on screen, for things outside it that put code in, like the backpack.

let active: Monaco.editor.IStandaloneCodeEditor | null = null;

export function setActiveEditor(editor: Monaco.editor.IStandaloneCodeEditor): void {
  active = editor;
}

export function forgetEditor(editor: Monaco.editor.IStandaloneCodeEditor): void {
  if (active === editor) active = null;
}

// Lines of code without the indentation they all share.
export function dedent(code: string): string[] {
  const lines = code.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  const indents = lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)?.[0].length ?? 0);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(common));
}

// Inserts code at the cursor, indented to match the line it goes into. False if no script is
// open for editing.
export function insertAtCursor(code: string): boolean {
  const editor = active;
  const model = editor?.getModel();
  const selection = editor?.getSelection();
  if (!editor || !model || !selection || editor.getRawOptions().readOnly) return false;
  const line = model.getLineContent(selection.startLineNumber);
  const indent = /^ */.exec(line)?.[0] ?? '';
  const text = dedent(code)
    .map((l, i) => (i === 0 || !l ? l : indent + l))
    .join('\n');
  editor.executeEdits('backpack', [{ range: selection, text, forceMoveMarkers: true }]);
  editor.focus();
  return true;
}
