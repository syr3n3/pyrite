import { useCallback, useMemo, useState } from 'react';
import { ArtFormatError, formatArt, parseArt, type ArtDocument } from '@shared/art/document';
import { useProjectStore } from '../state/project-store';

// The picture in a .pyart file, edited through its text so saving, autosave and recovery work
// as they do for scripts. Undo steps are earlier texts; a stroke is one step.

const MAX_UNDO = 100;

interface History {
  past: string[];
  future: string[];
  text: string;
}

export interface ArtEditing {
  doc: ArtDocument | null;
  error: string | null;
  change: (next: ArtDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

function read(text: string): { doc: ArtDocument | null; error: string | null } {
  try {
    return { doc: parseArt(text), error: null };
  } catch (err) {
    return { doc: null, error: err instanceof ArtFormatError ? err.message : String(err) };
  }
}

export function useArt(path: string, text: string): ArtEditing {
  const edit = useProjectStore((s) => s.edit);
  const [saved, setHistory] = useState<History>({ past: [], future: [], text });
  // A text that came from elsewhere, such as the file changing on disk, starts a new step.
  const history = useMemo(
    () => (saved.text === text ? saved : { past: [...saved.past, saved.text], future: [], text }),
    [saved, text],
  );
  const { doc, error } = useMemo(() => read(text), [text]);

  const apply = useCallback(
    (next: History) => {
      setHistory(next);
      edit(path, next.text);
    },
    [edit, path],
  );

  const change = (next: ArtDocument) => {
    const changed = formatArt(next);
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
