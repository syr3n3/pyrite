import { createRequire } from 'node:module';
import type { SbProject } from '@pyrite/compiler';

// Runs a compiled project in the same VM the preview and exported games use, without a
// window. Nothing is drawn, but every stamp and pen stroke a script makes is recorded.

interface VmTarget {
  isStage: boolean;
  isOriginal: boolean;
  sprite: { name: string };
  x: number;
  y: number;
  visible: boolean;
  currentCostume: number;
  getCostumes: () => { name: string }[];
  variables: Record<string, { name: string; value: unknown }>;
}

type Primitive = (
  args: Record<string, unknown>,
  util: { target: { lookupOrCreateList: (id: string, name: string) => { value: unknown[] } } },
) => unknown;

interface Vm {
  runtime: {
    _primitives: Record<string, Primitive>;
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
function fakeRenderer(
  stamps: Stamp[],
  find: (drawable: number) => VmTarget | undefined,
  touching: (a: VmTarget, b: VmTarget) => boolean,
) {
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
    isTouchingDrawables: (drawable: number, others: number[]) => {
      const self = find(drawable);
      return others.some((o) => {
        const other = find(o);
        return !!self && !!other?.visible && touching(self, other);
      });
    },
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
  // With checks on, every read past the end of a list, as the preview reports them.
  readonly listProblems: string[] = [];
  // Sprites closer than this count as touching. Nothing is drawn, so shapes aren't known.
  touchDistance = 0;
  private readonly variables = new Map<string, { value: unknown }>();
  private constructor(private readonly vm: Vm) {}

  // checks runs every block in the interpreter, as the preview's checks do, so list reads can
  // be watched.
  static async load(project: SbProject, { checks = false } = {}): Promise<Game> {
    stubBrowser();
    const load = createRequire(import.meta.url);
    const { Packages } = load('@turbowarp/scaffolding') as { Packages: { VM: new () => Vm } };
    const vm = new Packages.VM();
    const game = new Game(vm);
    const find = (drawable: number) =>
      vm.runtime.targets.find((t) => (t as unknown as { drawableID: number }).drawableID === drawable);
    const near = (a: VmTarget, b: VmTarget): boolean => Math.hypot(a.x - b.x, a.y - b.y) < game.touchDistance;
    vm.attachRenderer(fakeRenderer(game.stamps, find, near));
    vm.runtime.currentStepTime = 1000 / 30;
    if (checks) {
      vm.setCompilerOptions({ enabled: false });
      for (const opcode of ['data_itemoflist', 'data_replaceitemoflist']) {
        const original = vm.runtime._primitives[opcode] as Primitive;
        vm.runtime._primitives[opcode] = (args, util) => {
          const ref = args['LIST'] as { id: string; name: string };
          const length = util.target.lookupOrCreateList(ref.id, ref.name).value.length;
          const n = Math.floor(Number(args['INDEX']));
          if (!['last', 'random', 'all'].includes(String(args['INDEX'])) && !(n >= 1 && n <= length)) {
            game.listProblems.push(`${ref.name}[${n - 1}]`);
          }
          return original(args, util);
        };
      }
    }
    await vm.loadProject(JSON.stringify(project));
    return game;
  }

  // Runs every script one step per frame, as a game whose stage changes every frame does.
  // Needed with a fake clock: otherwise the VM keeps stepping scripts until it sees time pass.
  steady(): this {
    let ticks = 0;
    const sequencer = (this.vm.runtime as unknown as { sequencer: { timer: unknown } }).sequencer;
    sequencer.timer = {
      start: () => (ticks = 0),
      // The VM steps scripts again while this says time is left in the frame.
      timeElapsed: () => (ticks++ ? Infinity : 0),
    };
    return this;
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

  set(name: string, value: unknown): this {
    this.variable(name).value = value;
    return this;
  }

  // A variable or list, by its Scratch name, from the stage or a sprite.
  get(name: string, sprite?: string): unknown {
    return this.variable(name, sprite).value;
  }

  // The name of the costume a sprite, or one of its clones, is wearing.
  costume(sprite: string | VmTarget): string {
    const target =
      typeof sprite === 'string'
        ? this.vm.runtime.targets.find((t) => t.sprite.name === sprite && t.isOriginal)
        : sprite;
    if (!target) throw new Error(`no sprite ${String(sprite)}`);
    return target.getCostumes()[target.currentCostume]?.name ?? '';
  }

  // A sprite's position and whether it shows.
  sprite(name: string): { x: number; y: number; visible: boolean } {
    const target = this.vm.runtime.targets.find((t) => t.sprite.name === name && t.isOriginal);
    if (!target) throw new Error(`no sprite ${name}`);
    return { x: target.x, y: target.y, visible: target.visible };
  }

  clones(sprite: string): VmTarget[] {
    return this.vm.runtime.targets.filter((t) => t.sprite.name === sprite && !t.isOriginal);
  }

  private variable(name: string, sprite = ''): { value: unknown } {
    const key = `${sprite}/${name}`;
    const known = this.variables.get(key);
    if (known) return known;
    const target = this.vm.runtime.targets.find((t) => (sprite ? t.sprite.name === sprite : t.isStage));
    const found = Object.values(target?.variables ?? {}).find((v) => v.name === name);
    if (!found) throw new Error(`no variable ${name}`);
    this.variables.set(key, found);
    return found;
  }
}
