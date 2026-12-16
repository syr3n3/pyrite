import type { KeyboardEvent } from 'react';
import styles from './TextEditor.module.css';

interface TextEditorProps {
  label: string;
  value: string;
  fontSize: number;
  tabSize: number;
  onChange: (value: string) => void;
}

// A plain text editor for scripts and data files.
export function TextEditor({ label, value, fontSize, tabSize, onChange }: TextEditorProps) {
  // Tab indents with spaces, as Python expects, instead of moving focus. Escape then Tab
  // still leaves the editor, so keyboard users are never trapped.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.currentTarget.dataset['escaped']) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: start, selectionEnd: end } = el;
    const indent = ' '.repeat(tabSize);
    if (!e.shiftKey && start === end) {
      el.setRangeText(indent, start, end, 'end');
    } else {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const block = value.slice(lineStart, end);
      const changed = e.shiftKey
        ? block.replace(new RegExp(`^ {1,${tabSize}}`, 'gm'), '')
        : block.replace(/^/gm, indent);
      el.setRangeText(changed, lineStart, end, 'select');
    }
    onChange(el.value);
  };

  return (
    <textarea
      className={styles['editor']}
      aria-label={`Editing ${label}`}
      value={value}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      wrap="off"
      style={{ fontSize, tabSize }}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.dataset['escaped'] = '1';
        else if (e.key !== 'Tab') delete e.currentTarget.dataset['escaped'];
        onKeyDown(e);
      }}
      onBlur={(e) => delete e.currentTarget.dataset['escaped']}
    />
  );
}
