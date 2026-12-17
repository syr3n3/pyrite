import { DiagnosticBag, type Diagnostic, type Span } from '../diagnostics';
import { emitScripts, IdGenerator, type SbBlock, type SbComment, type SourceMap } from '../emit';
import { block, type Block, type ListSym, type ScalarValue, type VariableSym } from '../ir';
import type { CompileOptions, MonitorInput, ProjectInput, SpriteInput, TargetInput } from './input';
import type { FnContext } from './lower/context';
import { lowerBody } from './lower/stmt';
import { Program, type Declaration, type FunctionInfo, type Unit } from './program';
import { STAGE, Storage } from './storage';
import { didYouMean } from './suggest';
import { TargetCompiler } from './target';

export interface SbTarget {
  isStage: boolean;
  name: string;
  variables: Record<string, [string, ScalarValue] | [string, ScalarValue, true]>;
  lists: Record<string, [string, ScalarValue[]]>;
  broadcasts: Record<string, string>;
  blocks: Record<string, SbBlock>;
  comments: Record<string, SbComment>;
  currentCostume: number;
  costumes: unknown[];
  sounds: unknown[];
  volume: number;
  layerOrder: number;
  [key: string]: unknown;
}

export interface SbProject {
  targets: SbTarget[];
  monitors: unknown[];
  extensions: string[];
  meta: { semver: string; vm: string; agent: string };
}

export interface CompileResult {
  project: SbProject;
  diagnostics: Diagnostic[];
  sourceMap: SourceMap;
  declarations: Declaration[];
}

export const LOG_LIST = '__pyrite_log';
const INIT_MESSAGE = '__pyrite_init';
const START_MESSAGE = '__pyrite_start';
const CHANNEL = '__px:';
// Scratch pixels, with room for one to stay clear of the next.
const MONITOR_MARGIN = 5;
const VARIABLE_MONITOR_HEIGHT = 27;
const LIST_MONITOR_HEIGHT = 205;

export class ProjectCompiler {
  readonly program: Program;
  readonly storage: Storage;
  readonly extensions = new Set<string>();
  readonly options: Required<CompileOptions>;
  readonly usesBoot: boolean;
  readonly startMessage = START_MESSAGE;
  private readonly bags = new Map<string, DiagnosticBag>();
  private readonly trigNoted = new Set<string>();
  private readonly procIds = new Map<string, number>();
  private readonly channels = new Map<string, number>();
  private readonly targets: TargetCompiler[];

  constructor(readonly input: ProjectInput) {
    this.program = new Program(input);
    this.storage = new Storage(input.monitors);
    this.options = { print: input.options?.print ?? 'log' };
    // Top-level code in any file means globals need setting before scripts start,
    // so green-flag scripts wait for a start message the stage sends once that's done.
    this.usesBoot = this.program.units.some((u) => u.initCode.length > 0);
    this.targets = [
      new TargetCompiler(this, 'Stage', true, input.stage, 'stage'),
      ...input.sprites.map((s) => new TargetCompiler(this, s.name, false, s, `sprite:${s.name}`)),
    ];
  }

  bag(file: string): DiagnosticBag {
    let bag = this.bags.get(file);
    if (!bag) {
      bag = new DiagnosticBag(file);
      this.bags.set(file, bag);
    }
    return bag;
  }

  procId(info: FunctionInfo, target: string): string {
    const key = `${target}\u0000${info.qualified}`;
    let n = this.procIds.get(key);
    if (n === undefined) {
      n = this.procIds.size;
      this.procIds.set(key, n);
    }
    return `p${n.toString(36)}`;
  }

  noteTrigOnce(file: string): boolean {
    // Nobody has to know how a library works inside.
    const isLibrary = Object.values(this.input.modules ?? {}).some((m) => m.readOnly && m.path === file);
    if (isLibrary || this.trigNoted.has(file)) return false;
    this.trigNoted.add(file);
    return true;
  }

  logList(): ListSym {
    return this.storage.list(STAGE, LOG_LIST);
  }

  firstMessage(): string {
    return [...this.storage.broadcasts.keys()].find((name) => !name.startsWith('__p')) ?? 'message1';
  }

  moduleMembers(module: string): string[] {
    return [
      ...(this.program.functions.get(`module:${module}`)?.keys() ?? []),
      ...(this.program.moduleGlobals.get(module)?.keys() ?? []),
    ];
  }

  private targetInput(name: string): TargetInput | undefined {
    if (name === 'Stage') return this.input.stage;
    return this.input.sprites.find((s) => s.name === name);
  }

  checkAnimation(ctx: FnContext, span: Span, sprite: string, animation: string): void {
    const names = (this.targetInput(sprite) as SpriteInput | undefined)?.animations?.map((a) => a.name) ?? [];
    if (names.includes(animation)) return;
    ctx.error(
      span,
      'unknown-animation',
      `${sprite} has no animation called "${animation}".`,
      didYouMean(animation, names),
    );
  }

