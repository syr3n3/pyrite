import { seeded } from './sfx';

// Songs: a few tracks of notes on a grid of steps, played by built-in instruments and turned
// into one WAV file, so they sound the same everywhere the game runs.
//
// A .pysong file is JSON. Each note is [step, length in steps, pitch], where pitch is a MIDI
// note number (60 is middle C), or on the drum track, the number of a drum.

export const SONG_FORMAT = 1;
export const SONG_RATE = 22050;
export const MAX_TRACKS = 8;
export const MAX_BARS = 64;
export const STEPS_PER_BEAT = 4;
export const BEATS_PER_BAR = 4;
export const STEPS_PER_BAR = STEPS_PER_BEAT * BEATS_PER_BAR;

export const INSTRUMENTS = [
  'piano',
  'organ',
  'square',
  'saw',
  'bass',
  'strings',
  'pluck',
  'bell',
  'flute',
  'chip',
] as const;
export type Instrument = (typeof INSTRUMENTS)[number] | 'drums';

export const DRUMS = ['kick', 'snare', 'closed hat', 'open hat', 'clap', 'low tom', 'high tom', 'crash'] as const;

export type Note = [step: number, length: number, pitch: number];

export interface Track {
  name: string;
  instrument: Instrument;
  volume: number;
  muted: boolean;
  notes: Note[];
}

export interface Song {
  tempo: number;
  bars: number;
  // A looping song's last notes ring on into its start, so it joins up without a gap.
  loop: boolean;
  tracks: Track[];
}

export class SongFormatError extends Error {}

export const isSongPath = (path: string): boolean => /\.pysong$/i.test(path);

