// Reads the sample rate and length from a WAV file's header, which project.json records
// for every sound. Returns null for anything that isn't a plain RIFF WAVE file.
export function wavInfo(bytes: Uint8Array): { rate: number; sampleCount: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let rate = 0;
  let blockAlign = 0;
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const id = tag(pos);
    const size = view.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === 'fmt ' && body + 16 <= bytes.length) {
      rate = view.getUint32(body + 4, true);
      blockAlign = view.getUint16(body + 12, true);
    } else if (id === 'data' && rate && blockAlign) {
      return { rate, sampleCount: Math.floor(Math.min(size, bytes.length - body) / blockAlign) };
    }
    // Chunks are padded to an even length.
    pos = body + size + (size % 2);
  }
  return null;
}
