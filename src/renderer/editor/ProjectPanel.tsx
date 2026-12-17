import { useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  AudioLines,
  Backpack,
  File as FileIcon,
  FileCode2,
  FileImage,
  FileMusic,
  Folder,
  FolderOpen,
  Image,
  ImagePlus,
  Grid3x3,
  Map as MapIcon,
  Music,
  Palette,
  Pencil,
  Plus,
  Shapes,
  Trash2,
  Upload,
} from 'lucide-react';
import { checkName, classifyFile, type ProjectSnapshot, type TargetRef } from '@shared/project';
import { Panel } from '../components/layout/Panel';
import { IconButton } from '../components/ui/Button';
import { ContextMenu, type MenuItem } from '../components/ui/ContextMenu';
import { Tree, type DropPosition, type TreeNode } from '../components/ui/Tree';
import { errorText } from '../state/errors';
import {
  addLevel,
  addSprite,
  attachFile,
  costumesOf,
  deleteFile,
  deleteSprite,
  importFiles,
  moveCostume,
  movedNextTo,
  patchCostume,
  patchSound,
  removeCostume,
  removeSound,
  renameSprite,
  reorderSprites,
  soundsOf,
  uniqueName,
  useSelection,
  usesOf,
} from '../state/model-actions';
import { usePanelStore } from '../state/panel-store';
import { sameTarget } from '../state/target';
import { hasViewer, isDirty, useProjectStore } from '../state/project-store';
import { editCostumeAsArt } from '../art/art-files';
import { NewArtDialog } from '../art/NewArtDialog';
import { SlicerDialog } from '../art/SlicerDialog';
import { NewTilemapDialog } from '../tilemap/NewTilemapDialog';
import { NewSongDialog } from '../sound/NewSongDialog';
import { BACKPACK_DRAG, PACK_DRAG, pack, unpackDropped, type Packable } from '../backpack/backpack';
import { SoundMakerDialog } from '../sound/SoundMakerDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { NameDialog } from './NameDialog';
import { NewScriptDialog } from './NewScriptDialog';
import { buildProjectTree, type NodeKind, type ProjectNode } from './project-tree';

const ICONS: Record<NodeKind, typeof FileIcon> = {
  section: Folder,
  stage: Image,
  sprite: Shapes,
  group: FolderOpen,
  script: FileCode2,
  costume: FileImage,
  sound: FileMusic,
  level: MapIcon,
  tilemap: MapIcon,
  tileset: Grid3x3,
  art: Palette,
  song: Music,
  file: FileIcon,
  library: FileCode2,
};

// What a drag inside the tree carries. Only the type can be read while dragging over a row.
const SPRITE_DRAG = 'application/x-pyrite-sprite';
const COSTUME_DRAG = 'application/x-pyrite-costume';
const FILE_DRAG = 'application/x-pyrite-file';

type OpenDialog = { kind: 'rename' | 'delete'; node: ProjectNode };

const opensInEditor = (n: ProjectNode) =>
  n.kind === 'script' ||
  n.kind === 'level' ||
  n.kind === 'tilemap' ||
  n.kind === 'tileset' ||
  n.kind === 'art' ||
  n.kind === 'song' ||
  n.kind === 'library' ||
  (n.path !== undefined && hasViewer(n.path));
const DELETABLE: NodeKind[] = ['sprite', 'sound', 'script', 'level', 'tilemap', 'tileset', 'art', 'song', 'file'];

const STAGE: TargetRef = { kind: 'stage' };

// Runs an action that may fail on disk, showing the reason in the notice bar.
function attempt(action: Promise<unknown>): void {
  action.catch((err: unknown) => useProjectStore.setState({ lastError: errorText(err) }));
}

function iconFor(node: ProjectNode) {
  const kind = node.kind === 'file' && node.path ? classifyFile(node.path) : null;
  const Icon = kind === 'image' ? FileImage : kind === 'sound' ? FileMusic : ICONS[node.kind];
  return <Icon size={14} strokeWidth={1.75} />;
}

const canRename = (n: ProjectNode) => n.kind === 'sprite' || n.kind === 'costume' || n.kind === 'sound';

