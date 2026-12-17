import { Editor } from '@monaco-editor/react';
import { useEffect, useRef } from 'react';
import type * as Monaco from 'monaco-editor/editor';
import { packCode } from '../backpack/backpack';
import { forgetEditor, setActiveEditor } from '../code/active-editor';
import { uriFor } from '../code/models';
import { monaco } from '../code/monaco';
import { useCodeStore } from '../state/code-store';
import styles from './CodeEditor.module.css';

interface CodeEditorProps {
  path: string;
  initialText: string;
  fontSize: number;
  tabSize: number;
  readOnly?: boolean;
}

// Monaco, showing the model for `path`. One editor instance is reused across tabs, so each
// file keeps its own undo history, cursor and scroll position.
export default function CodeEditor({ path, initialText, fontSize, tabSize, readOnly = false }: CodeEditorProps) {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const reveal = useCodeStore((s) => s.reveal);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !reveal || reveal.path !== path) return;
    // Let the model switch to this file before moving the cursor in it.
    const frame = requestAnimationFrame(() => {
      editor.setPosition({ lineNumber: reveal.line, column: reveal.col });
      editor.revealPositionInCenterIfOutsideViewport({ lineNumber: reveal.line, column: reveal.col });
      editor.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal, path]);

  useEffect(() => {
    editorRef.current?.getModel()?.updateOptions({ tabSize, insertSpaces: true });
  }, [tabSize, path]);

  return (
    <div className={styles['host']} data-testid="code-editor">
      <Editor
        path={uriFor(monaco, path).toString()}
        defaultValue={initialText}
        theme="pyrite"
        loading={null}
        onMount={(editor) => {
          editorRef.current = editor;
          setActiveEditor(editor);
          editor.onDidFocusEditorText(() => setActiveEditor(editor));
          editor.onDidDispose(() => forgetEditor(editor));
          editor.addAction({
            id: 'pyrite.backpack',
            label: 'Put in backpack',
            contextMenuGroupId: '9_cutcopypaste',
            precondition: 'editorHasSelection',
            run: (ed) => {
              const selection = ed.getSelection();
              const code = selection ? (ed.getModel()?.getValueInRange(selection) ?? '') : '';
              const first = code.trim().split('\n')[0]?.trim() ?? '';
              if (code.trim()) void packCode(code, first.length > 40 ? `${first.slice(0, 40)}...` : first);
            },
          });
          editor.getModel()?.updateOptions({ tabSize, insertSpaces: true });
        }}
        options={{
          ariaLabel: `${readOnly ? 'Reading' : 'Editing'} ${path}`,
          readOnly,
          fontFamily: "'JetBrains Mono', ui-monospace, monospace",
          fontSize,
          lineHeight: Math.round(fontSize * 1.6),
          minimap: { enabled: false },
          automaticLayout: true,
          scrollBeyondLastLine: false,
          fixedOverflowWidgets: true,
          // Monaco's right-click menu otherwise sits in a shadow root its styles don't reach.
          useShadowDOM: false,
          padding: { top: 8, bottom: 8 },
          renderLineHighlight: 'all',
          smoothScrolling: true,
          wordBasedSuggestions: 'off',
          quickSuggestions: { other: true, strings: true, comments: false },
          suggest: { showWords: false, preview: true },
          tabCompletion: 'on',
          // Enter takes a suggestion only if that changes something. Otherwise it's a new line.
          acceptSuggestionOnEnter: 'smart',
          stickyScroll: { enabled: true },
          detectIndentation: false,
          guides: { indentation: true },
          'semanticHighlighting.enabled': false,
        }}
      />
    </div>
  );
}
