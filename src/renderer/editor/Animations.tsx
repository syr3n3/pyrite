import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Play, Plus, Trash2, X } from 'lucide-react';
import {
  ANIMATION_MODES,
  MAX_ANIMATION_FPS,
  type AnimationEntry,
  type AnimationMode,
  type CostumeEntry,
  type SpriteModel,
} from '@shared/project';
import { useAsset } from '../assets/use-asset';
import { Button, IconButton } from '../components/ui/Button';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { setAnimations, uniqueName } from '../state/model-actions';
import styles from './Animations.module.css';
import { Section } from './InspectorSection';

const MODE_LABELS: Record<AnimationMode, string> = {
  loop: 'Loop',
  once: 'Play once',
  'ping-pong': 'Back and forth',
  manual: 'Manual',
};

const MODE_HINTS: Record<AnimationMode, string> = {
  loop: 'Goes back to the first frame after the last.',
  once: 'Stops on the last frame. Then animation_finished() is True and @when_animation_finished runs.',
  'ping-pong': 'Plays forwards, then backwards, then forwards again.',
  manual: 'Changes frame only when a script calls set_animation_frame().',
};

// The frame shown after `tick` steps, the same way the compiled game counts them.
export function frameAt(mode: AnimationMode, length: number, tick: number): number {
  if (length <= 1) return 0;
  if (mode === 'manual') return 0;
  if (mode === 'once') return Math.min(tick, length - 1);
  if (mode === 'loop') return tick % length;
  const turn = tick % (length * 2 - 2);
  return turn >= length ? length * 2 - 2 - turn : turn;
}