function canDelete(snapshot: ProjectSnapshot, n: ProjectNode): boolean {
  if (DELETABLE.includes(n.kind)) return true;
  // Scratch needs every sprite to have a costume, and the stage a backdrop.
  return n.kind === 'costume' && !!n.target && costumesOf(snapshot, n.target).length > 1;
}

function checkRename(snapshot: ProjectSnapshot, node: ProjectNode, name: string): string | null {
  if (name === node.label) return null;
  const taken = (names: string[]) => names.some((n) => n.toLowerCase() === name.toLowerCase());
  if (node.kind === 'sprite') {
    const others = snapshot.sprites.map((s) => s.name).filter((n) => n !== node.label);
    return checkName(name, 'sprite') ?? (taken(others) ? `There is already a sprite called ${name}.` : null);
  }
  if (!name) return `The ${node.kind} needs a name.`;
  const target = node.target ?? STAGE;
  const list = node.kind === 'costume' ? costumesOf(snapshot, target) : soundsOf(snapshot, target);
  return taken(list.filter((_e, i) => i !== node.index).map((e) => e.name)) ? `That name is already used here.` : null;
}

async function rename(node: ProjectNode, name: string): Promise<void> {
  if (node.kind === 'sprite') await renameSprite(node.label, name);
  else if (node.target && node.index !== undefined) {
    (node.kind === 'costume' ? patchCostume : patchSound)(node.target, node.index, { name });
  }
}

function remove(node: ProjectNode): void {
  if (node.kind === 'sprite') attempt(deleteSprite(node.label));
  else if (node.kind === 'costume' && node.target && node.index !== undefined) removeCostume(node.target, node.index);
  else if (node.kind === 'sound' && node.target && node.index !== undefined) removeSound(node.target, node.index);
  else if (node.path) attempt(deleteFile(node.path));
}

function DeleteMessage({ snapshot, node }: { snapshot: ProjectSnapshot; node: ProjectNode }) {
  if (node.kind === 'sprite') {
    const scripts = snapshot.files.filter((f) => f.owner?.kind === 'sprite' && f.owner.name === node.label);
    return (
      <>
        Its folder{scripts.length > 0 && <> and scripts ({scripts.map((f) => f.path).join(', ')})</>} will move to the
        Recycle Bin. Files in Assets stay.
      </>
    );
  }
  if (node.kind === 'costume' || node.kind === 'sound') return <>The file itself stays in the project.</>;
  const uses = node.path ? usesOf(snapshot, node.path) : [];
  return (
    <>
      The file moves to the Recycle Bin.
      {uses.length > 0 && (
        <>
          {' '}
          {uses.map((u) => `${u.target.kind === 'stage' ? 'Stage' : u.target.name}: ${u.name}`).join(', ')} will be
          removed too.
        </>
      )}
    </>
  );
}

