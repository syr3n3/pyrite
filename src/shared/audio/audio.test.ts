import { describe, expect, it } from 'vitest';
import { LOOP_LIBRARY } from './loops';
import { EFFECT_LIBRARY, SFX_KINDS, SFX_RATE, makeSfx, renderSfx, seeded, sfxLength } from './sfx';
import {
  STEPS_PER_BAR,
  SongFormatError,
  formatSong,
  newSong,
  parseSong,
  renderSong,
  songSeconds,
  type Song,
} from './song';
import { encodeWav } from './wav';

const peak = (data: Float32Array) => data.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
const energy = (data: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += (data[i] as number) ** 2;
  return sum / Math.max(1, to - from);
};

describe('sound effects', () => {
  it('makes every kind, the same each time for a seed', () => {
    for (const kind of SFX_KINDS) {
      const params = makeSfx(kind, seeded(3));
      expect(makeSfx(kind, seeded(3))).toEqual(params);
      const sound = renderSfx(params);
      expect(sound.length).toBe(Math.round(sfxLength(params) * SFX_RATE));
      expect(peak(sound)).toBeGreaterThan(0.1);
      expect(peak(sound)).toBeLessThanOrEqual(0.9);
      expect(sound.every(Number.isFinite)).toBe(true);
    }
  });

  it('slides the pitch the way it says', () => {
    // Count how often the wave crosses zero near the start and the end.
    const crossings = (data: Float32Array, from: number, to: number) => {
      let n = 0;
      for (let i = from + 1; i < to; i++) if ((data[i - 1] as number) < 0 !== (data[i] as number) < 0) n++;
      return n;
    };
    const params = { ...makeSfx('jump', seeded(1)), wave: 'sine' as const, slide: 24, sustain: 0.5, decay: 0.5 };
    const sound = renderSfx(params);
    const window = 2000;
    // Two octaves up over a second: the end is about four times as fast as the start.
    expect(
      crossings(sound, sound.length - window * 2, sound.length - window) / crossings(sound, 0, window),
    ).toBeGreaterThan(2.5);
  });

  it('has a library of 40 effects with different names', () => {
    expect(EFFECT_LIBRARY).toHaveLength(40);
    expect(new Set(EFFECT_LIBRARY.map((e) => e.name)).size).toBe(40);
  });
});

describe('songs', () => {
  const song = (): Song => {
    const s = newSong();
    (s.tracks[0] as { notes: [number, number, number][] }).notes = [
      [0, 4, 72],
      [8, 2, 76],
    ];
    (s.tracks[2] as { notes: [number, number, number][] }).notes = [[0, 1, 0]];
    return s;
  };

  it('keeps a song through saving and loading', () => {
    const s = song();
    expect(parseSong(formatSong(s))).toEqual(s);
    expect(formatSong(s)).toContain('"notes": [[0,4,72],[8,2,76]] }');
  });

  it('says what is wrong with a song', () => {
    const bad = (raw: object) => () =>
      parseSong(JSON.stringify({ format: 1, tempo: 120, bars: 4, tracks: [], ...raw }));
    expect(bad({ tempo: 10 })).toThrow('The tempo should be from 40 to 300 beats a minute.');
    expect(bad({ bars: 0 })).toThrow(/1 to 64 bars/);
    expect(bad({ tracks: [{ instrument: 'kazoo' }] })).toThrow("Track 1 has an instrument Pyrite doesn't know: kazoo.");
    expect(() => parseSong('[')).toThrow(SongFormatError);
  });

  it('drops notes outside the song', () => {
    const raw = JSON.parse(formatSong(song()));
    raw.tracks[0].notes.push([STEPS_PER_BAR * 4, 1, 60], [0, 0, 60], [0, 1, 200]);
    expect(parseSong(JSON.stringify(raw)).tracks[0]?.notes).toHaveLength(2);
  });

  it('renders to the length of the song, and loops seamlessly', () => {
    const s = song();
    const sound = renderSong(s, 8000);
    expect(sound.length).toBe(Math.round(songSeconds(s) * 8000));
    expect(peak(sound)).toBeGreaterThan(0.1);
    expect(peak(sound)).toBeLessThan(0.91);
    // Notes at the end of a loop ring into its start.
    const late = {
      ...s,
      tracks: [{ ...(s.tracks[0] as Song['tracks'][number]), notes: [[60, 4, 60]] as [number, number, number][] }],
    };
    const wrapped = renderSong(late, 8000);
    expect(energy(wrapped, 0, 400)).toBeGreaterThan(0);
    const once = renderSong({ ...late, loop: false }, 8000);
    expect(once.length).toBeGreaterThan(wrapped.length);
    expect(energy(once, 0, 400)).toBe(0);
  });

  it('leaves out muted tracks', () => {
    const s = song();
    const silent = { ...s, tracks: s.tracks.map((t) => ({ ...t, muted: true })) };
    expect(peak(renderSong(silent, 8000))).toBe(0);
  });

  it('has ten loops that play', () => {
    expect(LOOP_LIBRARY).toHaveLength(10);
    for (const { name, song: loop } of LOOP_LIBRARY) {
      expect(parseSong(formatSong(loop)), name).toEqual(loop);
      expect(peak(renderSong(loop, 4000)), name).toBeGreaterThan(0.1);
    }
  });

  it('makes WAV files Scratch can read', () => {
    const wav = encodeWav({ data: new Float32Array([0, 0.5, -1]), rate: 22050 });
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getInt16(46, true)).toBe(16383);
    expect(view.getInt16(48, true)).toBe(-32768);
  });
});
