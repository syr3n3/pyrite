import * as Scaffolding from '@turbowarp/scaffolding';
import type { SourceMap } from '@pyrite/compiler';
import { isInternalVariable, type FromFrame, type PreviewSettings, type ToFrame, type VariableValue } from './protocol';

// The preview frame: runs a compiled project in TurboWarp and reports what happens back to
// the editor. The editor owns all the UI around the stage.

type VM = Scaffolding.Scaffolding['vm'];
type Primitive = (args: Record<string, unknown>, util: { target: RuntimeTarget; thread: Thread }) => unknown;

interface RuntimeVariable {
  name: string;
  type: string;
  value: unknown;
  _monitorUpToDate?: boolean;
}

interface RuntimeTarget {
  isOriginal: boolean;
  isStage: boolean;
  getName(): string;
  variables: Record<string, RuntimeVariable>;
  sprite: { costumes: { name: string }[] };
  lookupOrCreateList(id: string, name: string): RuntimeVariable;
}

interface Thread {
  topBlock: string;
  peekStack(): string;
  peekStackFrame(): { warpMode: boolean } | null;
}

interface Runtime {
  targets: RuntimeTarget[];
  threads: Thread[];
  _cloneCounter: number;
  _primitives: Record<string, Primitive>;
  getTargetForStage(): RuntimeTarget;
  on(event: string, listener: () => void): void;
}

const LOG_LIST = '__pyrite_log';
const VARIABLE_INTERVAL_MS = 100;
const PERF_INTERVAL_MS = 500;
// A warp (no_refresh) script that holds a frame this long is almost certainly stuck.
const STUCK_FRAME_MS = 1000;
const PICTURE_WIDTH = 120;
// By now most games are past their first empty frame.
const PICTURE_DELAY_MS = 3000;

let scaffolding: Scaffolding.Scaffolding | null = null;
let size = '';
let sourceMap: SourceMap = {};
let lastVariables = '';
let pictureTimer: ReturnType<typeof setTimeout> | undefined;
const reported = new Set<string>();

const post = (message: FromFrame) => parent.postMessage(message, '*');
const runtimeOf = (vm: VM) => vm.runtime as unknown as Runtime;

function warn(message: string, blockId: string | undefined) {
  const key = `${blockId ?? ''}:${message}`;
  if (reported.has(key)) return;
  reported.add(key);
  const origin = blockId ? sourceMap[blockId] : undefined;
  post({
    type: 'warning',
    warning: origin ? { message, file: origin.file, line: origin.span.line, col: origin.span.col } : { message },
  });
}

// Scratch reports out-of-range reads and unknown costumes by quietly doing nothing.
// With checks on, the interpreter runs every block, so these wrappers can say where.
function installChecks(runtime: Runtime) {
  const wrap = (opcode: string, check: Primitive) => {
    const original = runtime._primitives[opcode];
    if (!original) return;
    runtime._primitives[opcode] = (args, util) => {
      check(args, util);
      return original(args, util);
    };
  };
  const listIndex: Primitive = (args, util) => {
    const ref = args['LIST'] as { id: string; name: string };
    const list = util.target.lookupOrCreateList(ref.id, ref.name);
    const length = (list.value as unknown[]).length;
    const raw = args['INDEX'];
    if (raw === 'last' || raw === 'random' || raw === 'all') return;
    const n = Math.floor(Number(raw));
    if (Number.isNaN(n) || (n >= 1 && n <= length)) return;
    warn(
      `Position ${n - 1} is outside the list "${ref.name}", which has ${length} item${length === 1 ? '' : 's'}. Scratch reads it as empty instead of stopping.`,
      util.thread.peekStack(),
    );
  };
  wrap('data_itemoflist', listIndex);
  wrap('data_replaceitemoflist', listIndex);
  const costume =
    (kind: 'costume' | 'backdrop', input: string): Primitive =>
    (args, util) => {
      const value = args[input];
      if (typeof value !== 'string' || /^(next|previous|random) (costume|backdrop)$/.test(value)) return;
      if (value.trim() !== '' && !Number.isNaN(Number(value))) return;
      const target = kind === 'backdrop' ? runtime.getTargetForStage() : util.target;
      if (target.sprite.costumes.some((c) => c.name === value)) return;
      warn(`There is no ${kind} called "${value}", so nothing changed.`, util.thread.peekStack());
    };
  wrap('looks_switchcostumeto', costume('costume', 'COSTUME'));
  wrap('looks_switchbackdropto', costume('backdrop', 'BACKDROP'));
}

function streamLog(runtime: Runtime) {
  // Stopping before a project has loaded leaves no stage to read.
  const stage = runtime.getTargetForStage() as Runtime['targets'][number] | undefined;
  if (!stage) return;
  const list = Object.values(stage.variables).find((v) => v.type === 'list' && v.name === LOG_LIST);
  const items = list?.value as unknown[] | undefined;
  if (!list || !items?.length) return;
  post({ type: 'log', lines: items.map(String) });
  list.value = [];
  list._monitorUpToDate = false;
}