export function ProjectPanel() {
  const snapshot = useProjectStore((s) => s.snapshot);
  const buffers = useProjectStore((s) => s.buffers);
  const openFile = useProjectStore((s) => s.openFile);
  const target = useSelection((s) => s.target);
  const select = useSelection((s) => s.select);
  const selected = useSelection((s) => s.node);
  const adding = usePanelStore((s) => s.adding);
  const add = usePanelStore((s) => s.add);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; label: string; items: MenuItem[] } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const importTarget = useRef<TargetRef | null>(null);

  const { nodes, byId } = useMemo(() => {
    const byId = new Map<string, ProjectNode>();
    if (!snapshot) return { nodes: [], byId };

    const pickFiles = (to: TargetRef | null, accept: string) => {
      importTarget.current = to;
      if (!fileInput.current) return;
      fileInput.current.accept = accept;
      fileInput.current.click();
    };

    const menuFor = (n: ProjectNode): MenuItem[] => {
      const items: MenuItem[] = [];
      const path = n.path;
      if (path && opensInEditor(n)) {
        items.push({ label: 'Open', icon: iconFor(n), onSelect: () => void openFile(path) });
      }
      if (n.id === 'sprites') {
        items.push({
          label: 'Add sprite...',
          icon: <Plus size={14} />,
          onSelect: () => add('sprite'),
        });
      }
      if (n.kind === 'stage' || n.kind === 'sprite' || n.kind === 'group') {
        const what = n.target?.kind === 'stage' ? 'backdrop' : 'costume';
        if (n.kind !== 'group' || n.id.endsWith('/costumes'))
          items.push({
            label: `Add ${what}...`,
            icon: <ImagePlus size={14} />,
            onSelect: () => pickFiles(n.target ?? null, '.png,.svg,.jpg,.jpeg,.gif,.bmp'),
          });
        if (n.target?.kind === 'sprite' && (n.kind !== 'group' || n.id.endsWith('/costumes'))) {
          const name = n.target.name;
          items.push({
            label: 'Slice a sprite sheet...',
            icon: <Grid3x3 size={14} />,
            onSelect: () => {
              select({ kind: 'sprite', name });
              add('sheet');
            },
          });
        }
        if (n.kind !== 'group' || n.id.endsWith('/sounds'))
          items.push({
            label: 'Add sound...',
            icon: <FileMusic size={14} />,
            onSelect: () => pickFiles(n.target ?? null, '.wav,.mp3,.ogg'),
          });
        if (n.kind !== 'group' || n.id.endsWith('/sounds')) {
          const owner = n.target ?? STAGE;
          items.push({
            label: 'Make a sound effect...',
            icon: <AudioLines size={14} />,
            onSelect: () => {
              select(owner);
              add('sound');
            },
          });
        }
      }
      if (n.id === 'scripts' || n.id.endsWith('/scripts')) {
        items.push({
          label: 'New script...',
          icon: <Plus size={14} />,
          onSelect: () => add('script'),
        });
      }
      if (n.id === 'art') {
        items.push({ label: 'New pixel art...', icon: <Plus size={14} />, onSelect: () => add('art') });
      }
      if (n.kind === 'costume' && n.target && n.index !== undefined && !/\.svg$/i.test(n.path ?? '')) {
        const { target: owner, index } = n;
        items.push({
          label: 'Edit as pixel art',
          icon: <Palette size={14} />,
          onSelect: () => attempt(editCostumeAsArt(owner, index)),
        });
      }
      if (n.id === 'music') {
        items.push({ label: 'New music...', icon: <Plus size={14} />, onSelect: () => add('song') });
      }
      if (n.id === 'levels') {
        items.push({ label: 'New tilemap...', icon: <Plus size={14} />, onSelect: () => add('tilemap') });
        if (snapshot.manifest.kind === '3d' || snapshot.files.some((f) => f.kind === 'level')) {
          items.push({ label: 'New 3D level...', icon: <Plus size={14} />, onSelect: () => add('level') });
        }
      }
      if (n.id === 'assets') {
        items.push({ label: 'Import files...', icon: <Upload size={14} />, onSelect: () => pickFiles(null, '') });
      }
      const thing = packable(n);
      if (thing) {
        items.push({ label: 'Put in backpack', icon: <Backpack size={14} />, onSelect: () => void pack(thing) });
      }
      if (canRename(n)) {
        items.push({
          label: 'Rename...',
          icon: <Pencil size={14} />,
          onSelect: () => setDialog({ kind: 'rename', node: n }),
        });
      }
      if (DELETABLE.includes(n.kind) || n.kind === 'costume') {
        items.push({
          label: 'Delete...',
          icon: <Trash2 size={14} />,
          danger: true,
          disabled: !canDelete(snapshot, n),
          onSelect: () => setDialog({ kind: 'delete', node: n }),
        });
      }
      return items;
    };

    const dropMode = (n: ProjectNode) => (data: DataTransfer) => {
      if (data.types.includes(BACKPACK_DRAG)) return n.target || n.kind === 'section' ? 'into' : null;
      if (n.kind === 'sprite' && data.types.includes(SPRITE_DRAG)) return 'reorder';
      if (n.kind === 'costume' && data.types.includes(COSTUME_DRAG)) return 'reorder';
      const takesFiles = !!n.target || n.id === 'assets';
      if (takesFiles && data.types.includes('Files')) return 'into';
      return n.target && data.types.includes(FILE_DRAG) ? 'into' : null;
    };

    const onDrop = (n: ProjectNode) => (data: DataTransfer, where: DropPosition) => {
      const packed = data.getData(BACKPACK_DRAG);
      if (packed) return unpackDropped(packed, n.target ?? useSelection.getState().target);
      const sprite = data.getData(SPRITE_DRAG);
      const costume = data.getData(COSTUME_DRAG);
      const file = data.getData(FILE_DRAG);
      if (sprite && where !== 'into') {
        const shown = snapshot.sprites.map((s) => s.name).reverse();
        reorderSprites(movedNextTo(shown, sprite, n.label, where).reverse());
      } else if (costume && where !== 'into' && n.target && n.index !== undefined) {
        const from = JSON.parse(costume) as { target: TargetRef; index: number };
        if (!sameTarget(from.target, n.target)) return;
        const gap = n.index + (where === 'after' ? 1 : 0);
        moveCostume(n.target, from.index, gap > from.index ? gap - 1 : gap);
      } else if (file && n.target) attempt(attachFile(n.target, file));
      else if (data.files.length) attempt(importFiles([...data.files], n.target ?? null));
    };

    // What dragging the node into the backpack would keep.
    const packable = (n: ProjectNode): Packable | null => {
      if (n.kind === 'sprite') return { kind: 'sprite', name: n.label };
      if (n.kind === 'script' && n.path) return { kind: 'script', path: n.path };
      if ((n.kind === 'costume' || n.kind === 'sound') && n.target && n.index !== undefined)
        return { kind: n.kind, target: n.target, index: n.index };
      return null;
    };

    const onDragStart = (n: ProjectNode): TreeNode['onDragStart'] => {
      const thing = packable(n);
      const also = (data: DataTransfer) => thing && data.setData(PACK_DRAG, JSON.stringify(thing));
      if (n.kind === 'sprite')
        return (data) => {
          data.setData(SPRITE_DRAG, n.label);
          also(data);
        };
      if (n.kind === 'costume')
        return (data) => {
          data.setData(COSTUME_DRAG, JSON.stringify({ target: n.target, index: n.index }));
          also(data);
        };
      if (thing) return also;
      const path = n.path;
      if (n.kind === 'file' && path && hasViewer(path)) return (data) => data.setData(FILE_DRAG, path);
      return undefined;
    };

    const toTree = (n: ProjectNode): TreeNode => {
      byId.set(n.id, n);
      const path = n.path;
      return {
        id: n.id,
        label: n.label,
        detail: n.detail,
        icon: iconFor(n),
        dirty: path ? isDirty(buffers[path]) : false,
        onOpen: path && opensInEditor(n) ? () => void openFile(path) : undefined,
        onRename: canRename(n) ? () => setDialog({ kind: 'rename', node: n }) : undefined,
        onDelete: canDelete(snapshot, n) ? () => setDialog({ kind: 'delete', node: n }) : undefined,
        onContextMenu: (e: MouseEvent) => {
          const items = menuFor(n);
          if (!items.length) return;
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          // The menu key reports no pointer position, so fall back to the row itself.
          setMenu({ x: e.clientX || box.left + 24, y: e.clientY || box.bottom, label: n.label, items });
        },
        onDragStart: onDragStart(n),
        dropMode: dropMode(n),
        onDrop: onDrop(n),
        children: n.children?.map(toTree),
      };
    };
    return { nodes: buildProjectTree(snapshot).map(toTree), byId };
  }, [snapshot, buffers, openFile, add, select]);

  if (!snapshot) return null;

  const onSelect = (id: string) => {
    // Scripts and assets have no owner of their own, so the Inspector keeps what it had.
    select(byId.get(id)?.target ?? target, id);
  };

  const addMenu = (e: MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setMenu({
      x: box.left,
      y: box.bottom + 2,
      label: 'Add',
      items: [
        { label: 'Sprite...', icon: <Shapes size={14} />, onSelect: () => add('sprite') },
        { label: 'Script...', icon: <FileCode2 size={14} />, onSelect: () => add('script') },
        { label: 'Pixel art...', icon: <Palette size={14} />, onSelect: () => add('art') },
        { label: 'Frames from a sprite sheet...', icon: <Grid3x3 size={14} />, onSelect: () => add('sheet') },
        { label: 'Tilemap...', icon: <MapIcon size={14} />, onSelect: () => add('tilemap') },
        { label: 'Sound effect...', icon: <AudioLines size={14} />, onSelect: () => add('sound') },
        { label: 'Music...', icon: <Music size={14} />, onSelect: () => add('song') },
        ...(snapshot.manifest.kind === '3d'
          ? [{ label: '3D level...', icon: <MapIcon size={14} />, onSelect: () => add('level') }]
          : []),
        {
          label: 'Import files...',
          icon: <Upload size={14} />,
          onSelect: () => {
            importTarget.current = null;
            if (!fileInput.current) return;
            fileInput.current.accept = '';
            fileInput.current.click();
          },
        },
      ],
    });
  };

  const levelCount = snapshot.files.filter((f) => f.kind === 'level').length;
  const spriteNames = snapshot.sprites.map((s) => s.name);

  return (
    <Panel
      title="Project"
      testId="project-panel"
      actions={<IconButton label="Add to project" icon={<Plus size={14} />} aria-haspopup="menu" onClick={addMenu} />}
    >
      <div
        style={{ display: 'contents' }}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (!files.length) return;
          e.preventDefault();
          attempt(importFiles(files, target));
        }}
      >
        <Tree
          label="Project"
          nodes={nodes}
          selected={selected}
          onSelect={onSelect}
          defaultExpanded={[
            'stage',
            'sprites',
            'scripts',
            'levels',
            'art',
            'music',
            ...spriteNames.map((n) => `sprite:${n}`),
          ]}
        />
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        data-testid="import-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Cleared so picking the same file again still counts as a change.
          e.target.value = '';
          if (files.length) attempt(importFiles(files, importTarget.current));
        }}
      />
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {adding === 'script' && <NewScriptDialog onClose={() => add(null)} />}
      {adding === 'tilemap' && <NewTilemapDialog onClose={() => add(null)} />}
      {adding === 'sound' && <SoundMakerDialog target={target ?? undefined} onClose={() => add(null)} />}
      {adding === 'song' && <NewSongDialog onClose={() => add(null)} />}
      {adding === 'sheet' && (
        <SlicerDialog sprite={target?.kind === 'sprite' ? target.name : undefined} onClose={() => add(null)} />
      )}
      {adding === 'art' && (
        <NewArtDialog sprite={target?.kind === 'sprite' ? target.name : undefined} onClose={() => add(null)} />
      )}
      {adding === 'sprite' && (
        <NameDialog
          title="Add sprite"
          action="Add"
          initial={uniqueName('Sprite', spriteNames)}
          hint="Used in code, like Player.x. A costume and a script are created for it."
          check={(name) =>
            checkName(name, 'sprite') ??
            (spriteNames.some((n) => n.toLowerCase() === name.toLowerCase())
              ? `There is already a sprite called ${name}.`
              : null)
          }
          onSubmit={addSprite}
          onClose={() => add(null)}
        />
      )}
      {adding === 'level' && (
        <NameDialog
          title="New level"
          action="Create"
          initial={`Level ${levelCount + 1}`}
          hint="Levels are played in the order they are listed here."
          check={(name) => (name ? null : 'The level needs a name.')}
          onSubmit={addLevel}
          onClose={() => add(null)}
        />
      )}
      {dialog?.kind === 'rename' && (
        <NameDialog
          title={`Rename ${dialog.node.label}`}
          action="Rename"
          initial={dialog.node.label}
          hint="Code that uses the old name shows up in Problems."
          check={(name) => checkRename(snapshot, dialog.node, name)}
          onSubmit={(name) => rename(dialog.node, name)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${dialog.node.label}?`}
          action="Delete"
          onConfirm={() => remove(dialog.node)}
          onClose={() => setDialog(null)}
        >
          <DeleteMessage snapshot={snapshot} node={dialog.node} />
        </ConfirmDialog>
      )}
    </Panel>
  );
}
