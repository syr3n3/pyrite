import { seeded } from './sfx';
import { STEPS_PER_BAR, type Instrument, type Note, type Song } from './song';

// The library's music: ten loops written by rules rather than by hand, so they are Pyrite's own
// and free to use. Each has chords, a bass line, a tune and drums, and every bar fits its chord.

type Scale = readonly number[];
const MAJOR: Scale = [0, 2, 4, 5, 7, 9, 11];
const MINOR: Scale = [0, 2, 3, 5, 7, 8, 10];
const DORIAN: Scale = [0, 2, 3, 5, 7, 9, 10];

type Beat = 'steady' | 'driving' | 'gentle' | 'heavy' | 'none';

interface LoopSpec {
  name: string;
  tempo: number;
  // The key's home note, as a MIDI number.
  root: number;
  scale: Scale;
  // The scale degree each bar's chord starts on, from 0.
  chords: number[];
  lead: Instrument;
  pad: Instrument;
  bass: Instrument;
  beat: Beat;
  // How busy the tune is: the chance of a note on each half beat.
  busy: number;
  seed: number;
}

const SPECS: LoopSpec[] = [
  {
    name: 'adventure',
    tempo: 120,
    root: 60,
    scale: MAJOR,
    chords: [0, 4, 5, 3],
    lead: 'square',
    pad: 'strings',
    bass: 'bass',
    beat: 'steady',
    busy: 0.6,
    seed: 1,
  },
  {
    name: 'cave',
    tempo: 84,
    root: 57,
    scale: MINOR,
    chords: [0, 5, 3, 4],
    lead: 'bell',
    pad: 'strings',
    bass: 'bass',
    beat: 'none',
    busy: 0.3,
    seed: 2,
  },
  {
    name: 'chase',
    tempo: 160,
    root: 57,
    scale: MINOR,
    chords: [0, 0, 5, 6],
    lead: 'saw',
    pad: 'organ',
    bass: 'bass',
    beat: 'driving',
    busy: 0.8,
    seed: 3,
  },
  {
    name: 'victory',
    tempo: 132,
    root: 62,
    scale: MAJOR,
    chords: [0, 3, 4, 0],
    lead: 'chip',
    pad: 'organ',
    bass: 'bass',
    beat: 'steady',
    busy: 0.7,
    seed: 4,
  },
  {
    name: 'title',
    tempo: 108,
    root: 60,
    scale: MAJOR,
    chords: [0, 5, 3, 4],
    lead: 'piano',
    pad: 'strings',
    bass: 'bass',
    beat: 'gentle',
    busy: 0.5,
    seed: 5,
  },
  {
    name: 'shop',
    tempo: 100,
    root: 65,
    scale: MAJOR,
    chords: [0, 1, 4, 0],
    lead: 'pluck',
    pad: 'organ',
    bass: 'bass',
    beat: 'gentle',
    busy: 0.6,
    seed: 6,
  },
  {
    name: 'night',
    tempo: 76,
    root: 59,
    scale: MINOR,
    chords: [0, 3, 5, 4],
    lead: 'flute',
    pad: 'strings',
    bass: 'bass',
    beat: 'none',
    busy: 0.35,
    seed: 7,
  },
  {
    name: 'boss',
    tempo: 150,
    root: 52,
    scale: MINOR,
    chords: [0, 1, 0, 6],
    lead: 'saw',
    pad: 'organ',
    bass: 'bass',
    beat: 'heavy',
    busy: 0.75,
    seed: 8,
  },
  {
    name: 'sky',
    tempo: 124,
    root: 67,
    scale: MAJOR,
    chords: [0, 3, 0, 4],
    lead: 'bell',
    pad: 'chip',
    bass: 'bass',
    beat: 'steady',
    busy: 0.55,
    seed: 9,
  },
  {
    name: 'puzzle',
    tempo: 104,
    root: 62,
    scale: DORIAN,
    chords: [0, 3, 0, 4],
    lead: 'pluck',
    pad: 'piano',
    bass: 'bass',
    beat: 'gentle',
    busy: 0.5,
    seed: 10,
  },
];

const DRUM = { kick: 0, snare: 1, hat: 2, open: 3, clap: 4, lowTom: 5, highTom: 6, crash: 7 };

