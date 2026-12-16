import { useEffect, type PointerEvent } from 'react';
import { readOwner, setOwner, type Owner } from '@pyrite/compiler';
import BlocksEditor from '../blocks/BlocksEditor';
import { replaceText } from '../code/models';
import { monaco } from '../code/monaco';
import { isLibraryPath } from '@shared/libraries';
import { Select } from '../components/ui/Field';
import { Segmented } from '../components/ui/Segmented';
import { useAppStore } from '../state/app-store';
import { useLayoutStore, type ScriptView } from '../state/layout-store';
import { useProjectStore } from '../state/project-store';
import CodeEditor from './CodeEditor';
import styles from './ScriptEditor.module.css';

const VIEWS: { value: ScriptView; label: string }[] = [
  { value: 'blocks', label: 'Blocks' },
  { value: 'python', label: 'Python' },
  { value: 'split', label: 'Split' },
];

const ownerValue = (o: Owner | null): string => (!o ? '' : o.kind === 'sprite' ? `sprite:${o.name}` : o.kind);

function parseOwner(value: string): Owner {
  if (value === 'stage' || value === 'module') return { kind: value };
  return { kind: 'sprite', name: value.slice('sprite:'.length) };
}

// Who a script belongs to, kept in its first line.
function OwnerSelect({ path, text }: { path: string; text: string }) {
  const sprites = useProjectStore((s) => s.snapshot?.sprites) ?? [];
  const value = ownerValue(readOwner(text));
  const known = ['', 'stage', 'module', ...sprites.map((s) => `sprite:${s.name}`)].includes(value);
  return (
    <label className={styles['owner']}>
      Runs on
      <Select value={value} onChange={(e) => replaceText(monaco, path, setOwner(text, parseOwner(e.target.value)))}>
        {!value && <option value="">Nothing yet</option>}
        {!known && <option value={value}>{value.slice('sprite:'.length)} (missing)</option>}
        <option value="stage">Stage</option>
        {[...sprites].reverse().map((s) => (
          <option key={s.name} value={`sprite:${s.name}`}>
            {s.name}
          </option>
        ))}
        <option value="module">Shared code</option>
      </Select>
    </label>
  );
}

// A script as Python, as blocks, or both side by side.
export default function ScriptEditor({ path, text }: { path: string; text: string }) {
  const view = useLayoutStore((s) => s.scriptView);
  const setView = useLayoutStore((s) => s.setScriptView);
  const split = useLayoutStore((s) => s.split);
  const setSplit = useLayoutStore((s) => s.setSplit);
  const settings = useAppStore((s) => s.settings);

  // Capture phase, because both editors stop the keys they handle.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.key.toLowerCase() !== 'b') return;
      e.preventDefault();
      e.stopPropagation();
      const at = VIEWS.findIndex((v) => v.value === useLayoutStore.getState().scriptView);
      setView((VIEWS[(at + 1) % VIEWS.length] as { value: ScriptView }).value);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [setView]);

  const resize = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    setSplit((e.clientX - box.left) / box.width);
  };

  if (isLibraryPath(path))
    return (
      <div className={styles['script']}>
        <div className={styles['toolbar']}>
          <span className={styles['owner']}>This library comes with Pyrite. It can be read but not changed.</span>
        </div>
        <div className={styles['views']}>
          <div className={styles['view']}>
            <CodeEditor
              path={path}
              initialText={text}
              fontSize={settings?.editorFontSize ?? 13}
              tabSize={settings?.tabSize ?? 4}
              readOnly
            />
          </div>
        </div>
      </div>
    );

  return (
    <div className={styles['script']}>
      <div className={styles['toolbar']}>
        <OwnerSelect path={path} text={text} />
        <Segmented label="View (Ctrl+Shift+B)" options={VIEWS} value={view} onChange={setView} />
      </div>
      <div className={styles['views']}>
        {view !== 'python' && (
          <div className={styles['view']} style={view === 'split' ? { flex: `0 0 ${split * 100}%` } : undefined}>
            <BlocksEditor key={path} path={path} />
          </div>
        )}
        {view === 'split' && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize blocks and Python"
            aria-valuenow={Math.round(split * 100)}
            tabIndex={0}
            className={styles['divider']}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={resize}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setSplit(split - 0.02);
              if (e.key === 'ArrowRight') setSplit(split + 0.02);
            }}
          />
        )}
        {view !== 'blocks' && (
          <div className={styles['view']}>
            <CodeEditor
              path={path}
              initialText={text}
              fontSize={settings?.editorFontSize ?? 13}
              tabSize={settings?.tabSize ?? 4}
            />
          </div>
        )}
      </div>
    </div>
  );
}