export function newSong(): Song {
  return {
    tempo: 120,
    bars: 4,
    loop: true,
    tracks: [
      { name: 'Melody', instrument: 'square', volume: 0.7, muted: false, notes: [] },
      { name: 'Bass', instrument: 'bass', volume: 0.8, muted: false, notes: [] },
      { name: 'Drums', instrument: 'drums', volume: 0.8, muted: false, notes: [] },
    ],
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export function parseSong(text: string): Song {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new SongFormatError(`This song isn't valid JSON: ${(err as Error).message}`);
  }
  if (!isObject(raw)) throw new SongFormatError('A song should be a JSON object.');
  if (raw['format'] !== SONG_FORMAT)
    throw new SongFormatError('This song was made by a newer Pyrite. Update Pyrite to open it.');
  const tempo = Number(raw['tempo']);
  const bars = Number(raw['bars']);
  if (!Number.isFinite(tempo) || tempo < 40 || tempo > 300)
    throw new SongFormatError('The tempo should be from 40 to 300 beats a minute.');
  if (!Number.isInteger(bars) || bars < 1 || bars > MAX_BARS)
    throw new SongFormatError(`A song should be from 1 to ${MAX_BARS} bars long.`);
  if (!Array.isArray(raw['tracks'])) throw new SongFormatError('The song needs a list of tracks.');
  const steps = bars * STEPS_PER_BAR;
  const tracks = raw['tracks'].slice(0, MAX_TRACKS).map((t, i): Track => {
    if (!isObject(t)) throw new SongFormatError(`Track ${i + 1} should be an object.`);
    const instrument = t['instrument'];
    if (instrument !== 'drums' && !INSTRUMENTS.includes(instrument as (typeof INSTRUMENTS)[number])) {
      throw new SongFormatError(`Track ${i + 1} has an instrument Pyrite doesn't know: ${String(instrument)}.`);
    }
    const notes = (Array.isArray(t['notes']) ? t['notes'] : []).filter(
      (n): n is Note =>
        Array.isArray(n) &&
        n.length === 3 &&
        n.every((v) => Number.isInteger(v)) &&
        n[0] >= 0 &&
        n[0] < steps &&
        n[1] >= 1 &&
        n[2] >= 0 &&
        n[2] <= 127,
    );
    return {
      name: typeof t['name'] === 'string' ? t['name'] : `Track ${i + 1}`,
      instrument: instrument as Instrument,
      volume: clamp(Number(t['volume'] ?? 0.8) || 0, 0, 1),
      muted: t['muted'] === true,
      notes,
    };
  });
  return { tempo, bars, loop: raw['loop'] !== false, tracks };
}

// One line per track, so a change to one track is a change to one line.
export function formatSong(song: Song): string {
  const tracks = song.tracks.map((t) => {
    const notes = [...t.notes].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    return `    { "name": ${JSON.stringify(t.name)}, "instrument": "${t.instrument}", "volume": ${t.volume}, "muted": ${t.muted}, "notes": ${JSON.stringify(notes)} }`;
  });
  return [
    '{',
    `  "format": ${SONG_FORMAT},`,
    `  "tempo": ${song.tempo},`,
    `  "bars": ${song.bars},`,
    `  "loop": ${song.loop},`,
    `  "tracks": [\n${tracks.join(',\n')}\n  ]`,
    '}',
    '',
  ].join('\n');
}

export const stepSeconds = (song: Song): number => 60 / song.tempo / STEPS_PER_BEAT;
export const songSeconds = (song: Song): number => song.bars * STEPS_PER_BAR * stepSeconds(song);

const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

interface Voice {
  // How long the note rings after it ends.
  release: number;
  play: (t: number, frequency: number, held: number) => number;
}

const TAU = Math.PI * 2;
const sine = (x: number) => Math.sin(x * TAU);
const frac = (x: number) => x - Math.floor(x);
const square = (x: number, duty = 0.5) => (frac(x) < duty ? 1 : -1);
const saw = (x: number) => frac(x) * 2 - 1;
const triangle = (x: number) => 1 - 4 * Math.abs(frac(x) - 0.5);

// Attack, decay to a sustain level while held, then release.
function adsr(t: number, held: number, attack: number, decay: number, level: number, release: number): number {
  const during = (u: number) => (u < attack ? u / attack : level + (1 - level) * Math.exp(-(u - attack) / decay));
  if (t < held) return during(t);
  return during(held) * Math.max(0, 1 - (t - held) / release);
}

const VOICES: Record<(typeof INSTRUMENTS)[number], Voice> = {
  piano: {
    release: 0.3,
    play: (t, f, h) =>
      (sine(f * t) * 0.6 + sine(2 * f * t) * 0.25 + sine(3 * f * t) * 0.1) * adsr(t, h, 0.005, 0.4, 0.2, 0.3),
  },
  organ: {
    release: 0.08,
    play: (t, f, h) =>
      (sine(f * t) + sine(2 * f * t) * 0.5 + sine(4 * f * t) * 0.25) * 0.5 * adsr(t, h, 0.01, 1, 1, 0.08),
  },
  square: { release: 0.05, play: (t, f, h) => square(f * t) * 0.35 * adsr(t, h, 0.005, 0.2, 0.7, 0.05) },
  saw: {
    release: 0.08,
    play: (t, f, h) => (saw(f * t) + saw(f * 1.005 * t)) * 0.25 * adsr(t, h, 0.01, 0.3, 0.6, 0.08),
  },
  bass: {
    release: 0.06,
    play: (t, f, h) => (triangle(f * t) * 0.7 + square(f * t, 0.25) * 0.2) * adsr(t, h, 0.005, 0.25, 0.7, 0.06),
  },
  strings: {
    release: 0.4,
    play: (t, f, h) =>
      (saw(f * t) + saw(f * 1.004 * t) + saw(f * 0.996 * t)) *
      0.15 *
      (1 + 0.05 * sine(5 * t)) *
      adsr(t, h, 0.15, 1, 0.9, 0.4),
  },
  pluck: { release: 0.15, play: (t, f, h) => triangle(f * t) * Math.exp(-t * 7) * adsr(t, h, 0.002, 1, 1, 0.15) },
  bell: {
    release: 1,
    play: (t, f, h) =>
      (sine(f * t) * 0.6 + sine(f * 2.76 * t) * 0.3 + sine(f * 5.4 * t) * 0.15) *
      Math.exp(-t * 2.5) *
      adsr(t, h, 0.002, 2, 1, 1),
  },
  flute: {
    release: 0.12,
    play: (t, f, h) =>
      (sine(f * t + 0.003 * sine(5.5 * t)) * 0.7 + sine(2 * f * t) * 0.1) * adsr(t, h, 0.06, 0.5, 0.8, 0.12),
  },
  chip: { release: 0.03, play: (t, f, h) => square(f * t, 0.125) * 0.3 * adsr(t, h, 0.002, 0.15, 0.6, 0.03) },
};

// Drums are short sounds that play out whatever the note's length.
function drum(index: number, t: number, noise: () => number): number {
  const n = () => noise() * 2 - 1;
  switch (DRUMS[index]) {
    case 'kick':
      return Math.sin(TAU * (50 * t + (60 * (1 - Math.exp(-t * 30))) / 30)) * Math.exp(-t * 8) * (t < 0.4 ? 1 : 0);
    case 'snare':
      return (n() * 0.7 + Math.sin(TAU * 185 * t) * 0.4) * Math.exp(-t * 18);
    case 'closed hat':
      return n() * 0.4 * Math.exp(-t * 60);
    case 'open hat':
      return n() * 0.35 * Math.exp(-t * 9);
    case 'clap':
      return n() * 0.6 * (Math.exp(-t * 25) + (t > 0.012 ? 0.6 * Math.exp(-(t - 0.012) * 25) : 0));
    case 'low tom':
      return Math.sin(TAU * (110 * t - 20 * t * t)) * Math.exp(-t * 9);
    case 'high tom':
      return Math.sin(TAU * (180 * t - 30 * t * t)) * Math.exp(-t * 10);
    case 'crash':
      return n() * 0.35 * Math.exp(-t * 2.5);
    default:
      return 0;
  }
}

const DRUM_LENGTH = 1.2;

export function renderSong(song: Song, rate = SONG_RATE): Float32Array {
  const step = stepSeconds(song);
  const length = Math.round(songSeconds(song) * rate);
  // Without a loop, the last notes ring out past the end.
  const total = song.loop ? length : length + Math.round(1.5 * rate);
  const out = new Float32Array(total);
  const noise = seeded(7);
  for (const track of song.tracks) {
    if (track.muted || track.volume === 0) continue;
    for (const [at, steps, pitch] of track.notes) {
      const start = Math.round(at * step * rate);
      const held = steps * step;
      const voice = track.instrument === 'drums' ? null : VOICES[track.instrument];
      const ring = voice ? held + voice.release : DRUM_LENGTH;
      const frequency = hertz(pitch);
      const count = Math.round(ring * rate);
      for (let i = 0; i < count; i++) {
        const t = i / rate;
        const sample = voice ? voice.play(t, frequency, held) : drum(pitch, t, noise);
        const index = song.loop ? (start + i) % length : start + i;
        if (index < total) out[index] = (out[index] as number) + sample * track.volume * 0.5;
      }
    }
  }
  // Loud mixes are rounded off rather than clipped.
  for (let i = 0; i < total; i++) out[i] = Math.tanh((out[i] as number) * 1.2) * 0.9;
  return out;
}
