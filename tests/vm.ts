import { createRequire } from 'node:module';
import type { SbProject } from '@pyrite/compiler';

// Runs a compiled project in the same VM the preview and exported games use, without a
// window. Nothing is drawn, but every stamp and pen stroke a script makes is recorded.

interface VmTarget {
  isStage: boolean;
  sprite: { name: string };
  x: number;
  y: number;
  visible: boolean;
  variables: Record<string, { name: string; value: unknown }>;
}

interface Vm {
  runtime: {
    targets: VmTarget[];
    currentStepTime: number;
    _step: () => void;
    ioDevices: {
      keyboard: { postData: (data: { key: string; isDown: boolean }) => void };
      mouse: { postData: (data: Record<string, unknown>) => void };
      userData: { postData: (data: { username: string }) => void };
    };
  };
  attachRenderer: (renderer: unknown) => void;
  attachStorage: (storage: unknown) => void;
  loadProject: (json: string) => Promise<void>;
  setCompilerOptions: (options: { enabled: boolean }) => void;
  greenFlag: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface Stamp {
  costume: string;
  x: number;
  y: number;
  size: number;
}

// The few browser globals the bundle touches while it loads.
function stubBrowser(): void {
  const g = globalThis as Record<string, unknown>;
  if (g['document']) return;
  const element = (): Record<string, unknown> => ({
    style: {},
    appendChild: () => undefined,
    addEventListener: () => undefined,
    setAttribute: () => undefined,
    getContext: () => null,
  });
  g['window'] = g;
  g['self'] = g;
  g['addEventListener'] = () => undefined;
  g['document'] = {
    createElement: element,
    createElementNS: element,
    addEventListener: () => undefined,
    head: element(),
    body: element(),
    baseURI: 'http://localhost/',
  };
}

// Answers everything the VM asks of a renderer with harmless values.
function fakeRenderer(stamps: Stamp[], find: (drawable: number) => VmTarget | undefined) {
  let next = 0;
  const known: Record<string, unknown> = {
    createDrawable: () => next++,
    createPenSkin: () => next++,
    createSVGSkin: () => next++,
    createBitmapSkin: () => next++,
    getCurrentSkinSize: () => [10, 10],
    getSkinSize: () => [10, 10],
    getSkinRotationCenter: () => [5, 5],
    getNativeSize: () => [480, 360],
    getBounds: () => ({ left: -5, right: 5, top: 5, bottom: -5, width: 10, height: 10 }),
    getBoundsForBubble: () => ({ left: -5, right: 5, top: 5, bottom: -5, width: 10, height: 10 }),
    getFencedPositionOfDrawable: (_id: number, position: [number, number]) => position,
    isTouchingColor: () => false,
    isTouchingDrawables: () => false,
    penClear: () => stamps.splice(0),
    penStamp: (_skin: number, drawable: number) => {
      const t = find(drawable) as unknown as {
        x: number;
        y: number;
        size: number;
        currentCostume: number;
        sprite: { costumes: { name: string }[] };
      };
      const costume = t.sprite.costumes[t.currentCostume]?.name ?? '';
      stamps.push({ costume, x: t.x, y: t.y, size: t.size });
    },
  };
  return new Proxy(known, {
    get: (target, key) => target[key as string] ?? (key === 'then' ? undefined : () => undefined),
  });
}

export class Game {
  readonly stamps: Stamp[] = [];
  private constructor(private readonly vm: Vm) {}

  // Costumes have no images here, and the VM warns about each one.
  private static quietly<T>(work: () => Promise<T>): Promise<T> {
    const { warn, error } = console;
    console.warn = console.error = () => undefined;
    return work().finally(() => Object.assign(console, { warn, error }));
  }

  static async load(project: SbProject): Promise<Game> {
    stubBrowser();
    const load = createRequire(import.meta.url);
    const { Packages } = load('@turbowarp/scaffolding') as { Packages: { VM: new () => Vm } };
    const vm = new Packages.VM();
    const game = new Game(vm);
    const find = (drawable: number) =>
      vm.runtime.targets.find((t) => (t as unknown as { drawableID: number }).drawableID === drawable);
    vm.attachRenderer(fakeRenderer(game.stamps, find));
    vm.runtime.currentStepTime = 1000 / 30;
    await Game.quietly(() => vm.loadProject(JSON.stringify(project)));
    return game;
  }

  start(): this {
    this.vm.greenFlag();
    return this;
  }

  // Runs whole frames, as fast as they compute.
  frames(count: number): this {
    for (let i = 0; i < count; i++) this.vm.runtime._step();
    return this;
  }

  key(key: string, isDown: boolean): this {
    this.vm.runtime.ioDevices.keyboard.postData({ key, isDown });
    return this;
  }

  mouse(x: number, y: number, isDown: boolean): this {
    const data = { x: x + 240, y: 180 - y, canvasWidth: 480, canvasHeight: 360, isDown };
    this.vm.runtime.ioDevices.mouse.postData(data);
    return this;
  }

  username(username: string): this {
    this.vm.runtime.ioDevices.userData.postData({ username });
    return this;
  }

  // A variable or list, by its Scratch name, from the stage or a sprite.
  get(name: string, sprite?: string): unknown {
    const target = this.vm.runtime.targets.find((t) => (sprite ? t.sprite.name === sprite : t.isStage));
    const found = Object.values(target?.variables ?? {}).find((v) => v.name === name);
    if (!found) throw new Error(`no variable ${name}`);
    return found.value;
  }
}
