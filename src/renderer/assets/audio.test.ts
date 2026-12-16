import { describe, expect, it } from 'vitest';
import { wavInfo } from '../../main/build/wav';
import { encodeWav, normalise, peaks, trim } from './audio';

describe('sound helpers', () => {
  it('encodes 16-bit mono WAV that the build can read back', () => {
    const data = new Float32Array([0, 0.5, -0.5, 1, -1, 2]);
    const wav = encodeWav({ data, rate: 22050 });
    expect(wavInfo(wav)).toEqual({ rate: 22050, sampleCount: 6 });
    const view = new DataView(wav.buffer);
    expect(view.getInt16(44 + 3 * 2, true)).toBe(0x7fff);
    expect(view.getInt16(44 + 4 * 2, true)).toBe(-0x8000);
    // Out of range samples are clipped rather than wrapping round.
    expect(view.getInt16(44 + 5 * 2, true)).toBe(0x7fff);
  });

  it('finds peaks, trims and normalises', () => {
    const samples = { data: new Float32Array([0.1, -0.4, 0.2, 0.05]), rate: 8000 };
    expect([...peaks(samples.data, 2)].map((p) => +p.toFixed(2))).toEqual([0.4, 0.2]);
    expect([...trim(samples, 3, 1).data].map((p) => +p.toFixed(2))).toEqual([-0.4, 0.2]);
    const loud = normalise(samples, 0.8);
    expect(Math.max(...loud.data.map(Math.abs))).toBeCloseTo(0.8);
  });
});
