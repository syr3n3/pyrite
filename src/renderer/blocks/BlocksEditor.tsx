import { useEffect, useRef, useState } from 'react';
import { readOwner, CHOICES, KEYS, type Owner } from '@pyrite/compiler';
import type { ProjectSnapshot } from '@shared/project';
import { monaco } from '../code/monaco';
import { redo, replaceText, undo } from '../code/models';
import { NameDialog } from '../editor/NameDialog';
import { currentTexts, useCodeStore } from '../state/code-store';
import { insertDeclaration } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import { BlocksCanvas, emptyLayout, type CanvasLayout } from './canvas';
import { setChoiceSource, setNameRequest } from './fields';
import styles from './BlocksEditor.module.css';

// Blocks follow the Python once typing pauses for this long.
const FOLLOW_DELAY_MS = 300;
const LAYOUT_SAVE_DELAY_MS = 500;

// scripts/player.py keeps its layout in scripts/.layout/player.json.
const layoutPath = (script: string) => script.replace(/^scripts\//, 'scripts/.layout/').replace(/\.py$/i, '.json');

async function readLayout(script: string): Promise<CanvasLayout> {
  try {
    const bytes = await window.pyrite.invoke('project:readBytes', layoutPath(script));
    const layout = JSON.parse(new TextDecoder().decode(bytes)) as Partial<CanvasLayout>;
    return { ...emptyLayout(), positions: layout.positions ?? {}, loose: layout.loose ?? [] };
  } catch {
    // Scripts written in the Python view have no layout yet.
    return emptyLayout();
  }
}

const textOf = (path: string) => useProjectStore.getState().buffers[path]?.current ?? '';

function ownerOf(path: string): Owner | null {
  return readOwner(textOf(path));
}

// Variables this script can use: the project's, and its own sprite's.
function visibleDeclarations(path: string) {
  const owner = ownerOf(path);
  const own = owner?.kind === 'sprite' ? owner.name : null;
  return useCodeStore.getState().declarations.filter((d) => d.sprite === null || d.sprite === own);
}

const MESSAGE = /\b(?:broadcast(?:_and_wait)?|when_i_receive)\(\s*(?:"([^"\\]*)"|'([^'\\]*)')/g;
const PROPERTIES = ['x position', 'y position', 'direction', 'costume #', 'costume name', 'size', 'volume'];
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz0123456789'];

function choicesFor(kind: string, snapshot: ProjectSnapshot, path: string): string[] {
  const owner = ownerOf(path);
  const sprite = owner?.kind === 'sprite' ? snapshot.sprites.find((s) => s.name === owner.name)?.data : undefined;
  switch (kind) {
    case 'target':
    case 'sprite':
      return snapshot.sprites.map((s) => s.name);
    case 'costume':
      return (sprite?.costumes ?? snapshot.stage.backdrops).map((c) => c.name);
    case 'animation':
      return (sprite?.animations ?? []).map((a) => a.name);
    case 'backdrop':
      return snapshot.stage.backdrops.map((c) => c.name);
    case 'sound':
      return (sprite?.sounds ?? snapshot.stage.sounds).map((s) => s.name);
    case 'key':
      return [...KEYS, ...LETTERS];
    case 'property':
      return PROPERTIES;
    case 'variable':
      return visibleDeclarations(path).map((d) => d.name);
    case 'message':
      return Object.values(currentTexts()).flatMap((t) => [...t.matchAll(MESSAGE)].map((m) => m[1] ?? m[2] ?? ''));
    default:
      return kind in CHOICES ? CHOICES[kind as keyof typeof CHOICES].options.map((o) => o.toLowerCase()) : [];
  }
}

const IDENTIFIER = /^[\p{L}_][\p{L}\p{N}_]*$/u;

interface NamePrompt {
  title: string;
  initial: string;
  // Variables and functions have to be Python names; messages can be anything.
  identifier: boolean;
  done: (name: string) => void;
}

// The script as blocks. Edits go to the Python model, which keeps one undo history for
// both views.
export default function BlocksEditor({ path }: { path: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [stale, setStale] = useState(false);
  const [opening, setOpening] = useState(false);
  const [prompt, setPrompt] = useState<NamePrompt | null>(null);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let canvas: BlocksCanvas | null = null;
    let gone = false;
    let followTimer: ReturnType<typeof setTimeout> | null = null;
    let layoutTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingLayout: CanvasLayout | null = null;

    const saveLayout = () => {
      if (layoutTimer) clearTimeout(layoutTimer);
      layoutTimer = null;
      if (!pendingLayout) return;
      const bytes = new TextEncoder().encode(`${JSON.stringify(pendingLayout, null, 2)}\n`);
      pendingLayout = null;
      // Only positions are at stake, and the next move saves again.
      window.pyrite.invoke('project:writeBytes', layoutPath(path), bytes).catch(() => undefined);
    };
    const follow = () => {
      if (followTimer) clearTimeout(followTimer);
      followTimer = null;
      canvas?.show(textOf(path));
    };
    const declare = (line: string) => replaceText(monaco, path, insertDeclaration(textOf(path), line));
    const askName = (title: string, initial: string, done: (name: string) => void, identifier = true) =>
      setPrompt({ title, initial, identifier, done });

    setChoiceSource((kind) => {
      const { snapshot } = useProjectStore.getState();
      return snapshot ? choicesFor(kind, snapshot, path) : [];
    });
    setNameRequest((kind, done) => {
      if (kind === 'message') askName('New message', 'message1', done, false);
      else
        askName('New variable', 'score', (name) => {
          done(name);
          // Declared after the block has changed, so both end up in the same script.
          setTimeout(() => declare(`${name} = 0`), 0);
        });
    });

    void readLayout(path).then((layout) => {
      if (gone) return;
      canvas = new BlocksCanvas(host, layout, {
        onText: (text) => replaceText(monaco, path, text),
        onLayout: (next) => {
          pendingLayout = next;
          layoutTimer ??= setTimeout(saveLayout, LAYOUT_SAVE_DELAY_MS);
        },
        onStale: setStale,
        onOpening: setOpening,
        globals: () => new Set(visibleDeclarations(path).map((d) => d.name)),
        names: () => {
          const all = visibleDeclarations(path);
          const named = (k: 'variable' | 'list') => all.filter((d) => d.kind === k).map((d) => d.name);
          return { variables: named('variable'), lists: named('list') };
        },
        onButton: (key) => {
          if (key === 'makeBlock') askName('New block', 'my_block', (name) => canvas?.addFunction(name));
          else if (key === 'makeList') askName('New list', 'items', (name) => declare(`${name} = []`));
          else if (key === 'makeLocal') {
            askName('New variable for this sprite', 'speed', (name) => declare(`${name}: Local[int] = 0`));
          } else askName('New variable', 'score', (name) => declare(`${name} = 0`));
        },
      });
      void canvas.open(textOf(path));
    });

    const unsubscribe = useProjectStore.subscribe((s, prev) => {
      if (s.buffers[path]?.current === prev.buffers[path]?.current) return;
      if (followTimer) clearTimeout(followTimer);
      followTimer = setTimeout(follow, FOLLOW_DELAY_MS);
    });
    // Typing that hasn't reached the blocks yet must get there before they can be edited.
    const beforeEdit = () => {
      if (followTimer) follow();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !['z', 'y'].includes(e.key.toLowerCase())) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key.toLowerCase() === 'y' || e.shiftKey) redo(monaco, path);
      else undo(monaco, path);
      follow();
    };
    const resize = new ResizeObserver(() => canvas?.resize());
    resize.observe(host);
    host.addEventListener('pointerdown', beforeEdit, true);
    host.addEventListener('keydown', onKey, true);
    return () => {
      gone = true;
      if (followTimer) clearTimeout(followTimer);
      unsubscribe();
      resize.disconnect();
      host.removeEventListener('pointerdown', beforeEdit, true);
      host.removeEventListener('keydown', onKey, true);
      canvas?.dispose();
      saveLayout();
    };
  }, [path]);

  return (
    <div className={`${styles['editor']} ${stale ? styles['stale'] : ''}`} data-testid="blocks-editor">
      {stale && (
        <p role="status" className={styles['notice']}>
          Fix the error in the Python to update the blocks.
        </p>
      )}
      {opening && (
        <p role="status" className={styles['opening']}>
          Building the blocks...
        </p>
      )}
      <div ref={container} className={styles['canvas']} />
      {prompt && (
        <NameDialog
          title={prompt.title}
          action="Create"
          initial={prompt.initial}
          check={(name) => {
            if (!name) return 'It needs a name.';
            if (prompt.identifier && !IDENTIFIER.test(name)) return 'Use letters, digits and _, with no spaces.';
            return null;
          }}
          onSubmit={prompt.done}
          onClose={() => setPrompt(null)}
        />
      )}
    </div>
  );
}
