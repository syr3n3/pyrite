import { create } from 'zustand';
import type { ExtensionBlock, ExtensionInfo } from '@shared/extensions';
import { setExtensionLibraries } from '@shared/libraries';
import type { ReadyMade } from '@shared/ready-made';
import { setExtensionLabels } from '../blocks/extension-labels';
import { errorText } from '../state/errors';

// The extensions Pyrite has, installed or kept in the open project. Loading them also tells the
// editor which libraries scripts can import.

interface ExtensionsState {
  list: ExtensionInfo[];
  open: boolean;
  message: string | null;
  load: () => Promise<void>;
  setOpen: (open: boolean) => void;
  install: () => Promise<void>;
  setEnabled: (id: string, enabled: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export const useExtensions = create<ExtensionsState>((set, get) => {
  const attempt = async (action: () => Promise<string | null>) => {
    try {
      const message = await action();
      await get().load();
      set({ message });
    } catch (err) {
      set({ message: errorText(err) });
    }
  };
  return {
    list: [],
    open: false,
    message: null,
    load: async () => {
      const list = await window.pyrite.invoke('extensions:list');
      setExtensionLibraries(Object.assign({}, ...list.map((e) => e.libraries)) as Record<string, string>);
      setExtensionLabels(extensionBlocks(list).flatMap((g) => g.blocks));
      set({ list });
    },
    setOpen: (open) => set({ open, message: null }),
    install: () =>
      attempt(async () => {
        const name = await window.pyrite.invoke('extensions:install');
        return name ? `Installed ${name}.` : null;
      }),
    setEnabled: (id, enabled) =>
      attempt(async () => {
        await window.pyrite.invoke('extensions:setEnabled', id, enabled);
        return null;
      }),
    remove: (id) =>
      attempt(async () => {
        const name = get().list.find((e) => e.manifest.id === id)?.manifest.name ?? id;
        await window.pyrite.invoke('extensions:remove', id);
        return `Removed ${name}.`;
      }),
  };
});

// What extensions in use add, for the rest of the editor.
export const usable = (list: ExtensionInfo[]): ExtensionInfo[] => list.filter((e) => e.enabled || e.inProject);

export function extensionBlocks(
  list: ExtensionInfo[],
): { extension: string; library: string[]; blocks: ExtensionBlock[] }[] {
  return usable(list)
    .filter((e) => e.manifest.blocks.length)
    .map((e) => ({ extension: e.manifest.name, library: Object.keys(e.libraries), blocks: e.manifest.blocks }));
}

const isSpriteScript = (source: string) => /^# pyrite: sprite\b/m.test(source.split('\n', 3).join('\n'));

// Extension scripts, shown beside the ready-made ones.
export function extensionScripts(list: ExtensionInfo[]): (ReadyMade & { extension: string })[] {
  return usable(list).flatMap((e) =>
    Object.entries(e.scripts).map(([path, source]) => {
      const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/i, '');
      const sprite = isSpriteScript(source);
      const description = /^#\s*(.+)$/m.exec(source.replace(/^# pyrite:.*\n/m, ''))?.[1] ?? '';
      return {
        id: name,
        title: name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
        description,
        kind: sprite ? ('sprite' as const) : ('module' as const),
        source: sprite ? source.replace(/^# pyrite: sprite=.*\n/m, '') : source,
        extension: e.manifest.id,
      };
    }),
  );
}
