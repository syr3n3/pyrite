// Sound effects made from a handful of numbers, in the spirit of sfxr: one wave whose pitch
// slides and wobbles, shaped by a volume envelope. The same numbers always make the same sound.

export const SFX_RATE = 22050;

export const WAVES = ['square', 'triangle', 'saw', 'sine', 'noise'] as const;
export type Wave = (typeof WAVES)[number];

export interface SfxParams {
  wave: Wave;
  // The starting pitch, in hertz.
  frequency: number;
  // How fast the pitch moves, in semitones a second. Negative falls.
  slide: number;
  // A jump in pitch partway through, in semitones, and when it happens, in seconds. Coins use it.
  jump: number;
  jumpAt: number;
  // Wobble: how far, in semitones, and how fast, in times a second.
  vibratoDepth: number;
  vibratoSpeed: number;
  // The envelope, in seconds, and an extra kick of volume at the start of the sustain.
  attack: number;
  sustain: number;
  decay: number;
  punch: number;
  // How much of the square wave is high, from 0.05 to 0.95.
  duty: number;
  // Noise mixed into the other waves, from 0 to 1.
  noise: number;
  // How loud, from 0 to 1.
  volume: number;
}

export const SFX_KINDS = ['jump', 'coin', 'hit', 'explosion', 'laser', 'power-up', 'blip', 'random'] as const;
export type SfxKind = (typeof SFX_KINDS)[number];

// The range each number can take, for sliders and for random sounds.
export const SFX_RANGES: Record<Exclude<keyof SfxParams, 'wave'>, [number, number]> = {
  frequency: [40, 2400],
  slide: [-96, 96],
  jump: [-12, 24],
  jumpAt: [0, 0.5],
  vibratoDepth: [0, 2],
  vibratoSpeed: [0, 24],
  attack: [0, 0.5],
  sustain: [0, 1],
  decay: [0.01, 1.5],
  punch: [0, 1],
  duty: [0.05, 0.95],
  noise: [0, 1],
  volume: [0, 1],
};

export const BASE_SFX: SfxParams = {
  wave: 'square',
  frequency: 440,
  slide: 0,
  jump: 0,
  jumpAt: 0,
  vibratoDepth: 0,
  vibratoSpeed: 0,
  attack: 0,
  sustain: 0.1,
  decay: 0.2,
  punch: 0,
  duty: 0.5,
  noise: 0,
  volume: 0.8,
};

