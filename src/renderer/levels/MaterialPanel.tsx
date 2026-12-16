import { Plus, Trash2 } from 'lucide-react';
import { addMaterial, patchMaterial, removeMaterial } from '@shared/levels/edit';
import { DOOR_KINDS, FLOOR_KINDS, ROCK, type Level, type Material } from '@shared/levels/format';
import { IconButton } from '../components/ui/Button';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import styles from './MapEditor.module.css';

const KIND_LABELS: Record<Material['kind'], string> = {
  none: 'Normal',
  spikes: 'Spikes',
  crusher: 'Crusher',
  secret: 'Secret',
  exit: 'Exit',
};
const DOOR_LABELS: Record<Material['door'], string> = {
  none: 'Not a door',
  normal: 'Door',
  key: 'Door that needs the key',
  boss: 'Door that needs the boss beaten',
  secret: 'Secret door',
};

const describe = (m: Material) =>
  m.door !== 'none' ? DOOR_LABELS[m.door] : m.kind !== 'none' ? KIND_LABELS[m.kind] : `Room, ${m.wall || 'no texture'}`;

interface MaterialPanelProps {
  level: Level;
  textures: string[];
  symbol: string;
  onSymbol: (symbol: string) => void;
  onChange: (level: Level, key?: string) => void;
}

function MaterialFields({ level, textures, symbol, onSymbol, onChange }: MaterialPanelProps) {
  const m = level.materials.find((x) => x.symbol === symbol);
  if (!m) return <p className={styles['hint']}>Rock is solid. Everything that isn&apos;t painted is rock.</p>;
  // Dragging a colour or typing a number is one undo step, not one for every value on the way.
  const set = (patch: Partial<Material>) =>
    onChange(patchMaterial(level, symbol, patch), `${symbol}-${Object.keys(patch).join()}`);
  const isDoor = m.door !== 'none';

  const number = (label: string, key: 'floor' | 'ceiling' | 'light', limits: { min: number; max: number }) => (
    <Field label={label}>
      {(id) => <NumberInput id={id} value={m[key]} {...limits} onChange={(v) => set({ [key]: v })} />}
    </Field>
  );
  const texture = (label: string, key: 'wall' | 'step') => (
    <Field label={label}>
      {(id) => (
        <Select id={id} value={m[key]} onChange={(e) => set({ [key]: e.target.value })}>
          <option value="">{key === 'step' ? 'Same as the wall' : 'None'}</option>
          {/* A texture that was deleted still shows, so it's clear what is wrong. */}
          {[...new Set([...textures, ...(m[key] ? [m[key]] : [])])].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
  const color = (label: string, key: 'floorColor' | 'ceilingColor') => (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          type="color"
          className={styles['color']}
          value={m[key]}
          onChange={(e) => set({ [key]: e.target.value })}
        />
      )}
    </Field>
  );

  return (
    <div className={styles['fields']}>
      <div className={styles['pair']}>
        <Field label="Symbol">
          {(id) => (
            <TextInput
              id={id}
              value={m.symbol}
              maxLength={2}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                // The newly typed letter may come before or after the old one.
                const next = e.target.value.replace(m.symbol, '').slice(0, 1);
                if (next && patchMaterial(level, symbol, { symbol: next }) !== level) {
                  onChange(patchMaterial(level, symbol, { symbol: next }));
                  onSymbol(next);
                }
              }}
            />
          )}
        </Field>
        {number('Light (0 to 5)', 'light', { min: 0, max: 5 })}
      </div>
      <Field label="Door">
        {(id) => (
          <Select id={id} value={m.door} onChange={(e) => set({ door: e.target.value as Material['door'] })}>
            {DOOR_KINDS.map((k) => (
              <option key={k} value={k}>
                {DOOR_LABELS[k]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {!isDoor && (
        <Field label="Floor kind">
          {(id) => (
            <Select id={id} value={m.kind} onChange={(e) => set({ kind: e.target.value as Material['kind'] })}>
              {FLOOR_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <div className={styles['pair']}>
        {number('Floor height', 'floor', { min: -512, max: 512 })}
        {!isDoor && number('Ceiling height', 'ceiling', { min: -512, max: 1024 })}
      </div>
      <div className={styles['pair']}>
        {texture('Wall texture', 'wall')}
        {texture('Step texture', 'step')}
      </div>
      <div className={styles['pair']}>
        {color('Floor colour', 'floorColor')}
        {color('Ceiling colour', 'ceilingColor')}
      </div>
    </div>
  );
}

export function MaterialPanel(props: MaterialPanelProps) {
  const { level, symbol, onSymbol, onChange } = props;
  const selected = level.materials.find((m) => m.symbol === symbol);
  const row = (key: string, label: string, swatch: string | null) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={key === symbol}
      className={`${styles['row']} ${key === symbol ? styles['chosen'] : ''}`}
      onClick={() => onSymbol(key)}
    >
      <span className={styles['swatch']} style={swatch ? { background: swatch } : undefined}>
        {key}
      </span>
      {label}
    </button>
  );
  return (
    <>
      <header className={styles['heading']}>
        <h3>Materials</h3>
        <IconButton
          label={selected ? 'Add a copy of this material' : 'Add a material'}
          icon={<Plus size={14} />}
          onClick={() => {
            const next = addMaterial(level, selected);
            onChange(next);
            onSymbol(next.materials.at(-1)?.symbol ?? symbol);
          }}
        />
        <IconButton
          label="Delete this material"
          icon={<Trash2 size={14} />}
          disabled={!selected}
          onClick={() => {
            onChange(removeMaterial(level, symbol));
            onSymbol(ROCK);
          }}
        />
      </header>
      <div role="radiogroup" aria-label="Materials" className={styles['rows']}>
        {row(ROCK, 'Rock', null)}
        {level.materials.map((m) => row(m.symbol, describe(m), m.floorColor))}
      </div>
      <MaterialFields key={symbol} {...props} />
    </>
  );
}
