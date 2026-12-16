import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import 'monaco-editor/features/codicon/register';
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/caretOperations/register';
import 'monaco-editor/features/clipboard/register';
import 'monaco-editor/features/codeAction/register';
import 'monaco-editor/features/comment/register';
import 'monaco-editor/features/contextmenu/register';
import 'monaco-editor/features/cursorUndo/register';
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/folding/register';
import 'monaco-editor/features/fontZoom/register';
import 'monaco-editor/features/format/register';
import 'monaco-editor/features/gotoError/register';
import 'monaco-editor/features/gotoLine/register';
import 'monaco-editor/features/gotoSymbol/register';
import 'monaco-editor/features/hover/register';
import 'monaco-editor/features/indentation/register';
import 'monaco-editor/features/linesOperations/register';
import 'monaco-editor/features/multicursor/register';
import 'monaco-editor/features/parameterHints/register';
import 'monaco-editor/features/readOnlyMessage/register';
import 'monaco-editor/features/referenceSearch/register';
import 'monaco-editor/features/rename/register';
import 'monaco-editor/features/smartSelect/register';
import 'monaco-editor/features/snippet/register';
import 'monaco-editor/features/stickyScroll/register';
import 'monaco-editor/features/suggest/register';
import 'monaco-editor/features/wordHighlighter/register';
import 'monaco-editor/features/wordOperations/register';
// Pieces that editor.main imports directly rather than through a feature module.
import 'monaco-editor/editor/contrib/suggest/browser/suggestController';
import 'monaco-editor/editor/contrib/gotoSymbol/browser/goToCommands';
import 'monaco-editor/editor/contrib/gotoError/browser/markerSelectionStatus';
import { useCodeStore } from '../state/code-store';
import { pathOf, SCHEME, startModelSync } from './models';
import { registerPyrite } from './pyrite-language';

// Monaco is bundled with the app and loaded from disk, never from a CDN. Only the editor
// features Pyrite uses are included, and no other languages.

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
registerPyrite(monaco);
startModelSync(monaco);

// Go to definition and the references list open other scripts in a tab of their own.
monaco.editor.registerEditorOpener({
  openCodeEditor: (_source, resource, selection) => {
    if (resource.scheme !== SCHEME) return false;
    let line = 1;
    let col = 1;
    if (selection && 'startLineNumber' in selection) ({ startLineNumber: line, startColumn: col } = selection);
    else if (selection) ({ lineNumber: line, column: col } = selection);
    void useCodeStore.getState().revealAt(pathOf(resource), line, col);
    return true;
  },
});

export { monaco };
