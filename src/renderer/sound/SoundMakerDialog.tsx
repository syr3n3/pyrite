import { Dices, Music, Play, Plus, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LOOP_LIBRARY } from '@shared/audio/loops';
import {
  BASE_SFX,
  EFFECT_LIBRARY,
  SFX_KINDS,
  SFX_RANGES,
  SFX_RATE,
  WAVES,
  makeSfx,
  renderSfx,
  type SfxKind,
  type SfxParams,
} from '@shared/audio/sfx';
import { SONG_RATE, renderSong, songSeconds } from '@shared/audio/song';
import type { TargetRef } from '@shared/project';
import { peaks } from '../assets/audio';
import { Button, IconButton } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Select, TextInput } from '../components/ui/Field';
import { Segmented } from '../components/ui/Segmented';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';
import { playSamples, stopSound, usePlaying } from './player';
import { addGeneratedSound, newSongFile, targetFromKey, targetKey, targetName, targetsOf } from './sound-files';
import styles from './SoundMaker.module.css';

type Slider = Exclude<keyof SfxParams, 'wave'>;

const GROUPS: { title: string; sliders: { key: Slider; label: string; unit: string }[] }[] = [
  {
    title: 'Pitch',
    sliders: [
      { key: 'frequency', label: 'Start', unit: 'Hz' },
      { key: 'slide', label: 'Slide', unit: 'semitones a second' },
      { key: 'jump', label: 'Jump', unit: 'semitones' },
      { key: 'jumpAt', label: 'Jump after', unit: 's' },
    ],
  },
  {
    title: 'Wobble',
    sliders: [
      { key: 'vibratoDepth', label: 'Depth', unit: 'semitones' },
      { key: 'vibratoSpeed', label: 'Speed', unit: 'a second' },
    ],
  },
  {
    title: 'Volume over time',
    sliders: [
      { key: 'attack', label: 'Attack', unit: 's' },
      { key: 'sustain', label: 'Hold', unit: 's' },
      { key: 'decay', label: 'Fade', unit: 's' },
      { key: 'punch', label: 'Punch', unit: '' },
    ],
  },
  {
    title: 'Tone',
    sliders: [
      { key: 'duty', label: 'Square width', unit: '' },
      { key: 'noise', label: 'Noise', unit: '' },
      { key: 'volume', label: 'Volume', unit: '' },
    ],
  },
];

const KIND_LABELS: Record<SfxKind, string> = {
  jump: 'Jump',
  coin: 'Coin',
  hit: 'Hit',
  explosion: 'Explosion',
  laser: 'Laser',
  'power-up': 'Power-up',
  blip: 'Blip',
  random: 'Random',
};

const round = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100);

function Waveform({ data, testId }: { data: Float32Array; testId?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const width = c.clientWidth * devicePixelRatio;
    const height = c.clientHeight * devicePixelRatio;
    c.width = width;
    c.height = height;
    const buckets = peaks(data, Math.max(1, Math.floor(width / 2)));
    ctx.fillStyle = getComputedStyle(c).getPropertyValue('--color-accent').trim() || '#e8a23a';
    buckets.forEach((p, i) => {
      const h = Math.max(1, p * height * 0.9);
      ctx.fillRect(i * 2, (height - h) / 2, 1.5, h);
    });
  }, [data]);
  return <canvas ref={canvas} className={styles['wave']} data-testid={testId} aria-hidden="true" />;
}

// Where sounds go: the sprite or stage the dialog was opened for, or else the first sprite.
function useTarget(start?: TargetRef): [TargetRef[], string, (key: string) => void] {
  const snapshot = useProjectStore((s) => s.snapshot);
  const targets = snapshot ? targetsOf(snapshot) : [];
  const [key, setKey] = useState(() => {
    if (start) return targetKey(start);
    const sprite = snapshot?.sprites[0];
    return sprite ? targetKey({ kind: 'sprite', name: sprite.name }) : 'stage';
  });
  return [targets, key, setKey];
}

