/// <reference types="@turbowarp/types" />

// Scaffolding ships these declarations, but its package.json "exports" hides them from
// TypeScript's resolver, so they are restated here.
declare module '@turbowarp/scaffolding' {
  import type VM from 'scratch-vm';

  class Scaffolding {
    width: number;
    height: number;
    resizeMode: 'preserve-ratio' | 'dynamic-resize' | 'stretch';
    editableLists: boolean;
    shouldConnectPeripherals: boolean;
    usePackagedRuntime: boolean;
    appendTo(element: HTMLElement): void;
    relayout(): void;
    setup(): void;
    setUsername(username: string): void;
    loadProject(project: ArrayBuffer | Uint8Array): Promise<void>;
    start(): void;
    greenFlag(): void;
    stopAll(): void;
    vm: VM;
  }
}
