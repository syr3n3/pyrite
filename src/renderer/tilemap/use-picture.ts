import { useEffect, useState } from 'react';
import { useProjectStore } from '../state/project-store';

// A tileset's picture, ready to draw tiles from.
export interface Picture {
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

const cache = new Map<string, Promise<Picture>>();

function load(path: string, stamp: string): Promise<Picture> {
  const key = `${path}|${stamp}`;
  let found = cache.get(key);
  if (!found) {
    found = window.pyrite
      .invoke('project:readBytes', path)
      .then((bytes) => createImageBitmap(new Blob([bytes.slice()])))
      .then((bitmap) => ({ bitmap, width: bitmap.width, height: bitmap.height }));
    cache.set(key, found);
  }
  return found;
}

// The picture at a project path, loaded again when the file changes. Null while loading, or
// when it can't be read.
export function usePicture(path: string | undefined): { picture: Picture | null; error: string | null } {
  const file = useProjectStore((s) => s.snapshot?.files.find((f) => f.path === path));
  const stamp = file ? `${file.modified}:${file.size}` : '';
  const [state, setState] = useState<{ key: string; picture: Picture | null; error: string | null }>({
    key: '',
    picture: null,
    error: null,
  });
  const key = `${path}|${stamp}`;

  useEffect(() => {
    if (!path || !stamp) return;
    let live = true;
    load(path, stamp).then(
      (picture) => live && setState({ key, picture, error: null }),
      () => live && setState({ key, picture: null, error: `${path} couldn't be read as a picture.` }),
    );
    return () => {
      live = false;
    };
  }, [key, path, stamp]);

  if (!path) return { picture: null, error: 'The tileset has no picture yet.' };
  if (!file) return { picture: null, error: `${path} isn't in the project.` };
  return state.key === key ? { picture: state.picture, error: state.error } : { picture: null, error: null };
}

export const TAG_COLOURS: Record<string, string> = {
  solid: '#e5534b',
  'one-way': '#e8a23a',
  hazard: '#d7336c',
  ladder: '#4aa3df',
};
const CUSTOM_COLOURS = ['#9b7bd4', '#3fb68b', '#c98bdb', '#7fb3d5', '#d4a35b'];

export const tagColour = (tag: string, customTags: string[]): string =>
  TAG_COLOURS[tag] ?? CUSTOM_COLOURS[Math.max(0, customTags.indexOf(tag)) % CUSTOM_COLOURS.length] ?? '#9b7bd4';
