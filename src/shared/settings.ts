export type ThemePreference = 'dark' | 'light' | 'system';

export const UI_SCALES = [0.8, 0.9, 1, 1.1, 1.25, 1.5];

export interface Settings {
  theme: ThemePreference;
  editorFontSize: number;
  tabSize: number;
  blocksZoom: number;
  autosaveSeconds: number;
  pythonPath: string;
  // Manifest paths of projects whose generator scripts run before every export.
  generatorProjects: string[];
  defaultProjectFolder: string;
  // Looks for new versions on GitHub and downloads them.
  autoUpdate: boolean;
  // How large everything is drawn, where 1 is normal.
  uiScale: number;
  // The version that ran last, to know when there is news to show.
  lastVersion: string;
}

export function defaultSettings(documentsDir: string): Settings {
  return {
    theme: 'system',
    editorFontSize: 13,
    tabSize: 4,
    blocksZoom: 0.8,
    autosaveSeconds: 5,
    pythonPath: '',
    generatorProjects: [],
    defaultProjectFolder: `${documentsDir}\\Pyrite Projects`,
    autoUpdate: true,
    uiScale: 1,
    lastVersion: '',
  };
}