function variables(runtime: Runtime): VariableValue[] {
  const values: VariableValue[] = [];
  for (const t of runtime.targets) {
    if (!t.isOriginal) continue;
    for (const v of Object.values(t.variables)) {
      if (isInternalVariable(v.name) || (v.type !== '' && v.type !== 'list')) continue;
      const target = t.isStage ? 'Stage' : t.getName();
      if (v.type === 'list') {
        const items = v.value as unknown[];
        const shown = items.slice(0, 20).map(String).join(', ');
        values.push({
          target,
          name: v.name,
          value: `[${shown}${items.length > 20 ? ', ...' : ''}]`,
          length: items.length,
        });
      } else values.push({ target, name: v.name, value: String(v.value) });
    }
  }
  return values;
}

function watch(vm: VM) {
  const runtime = runtimeOf(vm);
  let frameStart = 0;
  let frames = 0;
  let busy = 0;
  let windowStart = performance.now();
  runtime.on('BEFORE_EXECUTE', () => {
    frameStart = performance.now();
  });
  runtime.on('AFTER_EXECUTE', () => {
    const now = performance.now();
    const took = now - frameStart;
    frames++;
    busy += took;
    streamLog(runtime);
    if (took > STUCK_FRAME_MS) {
      for (const thread of runtime.threads) {
        if (thread.peekStackFrame()?.warpMode) {
          warn(
            `A no_refresh function ran for ${Math.round(took)} ms without finishing, which freezes the game. Check its loops can end.`,
            thread.topBlock,
          );
        }
      }
    }
    if (now - windowStart >= PERF_INTERVAL_MS) {
      const seconds = (now - windowStart) / 1000;
      post({
        type: 'perf',
        stats: {
          fps: Math.round(frames / seconds),
          frameMs: frames ? busy / frames : 0,
          clones: runtime._cloneCounter,
          threads: runtime.threads.length,
        },
      });
      frames = 0;
      busy = 0;
      windowStart = now;
    }
  });
  setInterval(() => {
    const values = variables(runtime);
    const key = JSON.stringify(values);
    if (key === lastVariables) return;
    lastVariables = key;
    post({ type: 'variables', values });
  }, VARIABLE_INTERVAL_MS);
}

// The stage size can only be set before setup, so a new size means a new runtime.
function runtimeFor(settings: PreviewSettings): Scaffolding.Scaffolding {
  const key = `${settings.width}x${settings.height}:${settings.checks}`;
  if (scaffolding && key === size) return scaffolding;
  scaffolding?.stopAll();
  document.body.replaceChildren();
  const s = new Scaffolding.Scaffolding();
  s.width = settings.width;
  s.height = settings.height;
  s.resizeMode = 'preserve-ratio';
  s.editableLists = false;
  s.shouldConnectPeripherals = false;
  s.setup();
  s.appendTo(document.body);
  if (settings.checks) installChecks(runtimeOf(s.vm));
  watch(s.vm);
  scaffolding = s;
  size = key;
  return s;
}

// The renderer hands over the next frame it draws.
function takePicture(vm: VM) {
  vm.renderer.requestSnapshot((url) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = PICTURE_WIDTH;
      canvas.height = Math.round((PICTURE_WIDTH * image.height) / image.width);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      post({ type: 'picture', url: canvas.toDataURL('image/jpeg', 0.8) });
    };
    image.src = url;
  });
}

async function load(sb3: ArrayBuffer, settings: PreviewSettings) {
  const s = runtimeFor(settings);
  const vm = s.vm;
  vm.setFramerate(settings.fps);
  vm.setTurboMode(settings.turbo);
  vm.setCompilerOptions({ enabled: !settings.checks });
  vm.setRuntimeOptions({
    maxClones: settings.removeLimits ? Infinity : 300,
    fencing: !settings.removeLimits,
    miscLimits: !settings.removeLimits,
  });
  vm.renderer.setUseHighQualityRender(settings.highQualityPen);
  reported.clear();
  lastVariables = '';
  await s.loadProject(sb3);
  s.start();
  s.greenFlag();
  // A game with no scripts left running still answers key presses and clicks, so it counts
  // as running until it is stopped.
  post({ type: 'started' });
  clearTimeout(pictureTimer);
  pictureTimer = setTimeout(() => takePicture(vm), PICTURE_DELAY_MS);
}

function stop() {
  if (!scaffolding) return;
  clearTimeout(pictureTimer);
  scaffolding.stopAll();
  // Halts the frame loop too, so hats stop firing and the last frame stays on the stage.
  scaffolding.vm.stop();
  streamLog(runtimeOf(scaffolding.vm));
  post({ type: 'stopped' });
}

window.addEventListener('message', (event: MessageEvent<ToFrame>) => {
  if (event.source !== parent) return;
  const message = event.data;
  switch (message.type) {
    case 'load':
      sourceMap = message.sourceMap;
      load(message.sb3, message.settings).catch((err: unknown) =>
        post({ type: 'error', message: err instanceof Error ? err.message : String(err) }),
      );
      return;
    case 'stop':
      stop();
      return;
    case 'turbo':
      scaffolding?.vm.setTurboMode(message.on);
      return;
  }
});

// The keyboard goes to the game while it's clicked, but F5 should still restart it and Ctrl+S
// still save. Scratch games can't use either.
window.addEventListener(
  'keydown',
  (e) => {
    if (!/^F\d+$/.test(e.key) && !((e.ctrlKey || e.metaKey) && e.key.length === 1)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const { key, ctrlKey, shiftKey, altKey } = e;
    post({ type: 'shortcut', key, ctrlKey, shiftKey, altKey });
  },
  true,
);

post({ type: 'ready' });