  costumeIndex(ctx: FnContext, span: Span, target: string, costume: string): string {
    const costumes = this.targetInput(target)?.costumes ?? [];
    const index = costumes.findIndex((c) => c.name === costume);
    if (index >= 0) return String(index + 1);
    ctx.error(
      span,
      'unknown-costume',
      `${target} has no costume called "${costume}".`,
      didYouMean(
        costume,
        costumes.map((c) => c.name),
      ),
    );
    return '1';
  }

  checkCostumeName(ctx: FnContext, span: Span, target: string, costume: string): void {
    const names = (this.targetInput(target)?.costumes ?? []).map((c) => c.name);
    if (names.includes(costume) || /^\d+$/.test(costume)) return;
    ctx.error(span, 'unknown-costume', `${target} has no costume called "${costume}".`, didYouMean(costume, names));
  }

  checkBackdropName(ctx: FnContext, span: Span, backdrop: string): void {
    const names = this.input.stage.costumes.map((c) => c.name);
    const special = ['next backdrop', 'previous backdrop', 'random backdrop'];
    if (names.includes(backdrop) || special.includes(backdrop) || /^\d+$/.test(backdrop)) return;
    ctx.error(span, 'unknown-backdrop', `The stage has no backdrop called "${backdrop}".`, didYouMean(backdrop, names));
  }

  checkSoundName(ctx: FnContext, span: Span, target: string, sound: string): void {
    const names = (this.targetInput(target)?.sounds ?? []).map((s) => s.name);
    if (names.includes(sound) || /^\d+$/.test(sound)) return;
    ctx.error(span, 'unknown-sound', `${target} has no sound called "${sound}".`, didYouMean(sound, names));
  }

  target(name: string): TargetCompiler {
    return this.targets.find((t) => t.name === name) as TargetCompiler;
  }

  // A message name no other cross-sprite command uses.
  channel(target: string, command: string): string {
    const base = `${CHANNEL}${target}:${command}`;
    const count = (this.channels.get(base) ?? 0) + 1;
    this.channels.set(base, count);
    return count === 1 ? base : `${base}#${count}`;
  }

  // A Local variable of another sprite, by the name written in its script.
  spriteVariable(ctx: FnContext, span: Span, sprite: string, name: string): VariableSym | null {
    const locals = this.program.spriteLocals.get(sprite);
    const decl = locals?.get(name);
    if (!decl) {
      ctx.error(
        span,
        'unknown-sprite-variable',
        `${sprite} has no Local variable called "${name}".`,
        didYouMean(name, locals?.keys() ?? []) ?? `Declare it in one of ${sprite}'s scripts: ${name}: Local[int] = 0`,
      );
      return null;
    }
    const resolved = ctx.declSymbol(decl);
    if (resolved.kind === 'var') return resolved.sym;
    ctx.error(
      span,
      'sprite-list',
      `"${name}" is a list, and Scratch can't reach another sprite's lists.`,
      'Make it a global list by removing Local[...].',
    );
    return null;
  }

  compile(): CompileResult {
    for (const t of this.targets) t.compile();
    if (this.usesBoot) this.addBoot();
    for (const t of this.targets) {
      for (const script of t.receivers) t.addScript(script);
      t.defineCalled();
    }

    this.declareUnused();

    const ids = new IdGenerator('b');
    const sourceMap: SourceMap = {};
    const sbTargets = this.targets.map((t, layer) => {
      const emitted = emitScripts(t.scripts, ids, sourceMap);
      return this.assembleTarget(t, layer, emitted.blocks, emitted.comments);
    });
    const stage = sbTargets[0] as SbTarget;
    for (const b of this.storage.broadcasts.values()) stage.broadcasts[b.id] = b.name;

    const diagnostics = [...this.program.diagnostics, ...[...this.bags.values()].flatMap((b) => b.items)];
    return {
      project: {
        targets: sbTargets,
        monitors: this.monitors(),
        extensions: [...this.extensions].sort(),
        meta: { semver: '3.0.0', vm: '0.2.0', agent: 'Pyrite' },
      },
      diagnostics,
      sourceMap,
      declarations: this.program.declarations(),
    };
  }

  // Variables get a symbol when something first uses them. One that is only declared still
  // belongs in the project, since it can be shown on the stage.
  private declareUnused(): void {
    const { gameGlobals, spriteLocals, moduleGlobals } = this.program;
    for (const decls of [gameGlobals, ...spriteLocals.values(), ...moduleGlobals.values()]) {
      for (const decl of decls.values()) this.storage.declare(decl);
    }
  }

  // Scratch can only show what the project already lists, so anything a script shows that has no
  // monitor of its own gets a hidden one, placed down the left side of the stage.
  private monitors(): Record<string, unknown>[] {
    const listed = (this.input.monitors ?? []).map((m) => this.monitor(m)).filter((m) => m !== null);
    const ids = new Set(listed.map((m) => m['id']));
    const missing = [...this.storage.displayed].filter((sym) => !ids.has(sym.id));
    let y = MONITOR_MARGIN;
    const hidden = missing.map((sym) => {
      const at = y;
      y += sym.kind === 'list' ? LIST_MONITOR_HEIGHT : VARIABLE_MONITOR_HEIGHT;
      return this.symbolMonitor(sym, {
        mode: sym.kind === 'list' ? 'list' : 'default',
        spriteName: sym.owner === STAGE ? null : sym.owner,
        width: 0,
        height: 0,
        x: MONITOR_MARGIN,
        y: at,
        visible: false,
      });
    });
    return [...listed, ...hidden];
  }

