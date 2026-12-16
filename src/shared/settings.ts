export type ThemePreference = 'dark' | 'light' | 'system';

export interface Settings {
  theme: ThemePreference;
  editorFontSize: number;
  tabSize: number;
  blocksZoom: number;
  autosaveSeconds: number;
  pythonPath: string;
  defaultProjectFolder: string;
  checkForUpdates: boolean;
}

export function defaultSettings(documentsDir: string): Settings {
  return {
    theme: 'system',
    editorFontSize: 13,
    tabSize: 4,
    blocksZoom: 0.8,
    autosaveSeconds: 5,
    pythonPath: '',
    defaultProjectFolder: `${documentsDir}\\Pyrite Projects`,
    checkForUpdates: false,
  };
}
