// The parts of @turbowarp/packager that Pyrite uses. The package ships no types.
declare module '@turbowarp/packager' {
  // An image file, only ever handed back to the packager.
  interface Image {
    readAsBuffer(): Uint8Array;
  }
  interface Options {
    turbo: boolean;
    interpolation: boolean;
    framerate: number;
    highQualityPen: boolean;
    maxClones: number;
    fencing: boolean;
    miscLimits: boolean;
    stageWidth: number;
    stageHeight: number;
    autoplay: boolean;
    projectId: string;
    target: 'html' | 'electron-win64';
    appearance: { background: string; foreground: string; accent: string };
    loadingScreen: { progressBar: boolean; text: string };
    app: { icon: Image | null; packageName: string; windowTitle: string; windowMode: string };
    cloudVariables: { mode: 'ws' | 'local' | '' };
  }
  export class Packager {
    project: unknown;
    options: Options;
    computeWindowSize(): { width: number; height: number };
    fetchLargeAsset(name: string, type: string): Promise<unknown>;
    package(): Promise<{ data: Uint8Array; type: string; filename: string }>;
  }
  const api: {
    Packager: typeof Packager;
    Image: new (mimeType: string, data: Uint8Array) => Image;
    loadProject(data: Uint8Array, onProgress: (type: string, a: number, b: number) => void): Promise<unknown>;
  };
  export default api;
}
