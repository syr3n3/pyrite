import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// The Windows player exported games run in: TurboWarp's build of Electron. It's too big to
// ship with Pyrite, so it is downloaded the first time a game is exported and kept.
// The version and hash are the ones @turbowarp/packager was tested with; update them together.
const FILE = 'electron-v22.3.27-win32-x64.zip';
const SHA256 = '1a02c0f7af9664696f790dcce05948f0458a2f4f2d48c685f911d2eb99a4c9da';
const SOURCES = ['https://packagerdata.turbowarp.org/', 'https://blobs.turbowarp.xyz/'];

const isPlayer = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex') === SHA256;

export async function windowsPlayer(
  cacheDir: string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Uint8Array> {
  const path = join(cacheDir, FILE);
  try {
    const bytes = readFileSync(path);
    if (isPlayer(bytes)) return bytes;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  let failure = '';
  for (const source of SOURCES) {
    try {
      const bytes = await download(`${source}${FILE}`, onProgress, signal, fetcher);
      if (!isPlayer(bytes)) throw new Error('the file arrived damaged');
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(`${path}.tmp`, bytes);
      renameSync(`${path}.tmp`, path);
      return bytes;
    } catch (err) {
      signal.throwIfAborted();
      failure = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(
    `The Windows player couldn't be downloaded (${failure}). It's needed once, the first time you export an .exe. Check the internet connection and try again.`,
  );
}

async function download(
  url: string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<Uint8Array> {
  const response = await fetcher(url, { signal });
  if (!response.ok || !response.body) throw new Error(`the server answered ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks: Uint8Array[] = [];
  let received = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    received += chunk.length;
    if (total) onProgress(received / total);
  }
  return Buffer.concat(chunks);
}