export function SoundMakerDialog({ target, onClose }: { target?: TargetRef; onClose: () => void }) {
  const [tab, setTab] = useState<'make' | 'library'>('make');
  const [params, setParams] = useState<SfxParams>(() => makeSfx('jump'));
  const [kind, setKind] = useState<SfxKind>('jump');
  const [name, setName] = useState('jump');
  const [targets, to, setChosen] = useTarget(target);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const playing = usePlaying();
  const sound = useMemo(() => renderSfx(params), [params]);

  const play = (data: Float32Array, rate: number) => playSamples(data, rate);

  const pick = (k: SfxKind) => {
    const next = makeSfx(k);
    setKind(k);
    setParams(next);
    setName(k === 'random' ? 'sound' : k);
    play(renderSfx(next), SFX_RATE);
  };

  const change = (patch: Partial<SfxParams>) => setParams({ ...params, ...patch });

  const add = async (label: string, data: Float32Array, rate: number) => {
    setError(null);
    try {
      const target = targetFromKey(to);
      const added = await addGeneratedSound(label, data, rate, target);
      setStatus(`Added ${added} to ${targetName(target)}.`);
    } catch (err) {
      setError(`Couldn't add the sound: ${errorText(err)}`);
    }
  };

  return (
    <Dialog
      title="Sounds"
      wide
      onClose={onClose}
      testId="sound-maker"
      footer={
        <>
          <span className={styles['status']} role="status">
            {error ?? status}
          </span>
          <label className={styles['to']}>
            <span>Add to</span>
            <Select aria-label="Add sounds to" value={to} onChange={(e) => setChosen(e.target.value)}>
              {targets.map((t) => (
                <option key={targetKey(t)} value={targetKey(t)}>
                  {targetName(t)}
                </option>
              ))}
            </Select>
          </label>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <Segmented
        label="Sounds"
        value={tab}
        options={[
          { value: 'make', label: 'Make an effect' },
          { value: 'library', label: 'Library' },
        ]}
        onChange={setTab}
      />

      {tab === 'make' ? (
        <div className={styles['maker']}>
          <div className={styles['presets']} role="radiogroup" aria-label="Kind of sound">
            {SFX_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                className={styles['preset']}
                onClick={() => pick(k)}
              >
                {k === 'random' && <Dices size={14} />}
                {KIND_LABELS[k]}
              </button>
            ))}
          </div>
          <div className={styles['preview']}>
            <IconButton
              label={playing ? 'Stop' : 'Play'}
              icon={playing ? <Square size={16} /> : <Play size={16} />}
              onClick={() => (playing ? stopSound() : play(sound, SFX_RATE))}
            />
            <Waveform data={sound} testId="effect-wave" />
            <span className={`${styles['muted']} tabular`}>{(sound.length / SFX_RATE).toFixed(2)} s</span>
          </div>
          <div className={styles['wave-row']}>
            <span className={styles['label']}>Wave</span>
            <Segmented
              label="Wave"
              value={params.wave}
              options={WAVES.map((w) => ({ value: w, label: w[0]?.toUpperCase() + w.slice(1) }))}
              onChange={(wave) => change({ wave })}
            />
          </div>
          <div className={styles['groups']}>
            {GROUPS.map((g) => (
              <fieldset key={g.title} className={styles['group']}>
                <legend>{g.title}</legend>
                {g.sliders.map((s) => {
                  const [low, high] = SFX_RANGES[s.key];
                  return (
                    <label key={s.key} className={styles['slider']}>
                      <span>{s.label}</span>
                      <input
                        type="range"
                        min={low}
                        max={high}
                        step={(high - low) / 200}
                        value={params[s.key]}
                        onChange={(e) => change({ [s.key]: Number(e.target.value) })}
                        onPointerUp={() => play(renderSfx(params), SFX_RATE)}
                      />
                      <span className={`${styles['value']} tabular`}>
                        {round(params[s.key])}
                        {s.unit && s.unit.length < 4 ? ` ${s.unit}` : ''}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
          <div className={styles['finish']}>
            <TextInput aria-label="Sound name" value={name} onChange={(e) => setName(e.target.value)} />
            <Button onClick={() => setParams({ ...BASE_SFX })}>Start again</Button>
            <Button
              variant="primary"
              icon={<Plus size={14} />}
              disabled={!name.trim()}
              onClick={() => void add(name.trim(), sound, SFX_RATE)}
            >
              Add to {targetName(targetFromKey(to))}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles['library']}>
          <h3 className={styles['heading']}>Effects</h3>
          <ul className={styles['effects']}>
            {EFFECT_LIBRARY.map((e) => (
              <li key={e.name}>
                <IconButton
                  label={`Play ${e.name}`}
                  icon={<Play size={13} />}
                  onClick={() => play(renderSfx(e.params), SFX_RATE)}
                />
                <span>{e.name}</span>
                <IconButton
                  label={`Add ${e.name}`}
                  icon={<Plus size={13} />}
                  onClick={() => void add(e.name, renderSfx(e.params), SFX_RATE)}
                />
              </li>
            ))}
          </ul>
          <h3 className={styles['heading']}>Music loops</h3>
          <ul className={styles['loops']}>
            {LOOP_LIBRARY.map((l) => (
              <li key={l.name}>
                <IconButton
                  label={`Play ${l.name}`}
                  icon={<Play size={13} />}
                  onClick={() => playSamples(renderSong(l.song, SONG_RATE), SONG_RATE, true)}
                />
                <span>
                  {l.name}
                  <span className={styles['muted']}>
                    {' '}
                    {l.song.tempo} bpm, {Math.round(songSeconds(l.song))} s
                  </span>
                </span>
                <IconButton
                  label={`Add ${l.name}`}
                  icon={<Plus size={13} />}
                  onClick={() => void add(l.name, renderSong(l.song, SONG_RATE), SONG_RATE)}
                />
                <IconButton
                  label={`Open ${l.name} in the music editor`}
                  icon={<Music size={13} />}
                  onClick={() => {
                    stopSound();
                    void newSongFile(l.name, l.song).then(onClose, (err: unknown) => setError(errorText(err)));
                  }}
                />
              </li>
            ))}
          </ul>
          <p className={styles['muted']}>
            Every sound here is made by Pyrite and free to use for anything, with no need to give credit (CC0).
          </p>
        </div>
      )}
    </Dialog>
  );
}
