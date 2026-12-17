import { useCallback, useMemo, useState } from 'react';
import { useProjectStore } from './project-store';

// A file edited as a picture or a grid rather than as text, such as pixel art or a tilemap. It
// is still changed through its text, so saving, autosave and recovery work as they do for
// scripts. Undo steps are earlier texts, and one stroke is one step.

const MAX_UNDO = 100;

interface History {
  past: string[];
  future: string[];
  text: string;
}

export interface DocumentEditing<T> {
  doc: T | null;
  error: string | null;
  change: (next: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useDocument<T>(
  path: string,
  text: string,
  parse: (text: string) => T,
  format: (doc: T) => string,
): DocumentEditing<T> {
  const edit = useProjectStore((s) => s.edit);
  const [saved, setHistory] = useState<History>({ past: [], future: [], text });
  // A text that came from elsewhere, such as the file changing on disk, starts a new step.
  const history = useMemo(
    () => (saved.text === text ? saved : { past: [...saved.past, saved.text], future: [], text }),
    [saved, text],
  );
  const { doc, error } = useMemo(() => {
    try {
      return { doc: parse(text), error: null };
    } catch (err) {
      return { doc: null, error: err instanceof Error ? err.message : String(err) };
    }
  }, [parse, text]);

  const apply = useCallback(
    (next: History) => {
      setHistory(next);
      edit(path, next.text);
    },
    [edit, path],
  );

  const change = (next: T) => {
    const changed = format(next);
    if (changed === text) return;
    apply({ past: [...history.past, text].slice(-MAX_UNDO), future: [], text: changed });
  };

  const undo = () => {
    const previous = history.past.at(-1);
    if (previous === undefined) return;
    apply({ past: history.past.slice(0, -1), future: [text, ...history.future], text: previous });
  };

  const redo = () => {
    const [next, ...future] = history.future;
    if (next === undefined) return;
    apply({ past: [...history.past, text], future, text: next });
  };

  return { doc, error, change, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
