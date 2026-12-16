import { useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Cloud, List, Upload, Variable } from 'lucide-react';
import type { Declaration } from '@pyrite/compiler';
import {
  checkName,
  type RotationStyle,
  type SpriteData,
  type SpriteModel,
  type StageData,
  type TargetRef,
} from '@shared/project';
import { Panel } from '../components/layout/Panel';
import { IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { useCodeStore } from '../state/code-store';
import { errorText } from '../state/errors';
import { importList, renameSprite, reorderSprites, useSelection } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import styles from './Inspector.module.css';

const ROTATION_STYLES: { value: RotationStyle; label: string }[] = [
  { value: 'all around', label: 'All around' },
  { value: 'left-right', label: 'Left and right' },
  { value: "don't rotate", label: "Don't rotate" },
];

// Scratch directions run from -179 to 180.
const wrapDirection = (d: number) => {
  const turned = ((d % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
};

interface SectionProps {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}

function Section({ title, actions, children }: SectionProps) {
  return (
    <section className={styles['section']} aria-label={title}>
      <header className={styles['heading']}>
        <h3>{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  );
}

// The sprite's name is its folder and its name in code, so it's applied on Enter or blur
// rather than on every key.
function SpriteName({ sprite }: { sprite: SpriteModel }) {
  const sprites = useProjectStore((s) => s.snapshot?.sprites) ?? [];
  const [draft, setDraft] = useState(sprite.name);
  const [error, setError] = useState<string | null>(null);
  const name = draft.trim();
  const taken = sprites.some((s) => s.name !== sprite.name && s.name.toLowerCase() === name.toLowerCase());
  const problem = checkName(name, 'sprite') ?? (taken ? `There is already a sprite called ${name}.` : null);

  const apply = () => {
    if (problem) setDraft(sprite.name);
    else renameSprite(sprite.name, name).catch((err: unknown) => setError(errorText(err)));
  };

  return (
    <Field label="Name" error={error ?? problem}>
      {(id, describedBy) => (
        <TextInput
          id={id}
          value={draft}
          aria-describedby={describedBy}
          aria-invalid={!!problem}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setDraft(sprite.name);
          }}
        />
      )}
    </Field>
  );
}

function SpriteFields({ sprite }: { sprite: SpriteModel }) {
  const updateSprite = useProjectStore((s) => s.updateSprite);
  const sprites = useProjectStore((s) => s.snapshot?.sprites) ?? [];
  const order = sprites.map((s) => s.name);
  const layer = order.indexOf(sprite.name);
  const d = sprite.data;
  const set = (patch: Partial<SpriteData>) => updateSprite(sprite.name, patch);

  const move = (by: number) => {
    const next = order.filter((n) => n !== sprite.name);
    next.splice(layer + by, 0, sprite.name);
    reorderSprites(next);
  };

  const number = (
    label: string,
    key: 'x' | 'y' | 'size' | 'direction' | 'volume',
    limits: { min?: number; max?: number } = {},
  ) => (
    <Field label={label}>
      {(id) => (
        <NumberInput
          id={id}
          value={d[key]}
          {...limits}
          onChange={(v) => set({ [key]: key === 'direction' ? wrapDirection(v) : v })}
        />
      )}
    </Field>
  );

  return (
    <Section title="Sprite">
      <SpriteName key={sprite.name} sprite={sprite} />
      <div className={styles['pair']}>
        {number('X', 'x')}
        {number('Y', 'y')}
        {number('Size %', 'size', { min: 0 })}
        {number('Direction', 'direction')}
      </div>
      <Field label="Costume">
        {(id) => (
          <Select id={id} value={d.currentCostume} onChange={(e) => set({ currentCostume: Number(e.target.value) })}>
            {d.costumes.map((c, i) => (
              <option key={i} value={i}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Rotation style">
        {(id) => (
          <Select
            id={id}
            value={d.rotationStyle}
            onChange={(e) => set({ rotationStyle: e.target.value as RotationStyle })}
          >
            {ROTATION_STYLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className={styles['pair']}>
        {number('Volume %', 'volume', { min: 0, max: 100 })}
        <div className={styles['layer']}>
          <span className={styles['caption']}>Layer</span>
          <div className={styles['layerRow']}>
            <span className="tabular">
              {layer + 1} of {order.length}
            </span>
            <IconButton
              label="Bring forward"
              icon={<ArrowUp size={14} />}
              disabled={layer >= order.length - 1}
              onClick={() => move(1)}
            />
            <IconButton
              label="Send backward"
              icon={<ArrowDown size={14} />}
              disabled={layer <= 0}
              onClick={() => move(-1)}
            />
          </div>
        </div>
      </div>
      <div className={styles['checks']}>
        <label>
          <input type="checkbox" checked={d.visible} onChange={(e) => set({ visible: e.target.checked })} />
          Visible
        </label>
        <label>
          <input type="checkbox" checked={d.draggable} onChange={(e) => set({ draggable: e.target.checked })} />
          Draggable
        </label>
      </div>
    </Section>
  );
}

function StageFields() {
  const stage = useProjectStore((s) => s.snapshot?.stage);
  const updateModel = useProjectStore((s) => s.updateModel);
  if (!stage) return null;
  const set = (patch: Partial<StageData>) => updateModel((s) => ({ ...s, stage: { ...s.stage, ...patch } }));
  return (
    <Section title="Stage">
      <Field label="Backdrop">
        {(id) => (
          <Select
            id={id}
            value={stage.currentBackdrop}
            onChange={(e) => set({ currentBackdrop: Number(e.target.value) })}
          >
            {stage.backdrops.map((c, i) => (
              <option key={i} value={i}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Volume %">
        {(id) => <NumberInput id={id} value={stage.volume} min={0} max={100} onChange={(volume) => set({ volume })} />}
      </Field>
    </Section>
  );
}

function initialText(d: Declaration): string {
  if (d.dataPath) return d.dataPath.slice(d.dataPath.lastIndexOf('/') + 1);
  if (!Array.isArray(d.initial)) return String(d.initial);
  return `[${d.initial.join(', ')}${(d.length ?? 0) > d.initial.length ? ', ...' : ''}]`;
}

function DeclarationIcon({ declaration: d }: { declaration: Declaration }) {
  if (d.kind === 'list') return <List size={12} aria-label="list" />;
  return d.cloud ? <Cloud size={12} aria-label="cloud variable" /> : <Variable size={12} aria-label="variable" />;
}

// Variables are declared in code, so this lists them and jumps to the line that sets them.
function Declarations({ target }: { target: TargetRef }) {
  const all = useCodeStore((s) => s.declarations);
  const revealAt = useCodeStore((s) => s.revealAt);
  const input = useRef<HTMLInputElement>(null);
  const own = target.kind === 'sprite' ? all.filter((d) => d.sprite === target.name) : [];
  const groups = [
    { title: 'This sprite', items: own },
    { title: 'Global', items: all.filter((d) => d.sprite === null) },
  ].filter((g) => g.items.length);

  const addList = (file: File) =>
    importList(target, file).catch((err: unknown) =>
      useProjectStore.setState({ lastError: `Couldn't add the list: ${errorText(err)}` }),
    );

  return (
    <Section
      title="Variables"
      actions={
        <>
          <IconButton
            label="Add a list from a CSV, JSON or .npy file"
            icon={<Upload size={13} />}
            onClick={() => input.current?.click()}
          />
          <input
            ref={input}
            type="file"
            accept=".csv,.json,.npy"
            hidden
            data-testid="list-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void addList(file);
              e.target.value = '';
            }}
          />
        </>
      }
    >
      {!groups.length && (
        <p className={styles['hint']}>
          None yet. Write <code>score = 0</code> at the top of a script to make one.
        </p>
      )}
      {groups.map((g) => (
        <div key={g.title}>
          <h4 className={styles['group']}>{g.title}</h4>
          <ul className={styles['list']}>
            {g.items.map((d) => (
              <li key={d.name}>
                <button
                  type="button"
                  className={styles['row']}
                  title={`${d.file}, line ${d.line}`}
                  onClick={() => void revealAt(d.file, d.line, d.col)}
                >
                  <DeclarationIcon declaration={d} />
                  <span className={styles['name']}>{d.name}</span>
                  {d.length !== undefined && <span className={`${styles['count']} tabular`}>{d.length}</span>}
                  <span className={styles['value']}>{initialText(d)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}

export function Inspector() {
  const target = useSelection((s) => s.target);
  const sprite = useProjectStore((s) =>
    target?.kind === 'sprite' ? s.snapshot?.sprites.find((sp) => sp.name === target.name) : undefined,
  );

  return (
    <Panel title="Inspector" testId="inspector-panel" className={styles['fill']}>
      {target && (target.kind === 'stage' || sprite) ? (
        <div>
          {sprite ? <SpriteFields sprite={sprite} /> : <StageFields />}
          <Declarations target={target} />
        </div>
      ) : (
        <EmptyState message="Select a sprite to see its properties." />
      )}
    </Panel>
  );
}
