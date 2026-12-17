import {
  Backpack,
  FileCode2,
  FileMusic,
  Image as ImageIcon,
  Plus,
  Shapes,
  TextCursorInput,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type DragEvent } from 'react';
import type { BackpackItem, BackpackKind } from '@shared/backpack';
import { READY_MADE, type ReadyMade } from '@shared/ready-made';
import { extensionScripts, useExtensions } from '../extensions/extensions-store';
import { IconButton } from '../components/ui/Button';
import { useSelection } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import {
  BACKPACK_DRAG,
  PACK_DRAG,
  addReadyMade,
  pack,
  removeItem,
  unpack,
  useBackpack,
  type Packable,
} from './backpack';
import styles from './Backpack.module.css';

const KIND_LABELS: Record<BackpackKind, string> = {
  code: 'Code',
  script: 'Script',
  sprite: 'Sprite',
  costume: 'Costume',
  sound: 'Sound',
};

const ICONS: Record<BackpackKind, typeof Shapes> = {
  code: TextCursorInput,
  script: FileCode2,
  sprite: Shapes,
  costume: ImageIcon,
  sound: FileMusic,
};

const sizeText = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1048576).toFixed(1)} MB`;

function Item({ item, onAdd }: { item: BackpackItem; onAdd: () => void }) {
  const Icon = ICONS[item.kind];
  const onDragStart = (e: DragEvent) => {
    e.dataTransfer.setData(BACKPACK_DRAG, item.id);
    e.dataTransfer.effectAllowed = 'copy';
  };
  return (
    <li className={styles['item']} draggable onDragStart={onDragStart} data-testid="backpack-item">
      <span className={styles['picture']}>
        {item.preview ? <img src={item.preview} alt="" /> : <Icon size={20} aria-hidden="true" />}
      </span>
      <span className={styles['text']}>
        <span className={styles['name']}>{item.name}</span>
        <span className={styles['muted']}>
          {KIND_LABELS[item.kind]}, {sizeText(item.size)}
        </span>
      </span>
      <IconButton label={`Add ${item.name}`} icon={<Plus size={14} />} onClick={onAdd} />
      <IconButton
        label={`Take ${item.name} out of the backpack`}
        icon={<Trash2 size={14} />}
        onClick={() => void removeItem(item)}
      />
    </li>
  );
}

export function BackpackView() {
  const items = useBackpack((s) => s.items);
  const loaded = useBackpack((s) => s.loaded);
  const load = useBackpack((s) => s.load);
  const message = useBackpack((s) => s.message);
  const target = useSelection((s) => s.target);
  const hasProject = useProjectStore((s) => s.snapshot !== null);
  const [over, setOver] = useState(false);
  const sprite = target?.kind === 'sprite' ? target.name : null;
  const extensions = useExtensions((s) => s.list);
  const scripts: (ReadyMade & { extension?: string })[] = [...READY_MADE, ...extensionScripts(extensions)];

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const onDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes(PACK_DRAG)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setOver(true);
  };
  const onDrop = (e: DragEvent) => {
    setOver(false);
    const data = e.dataTransfer.getData(PACK_DRAG);
    if (!data) return;
    e.preventDefault();
    void pack(JSON.parse(data) as Packable);
  };

  return (
    <div className={styles['view']} data-testid="backpack">
      <section
        className={`${styles['backpack']} ${over ? styles['over'] : ''}`}
        aria-label="Backpack"
        onDragOver={onDragOver}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <h3 className={styles['heading']}>
          <Backpack size={14} aria-hidden="true" /> Your backpack
          <span className={styles['muted']}>in every project</span>
          <span className={styles['status']} role="status">
            {message}
          </span>
        </h3>
        {items.length ? (
          <ul className={styles['items']}>
            {items.map((item) => (
              <Item key={item.id} item={item} onAdd={() => void unpack(item, target)} />
            ))}
          </ul>
        ) : (
          <p className={styles['empty']}>
            Drag sprites, scripts, costumes and sounds here from the project, or right-click one and choose Put in
            backpack. Selected code goes in from the code editor&rsquo;s right-click menu.
          </p>
        )}
      </section>
      <section className={styles['ready']} aria-label="Ready-made scripts">
        <h3 className={styles['heading']}>Ready-made scripts</h3>
        <ul className={styles['scripts']}>
          {scripts.map((r) => {
            const blocked = r.kind === 'sprite' && !sprite;
            return (
              <li key={`${r.extension ?? ''}/${r.id}`}>
                <span className={styles['text']}>
                  <span className={styles['name']}>{r.title}</span>
                  <span className={styles['about']}>{r.description}</span>
                </span>
                <IconButton
                  label={
                    r.kind === 'module'
                      ? `Add ${r.title} to the project`
                      : blocked
                        ? `Select a sprite to add ${r.title} to`
                        : `Add ${r.title} to ${sprite}`
                  }
                  icon={<Plus size={14} />}
                  disabled={!hasProject || blocked}
                  onClick={() =>
                    void addReadyMade(r, sprite).then(() =>
                      r.extension ? window.pyrite.invoke('extensions:keep', r.extension) : undefined,
                    )
                  }
                />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