// A small random number maker, so a seed always gives the same sounds.
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (random: () => number, low: number, high: number) => low + (high - low) * random();
const pickOf = <T>(random: () => number, list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;

// A sound of a kind, varied by the random numbers given.
export function makeSfx(kind: SfxKind, random: () => number = Math.random): SfxParams {
  const r = (low: number, high: number) => between(random, low, high);
  switch (kind) {
    case 'jump':
      return {
        ...BASE_SFX,
        wave: pickOf(random, ['square', 'triangle'] as const),
        frequency: r(220, 420),
        slide: r(18, 40),
        sustain: r(0.05, 0.12),
        decay: r(0.12, 0.25),
        duty: r(0.3, 0.6),
      };
    case 'coin':
      return {
        ...BASE_SFX,
        frequency: r(700, 1200),
        jump: pickOf(random, [5, 7, 12]),
        jumpAt: r(0.04, 0.09),
        sustain: r(0.05, 0.12),
        decay: r(0.15, 0.35),
        punch: r(0.2, 0.5),
        duty: r(0.3, 0.5),
      };
    case 'hit':
      return {
        ...BASE_SFX,
        wave: pickOf(random, ['noise', 'square', 'saw'] as const),
        frequency: r(120, 500),
        slide: r(-60, -24),
        sustain: r(0.01, 0.05),
        decay: r(0.08, 0.2),
        punch: r(0.3, 0.7),
        noise: r(0.2, 0.6),
      };
    case 'explosion':
      return {
        ...BASE_SFX,
        wave: 'noise',
        frequency: r(60, 220),
        slide: r(-20, -4),
        sustain: r(0.1, 0.3),
        decay: r(0.4, 1),
        punch: r(0.4, 0.9),
        vibratoDepth: r(0, 0.6),
        vibratoSpeed: r(4, 12),
        volume: 0.9,
      };
    case 'laser':
      return {
        ...BASE_SFX,
        wave: pickOf(random, ['square', 'saw', 'sine'] as const),
        frequency: r(900, 2000),
        slide: r(-90, -40),
        sustain: r(0.03, 0.1),
        decay: r(0.08, 0.2),
        duty: r(0.1, 0.4),
      };
    case 'power-up':
      return {
        ...BASE_SFX,
        wave: pickOf(random, ['square', 'triangle', 'saw'] as const),
        frequency: r(200, 400),
        slide: r(20, 48),
        sustain: r(0.2, 0.35),
        decay: r(0.2, 0.4),
        vibratoDepth: r(0.2, 0.8),
        vibratoSpeed: r(10, 18),
        duty: r(0.3, 0.6),
      };
    case 'blip':
      return {
        ...BASE_SFX,
        wave: pickOf(random, ['square', 'sine', 'triangle'] as const),
        frequency: r(500, 1400),
        sustain: r(0.02, 0.06),
        decay: r(0.03, 0.09),
        duty: r(0.4, 0.6),
        volume: 0.6,
      };
    case 'random': {
      const params = { ...BASE_SFX, wave: pickOf(random, WAVES) };
      for (const [key, [low, high]] of Object.entries(SFX_RANGES))
        params[key as keyof typeof SFX_RANGES] = r(low, high);
      // Long, quiet or crackly sounds are rarely what anyone wants.
      return {
        ...params,
        sustain: r(0.02, 0.3),
        decay: r(0.05, 0.5),
        attack: r(0, 0.05),
        noise: r(0, 0.3),
        volume: 0.8,
      };
    }
  }
}

export const sfxLength = (p: SfxParams): number => p.attack + p.sustain + p.decay;

function waveAt(wave: Wave, phase: number, duty: number, noise: () => number): number {
  switch (wave) {
    case 'square':
      return phase < duty ? 0.6 : -0.6;
    case 'triangle':
      return phase < 0.5 ? phase * 4 - 1 : 3 - phase * 4;
    case 'saw':
      return (phase * 2 - 1) * 0.7;
    case 'sine':
      return Math.sin(phase * Math.PI * 2);
    case 'noise':
      return noise() * 2 - 1;
  }
}

export function renderSfx(p: SfxParams, rate = SFX_RATE): Float32Array {
  const length = Math.max(1, Math.round(sfxLength(p) * rate));
  const out = new Float32Array(length);
  const noise = seeded(12345);
  // Noise changes value once per cycle of the pitch, so its pitch can slide too.
  let held = 0;
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const semitones =
      p.slide * t +
      (t >= p.jumpAt && p.jump !== 0 ? p.jump : 0) +
      p.vibratoDepth * Math.sin(t * p.vibratoSpeed * Math.PI * 2);
    const frequency = Math.min(rate / 2, Math.max(20, p.frequency * 2 ** (semitones / 12)));
    phase += frequency / rate;
    if (phase >= 1) {
      phase -= Math.floor(phase);
      held = noise() * 2 - 1;
    }
    let sample = p.wave === 'noise' ? held : waveAt(p.wave, phase, p.duty, noise);
    if (p.noise > 0) sample = sample * (1 - p.noise) + (noise() * 2 - 1) * p.noise;
    let envelope: number;
    if (t < p.attack) envelope = t / p.attack;
    else if (t < p.attack + p.sustain) envelope = 1 + p.punch * (1 - (t - p.attack) / Math.max(p.sustain, 1e-6));
    else envelope = Math.max(0, 1 - (t - p.attack - p.sustain) / p.decay);
    out[i] = sample * envelope;
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  if (peak > 0) for (let i = 0; i < length; i++) out[i] = ((out[i] as number) / peak) * p.volume * 0.9;
  return out;
}

// The library's effects: five of each kind, always the same.
export const LIBRARY_KINDS: Exclude<SfxKind, 'random'>[] = [
  'jump',
  'coin',
  'hit',
  'explosion',
  'laser',
  'power-up',
  'blip',
];

const LIBRARY_NAMES: Record<Exclude<SfxKind, 'random'>, string> = {
  jump: 'jump',
  coin: 'coin',
  hit: 'hit',
  explosion: 'explosion',
  laser: 'laser',
  'power-up': 'power-up',
  blip: 'blip',
};

export interface LibraryEffect {
  name: string;
  kind: SfxKind;
  params: SfxParams;
}

export const EFFECT_LIBRARY: LibraryEffect[] = [
  ...LIBRARY_KINDS.flatMap((kind, k) =>
    Array.from({ length: 5 }, (_v, i) => ({
      name: `${LIBRARY_NAMES[kind]}-${i + 1}`,
      kind,
      params: makeSfx(kind, seeded(1000 * (k + 1) + i)),
    })),
  ),
  ...Array.from({ length: 5 }, (_v, i) => ({
    name: `odd-${i + 1}`,
    kind: 'random' as const,
    params: makeSfx('random', seeded(9000 + i)),
  })),
];
