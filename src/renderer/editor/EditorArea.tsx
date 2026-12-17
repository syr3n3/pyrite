import { X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { classifyFile } from '@shared/project';
import { CostumeViewer } from '../assets/CostumeViewer';
import { SoundViewer } from '../assets/SoundViewer';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useAppStore } from '../state/app-store';
import { hasViewer, isDirty, useProjectStore } from '../state/project-store';
// Registers what saving a pixel art file makes, whether or not its editor is open.
import '../art/art-files';

import styles from './EditorArea.module.css';

// Monaco is large, so it loads the first time a file is opened rather than with the Hub.
const CodeEditor = lazy(() => import('./CodeEditor'));
// Blocks and Python for scripts. Other text files only need the code editor.
const ScriptEditor = lazy(() => import('./ScriptEditor'));

// Maps are edited as a picture.
const MapEditor = lazy(() => import('../levels/MapEditor').then((m) => ({ default: m.MapEditor })));
const TilemapEditor = lazy(() => import('../tilemap/TilemapEditor').then((m) => ({ default: m.TilemapEditor })));
const SongEditor = lazy(() => import('../sound/SongEditor').then((m) => ({ default: m.SongEditor })));
const TilesetEditor = lazy(() => import('../tilemap/TilesetEditor').then((m) => ({ default: m.TilesetEditor })));
const ArtEditor = lazy(() => import('../art/ArtEditor').then((m) => ({ default: m.ArtEditor })));

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function EditorArea() {
  const tabs = useProjectStore((s) => s.tabs);
  const activeTab = useProjectStore((s) => s.activeTab);
  const buffers = useProjectStore((s) => s.buffers);
  const conflicts = useProjectStore((s) => s.conflicts);
  const setActive = useProjectStore((s) => s.setActive);
  const closeTab = useProjectStore((s) => s.closeTab);
  const resolveConflict = useProjectStore((s) => s.resolveConflict);
  const settings = useAppStore((s) => s.settings);

  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    strip.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab, tabs]);

  const active = activeTab ? buffers[activeTab] : undefined;
  const kind = activeTab ? classifyFile(activeTab) : null;

  if (!activeTab || (!active && !hasViewer(activeTab))) {
    return (
      <div className={styles['area']} data-testid="editor-area">
        <EmptyState message="Open a script, costume or sound from the Project panel to start editing." />
      </div>
    );
  }

  return (
    <div className={styles['area']} data-testid="editor-area">
      <div
        ref={strip}
        role="tablist"
        aria-label="Open files"
        className={styles['tabs']}
        onWheel={(e) => {
          // The strip only goes sideways, so an ordinary wheel moves it sideways too.
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {tabs.map((path) => {
          const selected = path === activeTab;
          const dirty = isDirty(buffers[path]);
          return (
            <div
              key={path}
              role="tab"
              aria-selected={selected}
              aria-label={dirty ? `${baseName(path)} (unsaved changes)` : baseName(path)}
              tabIndex={selected ? 0 : -1}
              title={path}
              className={`${styles['tab']} ${selected ? styles['selected'] : ''}`}
              onClick={() => setActive(path)}
              onAuxClick={(e) => {
                if (e.button === 1) closeTab(path);
              }}
              onKeyDown={(e) => {
                const i = tabs.indexOf(path);
                const next = e.key === 'ArrowRight' ? tabs[i + 1] : e.key === 'ArrowLeft' ? tabs[i - 1] : undefined;
                if (next) setActive(next);
                else if (e.key === 'Delete') closeTab(path);
              }}
            >
              <span className={styles['name']}>{baseName(path)}</span>
              {/* For the mouse. A tab can't hold a second control, so the keyboard has Delete. */}
              <span
                className={`${styles['close']} ${dirty ? styles['dirty'] : ''}`}
                title={dirty ? 'Unsaved changes. Close' : 'Close'}
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(path);
                }}
              >
                <X size={13} />
              </span>
            </div>
          );
        })}
      </div>
      {conflicts.includes(activeTab) && (
        <div className={styles['banner']} role="alert">
          <span>{baseName(activeTab)} was changed by another program while you had unsaved edits.</span>
          <Button size="sm" onClick={() => void resolveConflict(activeTab, 'disk')}>
            Load their version
          </Button>
          <Button size="sm" variant="primary" onClick={() => void resolveConflict(activeTab, 'mine')}>
            Keep mine
          </Button>
        </div>
      )}
      {kind === 'image' && <CostumeViewer key={activeTab} path={activeTab} />}
      {kind === 'sound' && <SoundViewer key={activeTab} path={activeTab} />}
      {active && (
        <Suspense fallback={<div className={styles['loading']} />}>
          {kind === 'script' ? (
            <ScriptEditor path={activeTab} text={active.current} />
          ) : kind === 'level' ? (
            <MapEditor key={activeTab} path={activeTab} text={active.current} />
          ) : kind === 'tilemap' ? (
            <TilemapEditor key={activeTab} path={activeTab} text={active.current} />
          ) : kind === 'tileset' ? (
            <TilesetEditor key={activeTab} path={activeTab} text={active.current} />
          ) : kind === 'song' ? (
            <SongEditor key={activeTab} path={activeTab} text={active.current} />
          ) : kind === 'art' ? (
            <ArtEditor key={activeTab} path={activeTab} text={active.current} />
          ) : (
            <CodeEditor
              path={activeTab}
              initialText={active.current}
              fontSize={settings?.editorFontSize ?? 13}
              tabSize={settings?.tabSize ?? 4}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}