// Drum hits in one bar, as [step, drum].
const BEATS: Record<Beat, [number, number][]> = {
  none: [],
  gentle: [
    [0, DRUM.kick],
    [8, DRUM.kick],
    [4, DRUM.clap],
    [12, DRUM.clap],
    ...[2, 6, 10, 14].map((s): [number, number] => [s, DRUM.hat]),
  ],
  steady: [
    [0, DRUM.kick],
    [8, DRUM.kick],
    [10, DRUM.kick],
    [4, DRUM.snare],
    [12, DRUM.snare],
    ...[0, 2, 4, 6, 8, 10, 12, 14].map((s): [number, number] => [s, DRUM.hat]),
  ],
  driving: [
    ...[0, 4, 8, 12].map((s): [number, number] => [s, DRUM.kick]),
    [4, DRUM.snare],
    [12, DRUM.snare],
    ...Array.from({ length: 16 }, (_v, s): [number, number] => [s, DRUM.hat]),
  ],
  heavy: [
    [0, DRUM.kick],
    [3, DRUM.kick],
    [6, DRUM.kick],
    [8, DRUM.kick],
    [11, DRUM.kick],
    [4, DRUM.snare],
    [12, DRUM.snare],
    [14, DRUM.lowTom],
    [15, DRUM.highTom],
    ...[0, 2, 4, 6, 8, 10, 12].map((s): [number, number] => [s, DRUM.open]),
  ],
};

// A note of the scale, counting degrees from the root and carrying into higher octaves.
function degree(spec: LoopSpec, d: number): number {
  const octave = Math.floor(d / spec.scale.length);
  const within = d - octave * spec.scale.length;
  return spec.root + octave * 12 + (spec.scale[within] as number);
}

export function composeLoop(spec: LoopSpec): Song {
  const random = seeded(spec.seed * 7919);
  const bars = spec.chords.length * 2;
  const lead: Note[] = [];
  const pad: Note[] = [];
  const bass: Note[] = [];
  const drums: Note[] = [];
  let tune = spec.scale.length + 2;
  for (let bar = 0; bar < bars; bar++) {
    const chord = spec.chords[bar % spec.chords.length] as number;
    const at = bar * STEPS_PER_BAR;
    for (const third of [0, 2, 4]) pad.push([at, STEPS_PER_BAR, degree(spec, chord + third)]);
    const low = degree(spec, chord) - 24;
    const bassSteps = spec.beat === 'driving' || spec.beat === 'heavy' ? [0, 4, 8, 12] : [0, 8];
    for (const s of bassSteps)
      bass.push([at + s, spec.beat === 'none' ? 8 : 3, low + (s === 8 && spec.beat === 'steady' ? 7 : 0)]);
    for (const [s, d] of BEATS[spec.beat]) drums.push([at + s, 1, d]);
    if (bar === 0 && spec.beat !== 'none') drums.push([0, 1, DRUM.crash]);
    // The tune walks the scale, landing on a note of the chord at the start of each bar. The
    // second time round it changes a little, so the loop doesn't repeat every few seconds.
    const chordTones = [chord, chord + 2, chord + 4, chord + 7].map((d) => d + spec.scale.length);
    tune = chordTones.reduce(
      (best, d) => (Math.abs(d - tune) < Math.abs(best - tune) ? d : best),
      chordTones[0] as number,
    );
    for (let half = 0; half < 8; half++) {
      if (half > 0 && random() > spec.busy) continue;
      if (half > 0)
        tune = Math.max(
          spec.scale.length - 2,
          Math.min(spec.scale.length * 2 + 4, tune + Math.round((random() - 0.5) * 4)),
        );
      let length = 2;
      while (half + length / 2 < 8 && random() > spec.busy + 0.2) length += 2;
      lead.push([at + half * 2, length, degree(spec, tune)]);
    }
  }
  const track = (name: string, instrument: Instrument, volume: number, notes: Note[]) => ({
    name,
    instrument,
    volume,
    muted: false,
    // In the order a saved song keeps them.
    notes: [...notes].sort((a, b) => a[0] - b[0] || a[2] - b[2]),
  });
  return {
    tempo: spec.tempo,
    bars,
    loop: true,
    tracks: [
      track('Tune', spec.lead, 0.7, lead),
      track('Chords', spec.pad, 0.35, pad),
      track('Bass', spec.bass, 0.8, bass),
      ...(drums.length ? [track('Drums', 'drums', 0.7, drums)] : []),
    ],
  };
}

export interface LibraryLoop {
  name: string;
  song: Song;
}

export const LOOP_LIBRARY: LibraryLoop[] = SPECS.map((spec) => ({ name: spec.name, song: composeLoop(spec) }));
