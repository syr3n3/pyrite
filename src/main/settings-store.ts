import { app } from 'electron';
import { join } from 'node:path';
import { defaultSettings, type Settings } from '@shared/settings';
import { readJson, writeJsonAtomic } from './json-file';

export class SettingsStore {
  private readonly path = join(app.getPath('userData'), 'settings.json');
  private current: Settings;

  constructor() {
    this.current = readJson(this.path, defaultSettings(app.getPath('documents')));
  }

  get(): Settings {
    return this.current;
  }

  update(patch: Partial<Settings>): Settings {
    this.current = { ...this.current, ...patch };
    writeJsonAtomic(this.path, this.current);
    return this.current;
  }
}
