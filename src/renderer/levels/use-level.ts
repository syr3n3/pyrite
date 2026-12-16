import { useCallback, useMemo, useState } from 'react';
import { formatLevel, parseLevel, type FormatProblem, type Level } from '@shared/levels/format';
import { useProjectStore } from '../state/project-store';

// The level in a .map file, edited through its text, so saving, autosave and recovery work the
// same as for scripts. Undo steps are earlier texts.

const MAX_UNDO = 200;

interface History {
  past: string[];
  future: string[];
  // The text this history belongs to. Anything else means the file was changed elsewhere.
  text: string;
}

export interface LevelEditing {
  level: Level;
  problems: FormatProblem[];
  // Changes that share a key, such as the cells of one stroke, are undone together.
  change: (next: Level, key?: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useLevel(path: string, text: string): LevelEditing {
  const edit = useProjectStore((s) => s.edit);
  const [saved, setHistory] = useState<History>({ past: [], future: [], text });
  const [lastKey, setLastKey] = useState<string | undefined>(undefined);
  const history = useMemo(
    () => (saved.text === text ? saved : { past: [...saved.past, saved.text], future: [], text }),
    [saved, text],
  );
  const { level, problems } = useMemo(() => parseLevel(text), [text]);

  const apply = useCallback(
    (next: History) => {
      setHistory(next);
      edit(path, next.text);
    },
    [edit, path],
  );

  const change = (next: Level, key?: string) => {
    const changed = formatLevel(next);
    if (changed === text) return;
    const joins = key !== undefined && key === lastKey && history.past.length > 0;
    setLastKey(key);
    apply({ past: joins ? history.past : [...history.past, text].slice(-MAX_UNDO), future: [], text: changed });
  };

  const undo = () => {
    const previous = history.past.at(-1);
    if (previous === undefined) return;
    setLastKey(undefined);
    apply({ past: history.past.slice(0, -1), future: [text, ...history.future], text: previous });
  };

  const redo = () => {
    const [next, ...future] = history.future;
    if (next === undefined) return;
    setLastKey(undefined);
    apply({ past: [...history.past, text], future, text: next });
  };

  return {
    level,
    problems,
    change,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
