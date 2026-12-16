import { useEffect, useState } from 'react';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';

export interface LoadedAsset {
  bytes: Uint8Array | null;
  // For showing the file in the page. Valid until the file changes or the viewer closes.
  url: string | null;
  size: number;
  error: string | null;
}

// Reads a project file, again whenever it changes on disk.
export function useAsset(path: string): LoadedAsset {
  const file = useProjectStore((s) => s.snapshot?.files.find((f) => f.path === path));
  const [state, setState] = useState<Omit<LoadedAsset, 'size'>>({ bytes: null, url: null, error: null });
  const modified = file?.modified;
  useEffect(() => {
    let current = true;
    let url: string | null = null;
    window.pyrite.invoke('project:readBytes', path).then(
      (bytes) => {
        if (!current) return;
        // Browsers only draw SVG when told that's what it is; other formats are recognised.
        url = URL.createObjectURL(new Blob([bytes.slice()], /\.svg$/i.test(path) ? { type: 'image/svg+xml' } : {}));
        setState({ bytes, url, error: null });
      },
      (err: unknown) => {
        if (current) setState({ bytes: null, url: null, error: errorText(err) });
      },
    );
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, modified]);
  return { ...state, size: file?.size ?? 0 };
}
