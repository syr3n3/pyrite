import { Play, Plus, Redo2, Repeat, Square, Trash2, Undo2, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  DRUMS,
  INSTRUMENTS,
  MAX_BARS,
  MAX_TRACKS,
  SONG_RATE,
  STEPS_PER_BAR,
  STEPS_PER_BEAT,
  formatSong,
  parseSong,
  renderSong,
  songSeconds,
  type Instrument,
  type Note,
  type Song,
  type Track,
} from '@shared/audio/song';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';
import { useDocument } from '../state/use-document';
import { playSamples, playingAt, stopSound, usePlaying } from './player';
import { addSongTo, targetFromKey, targetKey, targetName, targetsOf } from './sound-files';
import styles from './SongEditor.module.css';

const LOWEST = 36;
const HIGHEST = 96;
const ROW = 12;
const DRUM_ROW = 26;
const STEP = 18;
const TRACK_COLOURS = ['#e8a23a', '#4aa3df', '#3fb68b', '#e5534b', '#9b7bd4', '#d4a35b', '#3fb6b0', '#d76ba8'];
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteName = (pitch: number) => `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);

const LENGTHS = [
  { steps: 1, label: '1/16' },
  { steps: 2, label: '1/8' },
  { steps: 4, label: '1/4' },
  { steps: 8, label: '1/2' },
  { steps: 16, label: 'Whole bar' },
];

const INSTRUMENT_NAMES: Record<Instrument, string> = {
  piano: 'Piano',
  organ: 'Organ',
  square: 'Square lead',
  saw: 'Saw lead',
  bass: 'Bass',
  strings: 'Strings',
  pluck: 'Pluck',
  bell: 'Bell',
  flute: 'Flute',
  chip: 'Chip',
  drums: 'Drum kit',
};

type Drag =
  | { kind: 'draw'; note: Note }
  | { kind: 'move'; index: number; note: Note; grab: number }
  | { kind: 'drum'; on: boolean; seen: Set<string> };

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLInputElement ||
  e.target instanceof HTMLSelectElement ||
  e.target instanceof HTMLTextAreaElement;

function drawRoll(canvas: HTMLCanvasElement, song: Song, track: number, notes: Note[]) {
  const ctx = canvas.getContext('2d');
  const current = song.tracks[track];
  if (!ctx || !current) return;
  const drums = current.instrument === 'drums';
  const rows = drums ? DRUMS.length : HIGHEST - LOWEST + 1;
  const height = drums ? DRUM_ROW : ROW;
  const steps = song.bars * STEPS_PER_BAR;
  canvas.width = steps * STEP;
  canvas.height = rows * height;
  const style = getComputedStyle(canvas);
  const colour = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  ctx.fillStyle = colour('--color-code-bg', '#1b1b1f');
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!drums) {
    ctx.fillStyle = colour('--color-bg-panel', '#232328');
    for (let p = LOWEST; p <= HIGHEST; p++) if (isBlack(p)) ctx.fillRect(0, (HIGHEST - p) * ROW, canvas.width, ROW);
  }
  const line = colour('--color-border', '#333');
  const strong = colour('--color-border-strong', '#555');
  for (let s = 0; s <= steps; s++) {
    ctx.fillStyle = s % STEPS_PER_BAR === 0 ? strong : s % STEPS_PER_BEAT === 0 ? line : 'transparent';
    if (s % STEPS_PER_BEAT === 0) ctx.fillRect(s * STEP, 0, 1, canvas.height);
  }
  ctx.fillStyle = line;
  for (let r = 0; r <= rows; r++) {
    if (drums || (HIGHEST - r + 1) % 12 === 0) ctx.fillRect(0, r * height, canvas.width, 1);
  }

  const box = (n: Note) => {
    const row = drums ? n[2] : HIGHEST - n[2];
    return [n[0] * STEP + 1, row * height + 1, n[1] * STEP - 2, height - 2] as const;
  };
  // The other melody tracks show faintly, to write against.
  if (!drums) {
    song.tracks.forEach((t, i) => {
      if (i === track || t.instrument === 'drums') return;
      ctx.fillStyle = TRACK_COLOURS[i % TRACK_COLOURS.length] as string;
      ctx.globalAlpha = 0.18;
      for (const n of t.notes) if (n[2] >= LOWEST && n[2] <= HIGHEST) ctx.fillRect(...box(n));
    });
    ctx.globalAlpha = 1;
  }
  const own = TRACK_COLOURS[track % TRACK_COLOURS.length] as string;
  for (const n of notes) {
    if (!drums && (n[2] < LOWEST || n[2] > HIGHEST)) continue;
    const [x, y, w, h] = box(n);
    ctx.fillStyle = own;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.fillStyle = 'rgb(0 0 0 / 25%)';
    ctx.fillRect(x + w - 3, y + 2, 2, h - 4);
  }
}

export function SongEditor({ path, text }: { path: string; text: string }) {
  const { doc: song, error, change, undo, redo, canUndo, canRedo } = useDocument(path, text, parseSong, formatSong);
  const snapshot = useProjectStore((s) => s.snapshot);
  const [track, setTrack] = useState(0);
  const [length, setLength] = useState(2);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draft, setDraft] = useState<Note[] | null>(null);
  const [to, setTo] = useState(() => {
    const sprite = snapshot?.sprites[0];
    return sprite ? targetKey({ kind: 'sprite', name: sprite.name }) : 'stage';
  });
  const [status, setStatus] = useState<string | null>(null);
  const playing = usePlaying();
  const canvas = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLDivElement>(null);

  const current = song?.tracks[Math.min(track, (song?.tracks.length ?? 1) - 1)];
  const index = song ? Math.min(track, song.tracks.length - 1) : 0;
  const notes = draft ?? current?.notes ?? [];

  useEffect(() => {
    if (canvas.current && song) drawRoll(canvas.current, song, index, notes);
  });

  // The playhead follows the sound while it plays.
  useEffect(() => {
    if (!playing || !song) return;
    let frame = 0;
    const seconds = songSeconds(song);
    const steps = song.bars * STEPS_PER_BAR;
    const move = () => {
      const at = playingAt();
      if (playhead.current && at !== null) {
        playhead.current.style.transform = `translateX(${(Math.min(at, seconds) / seconds) * steps * STEP}px)`;
      }
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [playing, song]);

  if (!song || !current) return <EmptyState message={`This song can't be opened. ${error ?? ''}`} />;

  const drums = current.instrument === 'drums';
  const steps = song.bars * STEPS_PER_BAR;
  const setTrackPatch = (patch: Partial<Track>) =>
    change({ ...song, tracks: song.tracks.map((t, i) => (i === index ? { ...t, ...patch } : t)) });
  const setNotes = (next: Note[]) => setTrackPatch({ notes: next });

  const preview = (note: Note) => {
    const one: Song = { ...song, loop: false, tracks: [{ ...current, muted: false, notes: [[0, note[1], note[2]]] }] };
    playSamples(renderSong(one, SONG_RATE).subarray(0, Math.round(SONG_RATE * 0.6)), SONG_RATE);
  };

  const cellAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const step = Math.max(0, Math.min(steps - 1, Math.floor((e.clientX - rect.left) / STEP)));
    const row = Math.floor((e.clientY - rect.top) / (drums ? DRUM_ROW : ROW));
    const pitch = drums
      ? Math.max(0, Math.min(DRUMS.length - 1, row))
      : Math.max(LOWEST, Math.min(HIGHEST, HIGHEST - row));
    return { step, pitch };
  };

  const noteAt = (step: number, pitch: number) =>
    current.notes.findIndex((n) => n[2] === pitch && step >= n[0] && step < n[0] + n[1]);

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const { step, pitch } = cellAt(e);
    const found = noteAt(step, pitch);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (drums) {
      const on = found < 0;
      const next = on ? [...current.notes, [step, 1, pitch] as Note] : current.notes.filter((_n, i) => i !== found);
      if (on) preview([0, 1, pitch]);
      setDraft(next);
      setDrag({ kind: 'drum', on, seen: new Set([`${step}:${pitch}`]) });
      return;
    }
    if (e.button === 2) {
      if (found >= 0) setNotes(current.notes.filter((_n, i) => i !== found));
      return;
    }
    if (found >= 0) {
      const note = current.notes[found] as Note;
      setDrag({ kind: 'move', index: found, note, grab: step - note[0] });
      setDraft(current.notes);
      return;
    }
    const note: Note = [step, Math.min(length, steps - step), pitch];
    preview(note);
    setDrag({ kind: 'draw', note });
    setDraft([...current.notes, note]);
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag) return;
    const { step, pitch } = cellAt(e);
    if (drag.kind === 'drum') {
      const key = `${step}:${pitch}`;
      if (drag.seen.has(key)) return;
      drag.seen.add(key);
      const base = draft ?? current.notes;
      const at = base.findIndex((n) => n[0] === step && n[2] === pitch);
      if (drag.on && at < 0) setDraft([...base, [step, 1, pitch]]);
      if (!drag.on && at >= 0) setDraft(base.filter((_n, i) => i !== at));
    } else if (drag.kind === 'draw') {
      // Staying on the first step keeps the chosen length; dragging along sets a new one.
      const held = step === drag.note[0] ? drag.note[1] : Math.max(1, step - drag.note[0] + 1);
      const grown: Note = [drag.note[0], held, drag.note[2]];
      setDraft([...current.notes, grown]);
    } else {
      const start = Math.max(0, Math.min(steps - drag.note[1], step - drag.grab));
      const moved: Note = [start, drag.note[1], pitch];
      setDraft(current.notes.map((n, i) => (i === drag.index ? moved : n)));
    }
  };

  const onUp = () => {
    if (draft) setNotes(draft);
    if (drag?.kind === 'draw' && draft) setLength((draft.at(-1) as Note)[1]);
    setDraft(null);
    setDrag(null);
  };

  const togglePlay = () => (playing ? stopSound() : playSamples(renderSong(song, SONG_RATE), SONG_RATE, song.loop));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey && key === 'z') return (e.preventDefault(), e.shiftKey ? redo() : undo());
    if (e.ctrlKey && key === 'y') return (e.preventDefault(), redo());
    if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    }
  };

  const addTrack = (instrument: Instrument) => {
    const name = instrument === 'drums' ? 'Drums' : INSTRUMENT_NAMES[instrument];
    change({ ...song, tracks: [...song.tracks, { name, instrument, volume: 0.8, muted: false, notes: [] }] });
    setTrack(song.tracks.length);
  };

  const targets = snapshot ? targetsOf(snapshot) : [];

  return (
    <div className={styles['editor']} data-testid="song-editor" onKeyDown={onKeyDown} tabIndex={-1}>
      <div className={styles['toolbar']} role="toolbar" aria-label="Song">
        <IconButton
          label={playing ? 'Stop (Space)' : 'Play (Space)'}
          icon={playing ? <Square size={15} /> : <Play size={15} />}
          onClick={togglePlay}
        />
        <IconButton
          label="Loop"
          icon={<Repeat size={15} />}
          active={song.loop}
          onClick={() => change({ ...song, loop: !song.loop })}
        />
        <span className={styles['divider']} />
        <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={undo} />
        <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={redo} />
        <span className={styles['divider']} />
        <span className={styles['caption']}>Tempo</span>
        <NumberInput
          aria-label="Tempo in beats a minute"
          className={styles['number']}
          min={40}
          max={300}
          value={song.tempo}
          onChange={(tempo) => change({ ...song, tempo: Math.round(tempo) })}
        />
        <span className={styles['caption']}>Bars</span>
        <NumberInput
          aria-label="Bars"
          className={styles['number']}
          min={1}
          max={MAX_BARS}
          value={song.bars}
          onChange={(v) => {
            const bars = Math.round(v);
            const end = bars * STEPS_PER_BAR;
            change({
              ...song,
              bars,
              tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.filter((n) => n[0] < end) })),
            });
          }}
        />
        {!drums && (
          <>
            <span className={styles['caption']}>New notes</span>
            <Select
              aria-label="Length of new notes"
              className={styles['small']}
              value={length}
              onChange={(e) => setLength(Number(e.target.value))}
            >
              {LENGTHS.map((l) => (
                <option key={l.steps} value={l.steps}>
                  {l.label}
                </option>
              ))}
            </Select>
          </>
        )}
        <span className={`${styles['caption']} tabular`}>{songSeconds(song).toFixed(1)} s</span>
        <span className={styles['spacer']} />
        <Select
          aria-label="Add the song to"
          className={styles['small']}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        >
          {targets.map((t) => (
            <option key={targetKey(t)} value={targetKey(t)}>
              {targetName(t)}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          icon={<Plus size={13} />}
          onClick={() => {
            const target = targetFromKey(to);
            addSongTo(path, song, target).then(
              (name) =>
                setStatus(
                  `${targetName(target)} can play it with start_sound("${name}"). To loop it, use play_sound_until_done in a forever loop.`,
                ),
              (err: unknown) => setStatus(`Couldn't add the song: ${errorText(err)}`),
            );
          }}
        >
          Add as a sound
        </Button>
      </div>

      <div className={styles['columns']}>
        <aside className={styles['tracks']}>
          <ul aria-label="Tracks">
            {song.tracks.map((t, i) => (
              <li key={i} className={i === index ? styles['active'] : ''}>
                <span className={styles['dot']} style={{ background: TRACK_COLOURS[i % TRACK_COLOURS.length] }} />
                <button
                  type="button"
                  className={styles['trackName']}
                  aria-pressed={i === index}
                  onClick={() => setTrack(i)}
                >
                  {t.name}
                  <span className={styles['muted']}> {INSTRUMENT_NAMES[t.instrument]}</span>
                </button>
                <IconButton
                  label={t.muted ? `Unmute ${t.name}` : `Mute ${t.name}`}
                  icon={t.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  active={t.muted}
                  onClick={() =>
                    change({ ...song, tracks: song.tracks.map((x, j) => (j === i ? { ...x, muted: !x.muted } : x)) })
                  }
                />
              </li>
            ))}
          </ul>
          <div className={styles['addTracks']}>
            <Button
              size="sm"
              icon={<Plus size={13} />}
              disabled={song.tracks.length >= MAX_TRACKS}
              onClick={() => addTrack('piano')}
            >
              Add a track
            </Button>
            <Button
              size="sm"
              icon={<Plus size={13} />}
              disabled={song.tracks.length >= MAX_TRACKS}
              onClick={() => addTrack('drums')}
            >
              Add drums
            </Button>
          </div>
          <div className={styles['trackFields']}>
            <label className={styles['field']}>
              <span>Name</span>
              <TextInput value={current.name} onChange={(e) => setTrackPatch({ name: e.target.value })} />
            </label>
            <label className={styles['field']}>
              <span>Instrument</span>
              <Select
                aria-label="Instrument"
                value={current.instrument}
                onChange={(e) => {
                  const instrument = e.target.value as Instrument;
                  // Drums and notes don't mean the same thing, so switching between them starts empty.
                  const kept = (instrument === 'drums') === drums ? current.notes : [];
                  setTrackPatch({ instrument, notes: kept });
                }}
              >
                {[...INSTRUMENTS, 'drums' as const].map((i) => (
                  <option key={i} value={i}>
                    {INSTRUMENT_NAMES[i]}
                  </option>
                ))}
              </Select>
            </label>
            <label className={styles['field']}>
              <span>Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={current.volume}
                onChange={(e) => setTrackPatch({ volume: Number(e.target.value) })}
              />
            </label>
            <Button
              size="sm"
              icon={<Trash2 size={13} />}
              disabled={song.tracks.length < 2}
              onClick={() => {
                change({ ...song, tracks: song.tracks.filter((_t, i) => i !== index) });
                setTrack(Math.max(0, index - 1));
              }}
            >
              Delete the track
            </Button>
          </div>
        </aside>

        <div className={styles['roll']} role="region" aria-label="Notes" tabIndex={0}>
          <div className={styles['keys']} aria-hidden="true">
            {drums
              ? DRUMS.map((d) => (
                  <div key={d} className={styles['drumKey']} style={{ height: DRUM_ROW }}>
                    {d}
                  </div>
                ))
              : Array.from({ length: HIGHEST - LOWEST + 1 }, (_v, i) => HIGHEST - i).map((p) => (
                  <div
                    key={p}
                    className={`${styles['key']} ${isBlack(p) ? styles['black'] : ''}`}
                    style={{ height: ROW }}
                  >
                    {p % 12 === 0 ? noteName(p) : ''}
                  </div>
                ))}
          </div>
          <div className={styles['grid']}>
            <canvas
              ref={canvas}
              data-testid="song-roll"
              aria-label={`${current.name}: ${current.notes.length} notes over ${song.bars} bars`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onContextMenu={(e) => e.preventDefault()}
            />
            {playing && <div ref={playhead} className={styles['playhead']} />}
          </div>
        </div>
      </div>
      <p className={styles['help']} role="status">
        {status ??
          (drums
            ? 'Click or drag across the grid to add and remove drum hits.'
            : 'Click to add a note and drag to lengthen it. Drag a note to move it. Right click removes it.')}
      </p>
    </div>
  );
}