export function checkAnimationName(name: string, others: string[]): string | null {
  if (!name) return 'Give the animation a name.';
  if (/["\\]/.test(name)) return 'Names can\'t contain " or \\.';
  if (others.some((o) => o.toLowerCase() === name.toLowerCase()))
    return `There is already an animation called ${name}.`;
  return null;
}

function CostumePicture({ costume, className }: { costume: CostumeEntry | undefined; className?: string }) {
  const { url } = useAsset(costume?.file ?? '');
  if (!costume || !url) return <span className={className} />;
  return <img src={url} alt={costume.name} draggable={false} className={className} />;
}

// Plays the animation as the game would. "Play once" ones start again from the button.
// Given a new key when the animation changes, so it starts again from the first frame.
function Preview({ animation, costumes }: { animation: AnimationEntry; costumes: CostumeEntry[] }) {
  const [tick, setTick] = useState(0);
  const { mode, fps, frames } = animation;
  useEffect(() => {
    if (mode === 'manual' || frames.length < 2) return;
    const timer = setInterval(() => setTick((t) => t + 1), 1000 / fps);
    return () => clearInterval(timer);
  }, [mode, fps, frames.length]);
  const shown = frameAt(mode, frames.length, tick);
  const costume = costumes.find((c) => c.name === frames[shown]);
  return (
    <div className={styles['preview']} data-testid="animation-preview">
      <CostumePicture costume={costume} className={styles['previewImage']} />
      <span className={`${styles['previewFrame']} tabular`}>
        {frames.length ? `${shown + 1}/${frames.length}` : 'No frames'}
      </span>
      {mode === 'once' && (
        <IconButton
          className={styles['replay']}
          label="Play again"
          icon={<Play size={12} />}
          onClick={() => setTick(0)}
        />
      )}
    </div>
  );
}

interface EditorProps {
  animation: AnimationEntry;
  others: string[];
  costumes: CostumeEntry[];
  onChange: (next: AnimationEntry) => void;
  onDelete: () => void;
}

function AnimationEditor({ animation, others, costumes, onChange, onDelete }: EditorProps) {
  const [draft, setDraft] = useState(animation.name);
  const name = draft.trim();
  const problem = checkAnimationName(name, others);
  const set = (patch: Partial<AnimationEntry>) => onChange({ ...animation, ...patch });
  const frames = animation.frames;
  const moveFrame = (from: number, to: number) => {
    const next = [...frames];
    const [moved] = next.splice(from, 1);
    if (moved !== undefined) next.splice(to, 0, moved);
    set({ frames: next });
  };

  return (
    <div className={styles['editor']}>
      <div className={styles['top']}>
        <Preview
          key={`${animation.mode} ${animation.fps} ${frames.join(' ')}`}
          animation={animation}
          costumes={costumes}
        />
        <div className={styles['fields']}>
          <Field label="Animation name" error={problem}>
            {(id, describedBy) => (
              <TextInput
                id={id}
                value={draft}
                aria-describedby={describedBy}
                aria-invalid={!!problem}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => (problem ? setDraft(animation.name) : set({ name }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') setDraft(animation.name);
                }}
              />
            )}
          </Field>
          <Field label="Frames per second">
            {(id) => (
              <NumberInput
                id={id}
                value={animation.fps}
                min={1}
                max={MAX_ANIMATION_FPS}
                onChange={(fps) => set({ fps })}
              />
            )}
          </Field>
        </div>
      </div>
      <Field label="Plays" hint={MODE_HINTS[animation.mode]}>
        {(id, describedBy) => (
          <Select
            id={id}
            value={animation.mode}
            aria-describedby={describedBy}
            onChange={(e) => set({ mode: e.target.value as AnimationMode })}
          >
            {ANIMATION_MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_LABELS[m]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div>
        <span className={styles['caption']}>Frames</span>
        <ol className={styles['frames']} aria-label="Frames">
          {frames.map((f, i) => (
            <li key={`${i}-${f}`} className={styles['frame']} title={f}>
              <CostumePicture costume={costumes.find((c) => c.name === f)} className={styles['frameImage']} />
              <span className={`${styles['frameNumber']} tabular`}>{i + 1}</span>
              <div className={styles['frameTools']}>
                <IconButton
                  label={`Move frame ${i + 1} earlier`}
                  icon={<ChevronLeft size={12} />}
                  disabled={i === 0}
                  onClick={() => moveFrame(i, i - 1)}
                />
                <IconButton
                  label={`Remove frame ${i + 1}`}
                  icon={<X size={12} />}
                  onClick={() => set({ frames: frames.filter((_f, j) => j !== i) })}
                />
                <IconButton
                  label={`Move frame ${i + 1} later`}
                  icon={<ChevronRight size={12} />}
                  disabled={i === frames.length - 1}
                  onClick={() => moveFrame(i, i + 1)}
                />
              </div>
            </li>
          ))}
        </ol>
        <Select
          aria-label="Add a frame"
          value=""
          className={styles['addFrame']}
          onChange={(e) => {
            if (e.target.value) set({ frames: [...frames, e.target.value] });
          }}
        >
          <option value="">Add a frame...</option>
          {costumes.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <div className={styles['actions']}>
        <Button size="sm" onClick={() => set({ frames: costumes.map((c) => c.name) })}>
          Use every costume
        </Button>
        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </div>
  );
}

// The sprite's animations: named runs of costumes that play_animation() plays.
export function Animations({ sprite }: { sprite: SpriteModel }) {
  const list = sprite.data.animations ?? [];
  const costumes = sprite.data.costumes;
  const [open, setOpen] = useState<string | null>(null);
  const save = (next: AnimationEntry[]) => setAnimations(sprite.name, next);

  const add = () => {
    const name = uniqueName(
      list.length ? 'animation' : 'idle',
      list.map((a) => a.name),
    );
    save([...list, { name, frames: costumes.slice(0, 1).map((c) => c.name), fps: 8, mode: 'loop' }]);
    setOpen(name);
  };

  return (
    <Section
      title="Animations"
      actions={<IconButton label="Add an animation" icon={<Plus size={13} />} onClick={add} />}
    >
      {!list.length && (
        <p className={styles['hint']}>
          None yet. Add one, then play it with <code>play_animation(&quot;idle&quot;)</code>.
        </p>
      )}
      <ul className={styles['list']}>
        {list.map((a, i) => {
          const expanded = open === a.name;
          return (
            <li key={a.name} className={expanded ? styles['open'] : undefined}>
              <button
                type="button"
                className={styles['row']}
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : a.name)}
              >
                <ChevronDown size={12} className={styles['chevron']} />
                <span className={styles['name']}>{a.name}</span>
                <span className={`${styles['summary']} tabular`}>
                  {a.frames.length} {a.frames.length === 1 ? 'frame' : 'frames'}, {MODE_LABELS[a.mode].toLowerCase()}
                </span>
              </button>
              {expanded && (
                <AnimationEditor
                  key={a.name}
                  animation={a}
                  others={list.filter((_o, j) => j !== i).map((o) => o.name)}
                  costumes={costumes}
                  onChange={(next) => {
                    save(list.map((o, j) => (j === i ? next : o)));
                    if (next.name !== a.name) setOpen(next.name);
                  }}
                  onDelete={() => {
                    save(list.filter((_o, j) => j !== i));
                    setOpen(null);
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
