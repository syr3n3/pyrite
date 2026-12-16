import { useProjectStore } from './project-store';

// Restarts into the downloaded version. If something can't be saved, the project stays open with
// the reason showing, and the update waits.
export async function installUpdate(): Promise<void> {
  const unsaved = await useProjectStore.getState().saveAll();
  if (!unsaved.length) await window.pyrite.invoke('updates:install');
}
