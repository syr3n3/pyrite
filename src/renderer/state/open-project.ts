import type { NewProjectOptions } from '@shared/project';
import { errorText } from './errors';
import { useProjectStore } from './project-store';

// Opens a project and switches to the editor. Returns an error message, or null on success.
export async function openProject(path: string): Promise<string | null> {
  const { snapshot, saveAll } = useProjectStore.getState();
  if (snapshot?.manifestPath.toLowerCase() === path.toLowerCase()) return null;
  try {
    const unsaved = snapshot ? await saveAll() : [];
    if (unsaved.length) return `The open project couldn't be saved: ${unsaved.join(', ')}.`;
    useProjectStore.getState().open(await window.pyrite.invoke('project:open', path));
    return null;
  } catch (err) {
    return errorText(err);
  }
}

export async function importProject(path: string): Promise<string | null> {
  try {
    useProjectStore.getState().open(await window.pyrite.invoke('project:import', path));
    return null;
  } catch (err) {
    return errorText(err);
  }
}

export async function createProject(options: NewProjectOptions): Promise<string | null> {
  try {
    useProjectStore.getState().open(await window.pyrite.invoke('project:create', options));
    return null;
  } catch (err) {
    return errorText(err);
  }
}

// Copies an example into the default project folder and opens the copy.
export async function openExample(id: string): Promise<string | null> {
  try {
    useProjectStore.getState().open(await window.pyrite.invoke('project:example', id));
    return null;
  } catch (err) {
    return errorText(err);
  }
}
