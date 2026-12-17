import type { ExtensionBlock } from '@shared/extensions';

// What extension blocks say, by the function they call. Kept apart from the block definitions
// so the extensions list can fill it without loading Blockly.

const labels = new Map<string, ExtensionBlock>();

export function setExtensionLabels(blocks: ExtensionBlock[]): void {
  labels.clear();
  for (const b of blocks) labels.set(b.function, b);
}

export const extensionLabel = (name: string): ExtensionBlock | undefined => labels.get(name);
