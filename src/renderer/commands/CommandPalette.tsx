import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePanelStore } from '../state/panel-store';
import { hasViewer, useProjectStore } from '../state/project-store';
import { classifyFile } from '@shared/project';
import { COMMANDS, isAvailable } from './commands';
import { search } from './shortcuts';
import styles from './CommandPalette.module.css';

interface Entry {
  text: string;
  detail?: string;
  run: () => unknown;
}

function Highlighted({ text, at }: { text: string; at: number[] }) {
  if (!at.length) return <>{text}</>;
  const marked = new Set(at);
  const parts: ReactNode[] = [...text].map((c, i) => (marked.has(i) ? <b key={i}>{c}</b> : c));
  return <>{parts}</>;
}

// Finds commands, or files to open, by typing part of the name.
export function CommandPalette({ mode }: { mode: 'commands' | 'files' }) {
  const files = useProjectStore((s) => s.snapshot?.files);
  const openFile = useProjectStore((s) => s.openFile);
  const setPalette = usePanelStore((s) => s.setPalette);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const close = () => setPalette(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  const entries = useMemo((): Entry[] => {
    if (mode === 'commands')
      return COMMANDS.filter((c) => c.keys !== 'Ctrl+Shift+P' && isAvailable(c)).map((c) => ({
        text: c.title,
        ...(c.keys && { detail: c.keys }),
        run: c.run,
      }));
    return (files ?? [])
      .filter(
        (f) =>
          hasViewer(f.path) ||
          ['script', 'level', 'tilemap', 'tileset', 'art', 'song', 'generator'].includes(classifyFile(f.path)),
      )
      .map((f) => ({ text: f.path, run: () => openFile(f.path) }));
  }, [mode, files, openFile]);

  const found = useMemo(() => search(entries, query, (e) => e.text).slice(0, 100), [entries, query]);
  const chosen = Math.min(index, found.length - 1);

  useEffect(() => {
    list.current?.children[chosen]?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  const run = (entry: Entry | undefined) => {
    if (!entry) return;
    close();
    entry.run();
  };

  return (
    <dialog
      ref={dialog}
      className={styles['palette']}
      aria-label={mode === 'commands' ? 'Commands' : 'Go to file'}
      data-testid="palette"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <input
        autoFocus
        type="text"
        role="combobox"
        aria-expanded
        aria-controls="palette-list"
        aria-activedescendant={found.length ? `palette-${chosen}` : undefined}
        aria-label={mode === 'commands' ? 'Find a command' : 'Find a file'}
        placeholder={mode === 'commands' ? 'What would you like to do?' : 'File name'}
        spellCheck={false}
        className={styles['input']}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setIndex((chosen + 1) % found.length);
          else if (e.key === 'ArrowUp') setIndex((chosen - 1 + found.length) % found.length);
          else if (e.key === 'Enter') run(found[chosen]?.item);
          else return;
          e.preventDefault();
        }}
      />
      <ul ref={list} id="palette-list" role="listbox" aria-label="Results" className={styles['list']}>
        {found.map(({ item, at }, i) => (
          <li
            key={item.text}
            id={`palette-${i}`}
            role="option"
            aria-selected={i === chosen}
            className={`${styles['row']} ${i === chosen ? styles['chosen'] : ''}`}
            onMouseMove={() => setIndex(i)}
            onClick={() => run(item)}
          >
            <span className={styles['text']}>
              <Highlighted text={item.text} at={at} />
            </span>
            {item.detail && <kbd className={styles['keys']}>{item.detail}</kbd>}
          </li>
        ))}
      </ul>
      {!found.length && <p className={styles['empty']}>Nothing matches.</p>}
    </dialog>
  );
}
