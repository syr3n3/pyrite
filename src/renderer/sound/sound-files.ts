import { SONG_RATE, formatSong, isSongPath, parseSong, renderSong, type Song } from '@shared/audio/song';
import { encodeWav } from '@shared/audio/wav';
import type { ProjectSnapshot, TargetRef } from '@shared/project';
import { addSound, patchSound, soundsOf, uniqueName } from '../state/model-actions';
import { onFileSaved, useProjectStore } from '../state/project-store';

// Generated sounds as project files. Effects are written once as WAV files; songs are kept as
// .pysong files in music/ and written to a WAV in assets/music each time they are saved.

const project = () => useProjectStore.getState();

export const MUSIC_FOLDER = 'music/';

export const slug = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'sound';

export function freePath(folder: string, base: string, ending: string, snapshot: ProjectSnapshot): string {
  const taken = new Set(snapshot.files.map((f) => f.path.toLowerCase()));
  for (let n = 1; ; n++) {
    const path = `${folder}${n === 1 ? base : `${base}-${n}`}${ending}`;
    if (!taken.has(path.toLowerCase())) return path;
  }
}

export const songWavPath = (path: string): string =>
  `assets/music/${path.slice(path.lastIndexOf('/') + 1).replace(/\.pysong$/i, '')}.wav`;

export const targetName = (t: TargetRef): string => (t.kind === 'stage' ? 'the Stage' : t.name);

export function targetsOf(snapshot: ProjectSnapshot): TargetRef[] {
  return [{ kind: 'stage' }, ...snapshot.sprites.map((s): TargetRef => ({ kind: 'sprite', name: s.name }))];
}

export const targetKey = (t: TargetRef): string => (t.kind === 'stage' ? 'stage' : `sprite:${t.name}`);

export function targetFromKey(key: string): TargetRef {
  return key === 'stage' ? { kind: 'stage' } : { kind: 'sprite', name: key.slice('sprite:'.length) };
}

// Writes samples as a WAV in assets/sounds and adds it to a sprite or the stage.
export async function addGeneratedSound(
  name: string,
  data: Float32Array,
  rate: number,
  target: TargetRef,
): Promise<string> {
  const snapshot = project().snapshot;
  if (!snapshot) throw new Error('no project is open.');
  const file = freePath('assets/sounds/', slug(name), '.wav', snapshot);
  await window.pyrite.invoke('project:writeBytes', file, encodeWav({ data, rate }));
  await project().refresh();
  const fresh = project().snapshot ?? snapshot;
  const soundName = uniqueName(
    name,
    soundsOf(fresh, target).map((s) => s.name),
  );
  addSound(target, { name: soundName, file, rate, sampleCount: data.length });
  return soundName;
}

// Writes a song's WAV, and updates the length of every sound that plays it.
export async function exportSong(path: string, song: Song): Promise<{ file: string; sampleCount: number }> {
  const data = renderSong(song, SONG_RATE);
  const file = songWavPath(path);
  await window.pyrite.invoke('project:writeBytes', file, encodeWav({ data, rate: SONG_RATE }));
  await project().refresh();
  const snapshot = project().snapshot;
  if (snapshot) {
    for (const target of targetsOf(snapshot)) {
      soundsOf(snapshot, target).forEach((s, i) => {
        if (s.file === file && s.sampleCount !== data.length) {
          patchSound(target, i, { rate: SONG_RATE, sampleCount: data.length });
        }
      });
    }
  }
  return { file, sampleCount: data.length };
}

export async function addSongTo(path: string, song: Song, target: TargetRef): Promise<string> {
  const { file, sampleCount } = await exportSong(path, song);
  const snapshot = project().snapshot;
  if (!snapshot) throw new Error('no project is open.');
  const existing = soundsOf(snapshot, target).find((s) => s.file === file);
  if (existing) return existing.name;
  const base = path.slice(path.lastIndexOf('/') + 1).replace(/\.pysong$/i, '');
  const name = uniqueName(
    base,
    soundsOf(snapshot, target).map((s) => s.name),
  );
  addSound(target, { name, file, rate: SONG_RATE, sampleCount });
  return name;
}

export async function newSongFile(name: string, song: Song): Promise<string> {
  const snapshot = project().snapshot;
  if (!snapshot) throw new Error('no project is open.');
  const path = freePath(MUSIC_FOLDER, slug(name), '.pysong', snapshot);
  await window.pyrite.invoke('project:writeText', path, formatSong(song));
  await project().refresh();
  await project().openFile(path);
  return path;
}

onFileSaved((path, text) => (isSongPath(path) ? exportSong(path, parseSong(text)).then(() => undefined) : undefined));
