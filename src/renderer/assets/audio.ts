// Sound handling for import and the sound viewer. Decoding uses the browser's audio
// decoder, which reads WAV, MP3 and OGG; everything else here works on plain samples.

import type { Samples } from '@shared/audio/wav';

export { encodeWav, type Samples } from '@shared/audio/wav';

// The decoder resamples everything to its context's rate. 44.1 kHz keeps music clear while a
// minute of sound stays around 5 MB, half of Scratch's limit for one file.
export const IMPORT_RATE = 44100;

export async function decodeAudio(bytes: Uint8Array): Promise<Samples> {
  const context = new OfflineAudioContext(1, 1, IMPORT_RATE);
  // decodeAudioData takes ownership of the buffer, so give it a copy.
  const buffer = await context.decodeAudioData(bytes.slice().buffer);
  return { data: mixDown(buffer), rate: buffer.sampleRate };
}

function mixDown(buffer: AudioBuffer): Float32Array {
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] = (out[i] as number) + (channel[i] as number) / buffer.numberOfChannels;
  }
  return out;
}

// The loudest sample in each of `buckets` slices, for drawing a waveform.
export function peaks(data: Float32Array, buckets: number): Float32Array {
  const out = new Float32Array(buckets);
  if (!data.length) return out;
  const size = data.length / buckets;
  for (let b = 0; b < buckets; b++) {
    let max = 0;
    const end = Math.min(data.length, Math.ceil((b + 1) * size));
    for (let i = Math.floor(b * size); i < end; i++) max = Math.max(max, Math.abs(data[i] as number));
    out[b] = max;
  }
  return out;
}

export function trim(samples: Samples, start: number, end: number): Samples {
  const from = Math.max(0, Math.min(start, end));
  const to = Math.min(samples.data.length, Math.max(start, end));
  return { data: samples.data.slice(from, to), rate: samples.rate };
}

// Scales the sound so its loudest point is just under full volume.
export function normalise(samples: Samples, target = 0.98): Samples {
  let max = 0;
  for (const s of samples.data) max = Math.max(max, Math.abs(s));
  if (max === 0) return samples;
  const gain = target / max;
  return { data: samples.data.map((s) => s * gain), rate: samples.rate };
}