  private symbolMonitor(
    sym: VariableSym | ListSym,
    shown: Record<string, unknown>,
    slider: Record<string, unknown> = { sliderMin: 0, sliderMax: 100, isDiscrete: true },
  ): Record<string, unknown> {
    if (sym.kind === 'list')
      return { id: sym.id, opcode: 'data_listcontents', params: { LIST: sym.name }, value: sym.initial, ...shown };
    const params = { VARIABLE: sym.name };
    return { id: sym.id, opcode: 'data_variable', params, value: sym.initial, ...shown, ...slider };
  }

  // Null for a monitor whose sprite or variable has since been removed from the game.
  private monitor(m: MonitorInput): Record<string, unknown> | null {
    if (m.sprite !== null && !this.targets.some((t) => !t.isStage && t.name === m.sprite)) return null;
    const owner = m.sprite ?? STAGE;
    const sym = m.kind === 'block' ? null : this.storage.lookup(m.kind, owner, m.name);
    if (m.kind !== 'block' && !sym) return null;
    const shown = {
      mode: m.mode,
      spriteName: m.sprite,
      width: m.width,
      height: m.height,
      x: m.x,
      y: m.y,
      visible: m.visible,
    };
    const slider = { sliderMin: m.sliderMin, sliderMax: m.sliderMax, isDiscrete: m.isDiscrete };
    if (sym) return this.symbolMonitor(sym, shown, slider);
    return { id: m.id ?? m.name, opcode: m.name, params: m.params ?? {}, value: 0, ...shown, ...slider };
  }

  // The stage sets globals from every file's top-level code, asks each sprite to do the
  // same for its own, then starts the green-flag scripts. Without this, a sprite could
  // read a global in the first frame before the code that resets it had run.
  private addBoot(): void {
    const stage = this.targets[0] as TargetCompiler;
    const init = this.storage.broadcast(INIT_MESSAGE);
    const start = this.storage.broadcast(START_MESSAGE);
    const ownedBy = (key: string) =>
      this.program.units.filter((u) => this.program.ownerKey(u) === key || (key === 'stage' && u.moduleName));

    const stageInit = ownedBy('stage').flatMap((u) => this.lowerInit(stage, u));
    stage.addScript([
      block('event_whenflagclicked'),
      ...stageInit,
      block('event_broadcastandwait', { BROADCAST_INPUT: { k: 'broadcast', sym: init } }),
      block('event_broadcast', { BROADCAST_INPUT: { k: 'broadcast', sym: start } }),
    ]);
    for (const t of this.targets.slice(1)) {
      const code = ownedBy(t.ownerKey).flatMap((u) => this.lowerInit(t, u));
      if (code.length)
        t.addScript([block('event_whenbroadcastreceived', {}, { BROADCAST_OPTION: [init.name, init.id] }), ...code]);
    }
  }

  private lowerInit(target: TargetCompiler, unit: Unit): Block[] {
    return lowerBody(target.context(unit, null), unit.initCode);
  }

  private assembleTarget(
    t: TargetCompiler,
    layer: number,
    blocks: Record<string, SbBlock>,
    comments: Record<string, SbComment>,
  ): SbTarget {
    const owner = t.isStage ? STAGE : t.name;
    const variables: SbTarget['variables'] = {};
    for (const v of this.storage.variablesOf(owner)) {
      variables[v.id] = v.cloud ? [v.name, v.initial, true] : [v.name, v.initial];
    }
    const lists: SbTarget['lists'] = {};
    for (const l of this.storage.listsOf(owner)) lists[l.id] = [l.name, l.initial];

    const input = t.input;
    const target: SbTarget = {
      isStage: t.isStage,
      name: t.isStage ? 'Stage' : t.name,
      variables,
      lists,
      broadcasts: {},
      blocks,
      comments,
      currentCostume: input.currentCostume ?? 0,
      costumes: input.costumes,
      sounds: input.sounds,
      volume: input.volume ?? 100,
      layerOrder: layer,
    };
    if (t.isStage) {
      Object.assign(target, { tempo: 60, videoTransparency: 50, videoState: 'on', textToSpeechLanguage: null });
    } else {
      const s = input as SpriteInput;
      Object.assign(target, {
        visible: s.visible ?? true,
        x: s.x ?? 0,
        y: s.y ?? 0,
        size: s.size ?? 100,
        direction: s.direction ?? 90,
        draggable: s.draggable ?? false,
        rotationStyle: s.rotationStyle ?? 'all around',
      });
    }
    return target;
  }
}

export function compileProject(input: ProjectInput): CompileResult {
  return new ProjectCompiler(input).compile();
}
