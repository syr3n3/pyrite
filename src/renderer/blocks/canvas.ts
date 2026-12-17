import * as Blockly from 'blockly/core';
import { fromBlocks, isProgramStack, toBlocks, type BlockJson, type CallState } from '@pyrite/compiler';
import { extensionBlocks, useExtensions } from '../extensions/extensions-store';
import { registerBlocks } from './definitions';
import { BLOCK_STYLES, TYPED_INPUT } from './palette';
import {
  EXTENSION_BLOCKS,
  MY_BLOCKS,
  extensionsFlyout,
  myBlocksFlyout,
  toolbox,
  VARIABLES,
  variablesFlyout,
  type FunctionShape,
  type ScriptNames,
} from './toolbox';

// Where blocks sit on the canvas, saved next to the script. Python has no place for it, nor
// for blocks left lying loose.
export interface CanvasLayout {
  version: 1;
  positions: Record<string, { x: number; y: number }>;
  loose: BlockJson[];
}

export const emptyLayout = (): CanvasLayout => ({ version: 1, positions: {}, loose: [] });

export interface CanvasHost {
  // The blocks were edited and now read as this Python.
  onText: (text: string) => void;
  onLayout: (layout: CanvasLayout) => void;
  // Whether the Python has errors, so the blocks show the last version that didn't.
  onStale: (stale: boolean) => void;
  // A script is being turned into blocks for the first time.
  onOpening: (opening: boolean) => void;
  // Project variables this script can use.
  globals: () => ReadonlySet<string>;
  names: () => ScriptNames;
  onButton: (key: 'makeVariable' | 'makeLocal' | 'makeList' | 'makeBlock') => void;
}

const GAP = 32;
const MARGIN = 32;
// How long opening a script may hold up the window before it gets a turn.
const SLICE_MS = 100;

interface Spot {
  x: number;
  y: number;
  bottom: number;
}

type State = Blockly.serialization.blocks.State;
type CallBlock = Blockly.BlockSvg & { state_: CallState; build_: () => void };

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function currentTheme(): Blockly.Theme {
  const background = token('--color-code-bg');
  return new Blockly.Theme(
    `pyrite-${document.documentElement.dataset['theme'] ?? 'dark'}`,
    { ...BLOCK_STYLES, typed: TYPED_INPUT },
    {},
    {
      workspaceBackgroundColour: background,
      toolboxBackgroundColour: token('--color-bg-panel'),
      toolboxForegroundColour: token('--color-text'),
      flyoutBackgroundColour: token('--color-bg-raised'),
      flyoutForegroundColour: token('--color-text'),
      flyoutOpacity: 1,
      scrollbarColour: token('--color-scrollbar'),
      scrollbarOpacity: 1,
      insertionMarkerColour: token('--color-text'),
      insertionMarkerOpacity: 0.3,
    },
  );
}

// A stack without ids, positions and comment sizes, for telling whether two are the same.
function fingerprint(b: BlockJson): string {
  const plain = (block: BlockJson): unknown => [
    block.type,
    Object.entries(block.fields ?? {})
      .map(([k, v]) => [k, v === true ? 'TRUE' : v === false ? 'FALSE' : v])
      .sort(),
    Object.entries(block.inputs ?? {})
      .filter(([, i]) => i.block || i.shadow)
      .map(([k, i]) => [k, i.block ? plain(i.block) : null, i.shadow ? plain(i.shadow) : null])
      .sort(),
    block.extraState ?? null,
    block.icons?.comment?.text ?? null,
    block.data || null,
    block.next?.block ? plain(block.next.block) : null,
  ];
  return JSON.stringify(plain(b));
}

// Names each stack after its function, so it keeps its place when the code around it changes.
function stackKeys(stacks: BlockJson[]): string[] {
  const seen = new Map<string, number>();
  return stacks.map((s) => {
    const own = s.type === 'define' || s.type.startsWith('hat_');
    const base = own ? `def ${String(s.fields?.['NAME'])}` : 'code';
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} #${n}`;
  });
}

const inOrder = (a: { x: number; y: number }, b: { x: number; y: number }) => a.y - b.y || a.x - b.x;

// Puts a stack where it was saved. The canvas order is the code order, so one that would end
// up out of order, or on top of the stack before it, goes underneath that one instead.
function place(block: Blockly.BlockSvg, saved: { x: number; y: number } | undefined, last: Spot | null): Spot {
  let at = saved ?? { x: last?.x ?? MARGIN, y: last ? last.bottom + GAP : MARGIN };
  if (last && (inOrder(last, at) >= 0 || (at.x === last.x && at.y < last.bottom))) {
    at = { x: last.x, y: last.bottom + GAP };
  }
  const now = block.getRelativeToSurfaceXY();
  if (now.x !== at.x || now.y !== at.y) block.moveBy(at.x - now.x, at.y - now.y);
  return { ...at, bottom: at.y + block.getHeightWidth().height };
}

// One script on a Blockly workspace. Python is the truth: text goes in through `show`, and
// edits to the blocks come out through `onText`.
export class BlocksCanvas {
  private readonly workspace: Blockly.WorkspaceSvg;
  private readonly themeObserver: MutationObserver;
  private header: string | null = null;
  private text: string | null = null;
  private stale = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private opening = false;

  constructor(
    container: HTMLElement,
    private layout: CanvasLayout,
    private readonly host: CanvasHost,
  ) {
    registerBlocks();
    // Scratch's distance, which is more forgiving than Blockly's.
    Blockly.config.snapRadius = 48;
    Blockly.config.connectingSnapRadius = 68;
    this.workspace = Blockly.inject(container, {
      renderer: 'zelos',
      theme: currentTheme(),
      toolbox: toolbox() as Blockly.utils.toolbox.ToolboxDefinition,
      media: './blockly/',
      sounds: false,
      trashcan: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: true, startScale: 0.7, minScale: 0.3, maxScale: 2, scaleSpeed: 1.15 },
      grid: { spacing: 32, length: 1, colour: token('--color-border-strong'), snap: false },
    });
    // Ctrl+Z goes to the Python, which has the whole history whichever view made it.
    this.workspace.MAX_UNDO = 0;
    this.workspace.registerToolboxCategoryCallback(
      VARIABLES,
      () => variablesFlyout(this.host.names()) as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
    this.workspace.registerToolboxCategoryCallback(
      EXTENSION_BLOCKS,
      () =>
        extensionsFlyout(extensionBlocks(useExtensions.getState().list)) as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
    this.workspace.registerToolboxCategoryCallback(
      MY_BLOCKS,
      () => myBlocksFlyout(this.functions()) as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
    for (const key of ['makeVariable', 'makeLocal', 'makeList', 'makeBlock'] as const) {
      this.workspace.registerButtonCallback(key, () => this.host.onButton(key));
    }
    this.workspace.addChangeListener((e) => this.changed(e));
    this.themeObserver = new MutationObserver(() => this.workspace.setTheme(currentTheme()));
    this.themeObserver.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    this.quietly(() => {
      for (const b of layout.loose) Blockly.serialization.blocks.append(b as unknown as State, this.workspace);
    });
  }

  dispose(): void {
    this.opening = false;
    if (this.timer) this.write();
    this.themeObserver.disconnect();
    this.workspace.dispose();
  }

  resize(): void {
    Blockly.svgResize(this.workspace);
  }

  // Shows a script for the first time, a few stacks at a time so a long one doesn't freeze
  // the window. Nothing can be edited until it's all there.
  async open(text: string): Promise<void> {
    const program = toBlocks(text);
    if (!program) return this.setStale(true);
    const { stacks } = program;
    const keys = stackKeys(stacks);
    this.setOpening(true);
    this.workspace.scroll(MARGIN, MARGIN);
    let last: Spot | null = null;
    for (let next = 0; next < stacks.length;) {
      this.quietly(() => {
        const until = performance.now() + SLICE_MS;
        do {
          const block = this.append(stacks[next] as BlockJson);
          Blockly.renderManagement.triggerQueuedRenders(this.workspace);
          last = place(block, this.layout.positions[keys[next] as string], last);
          next++;
        } while (next < stacks.length && performance.now() < until);
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      // Closed, or the Python changed and `show` has taken over.
      if (!this.opening) return;
    }
    this.setOpening(false);
    this.text = text;
    this.header = program.header;
  }

  private append(json: BlockJson): Blockly.BlockSvg {
    return Blockly.serialization.blocks.append(json as unknown as State, this.workspace) as Blockly.BlockSvg;
  }

  // Blocks for new Python text. Only the stacks that changed are rebuilt, so the rest keep
  // their place, and the canvas doesn't jump.
  show(text: string): void {
    if (text === this.text) return;
    const program = toBlocks(text);
    this.setStale(program === null);
    if (!program) return;
    this.setOpening(false);
    this.text = text;
    this.header = program.header;
    this.quietly(() => this.reconcile(program.stacks));
  }

  // Blockly's read-only mode would leave blocks made during it stuck in place.
  private setOpening(opening: boolean): void {
    this.opening = opening;
    const container = this.workspace.getInjectionDiv();
    container.inert = opening;
    // Painting a half-built canvas over and over takes longer than building it.
    container.classList.toggle('opening', opening);
    this.host.onOpening(opening);
  }

  private setStale(stale: boolean): void {
    if (this.stale === stale) return;
    this.stale = stale;
    this.workspace.setIsReadOnly(stale);
    this.host.onStale(stale);
  }

  // Runs changes that came from Python, which mustn't be written back to it.
  private quietly(change: () => void): void {
    Blockly.Events.disable();
    // Keeps Blockly from sorting every connection again after each block. The list is indexed
    // by connection type and has gaps, which forEach skips.
    const connections = this.workspace.connectionDBList;
    connections.forEach((db) => db.beginBulkUpdates());
    try {
      change();
      Blockly.renderManagement.triggerQueuedRenders(this.workspace);
    } finally {
      connections.forEach((db) => db.endBulkUpdates());
      Blockly.Events.enable();
    }
  }

  private stacks(): { block: Blockly.BlockSvg; json: BlockJson }[] {
    return this.workspace
      .getTopBlocks(false)
      .filter((b) => !b.isInsertionMarker())
      .sort((a, b) => inOrder(a.getRelativeToSurfaceXY(), b.getRelativeToSurfaceXY()))
      .map((block) => {
        const json = Blockly.serialization.blocks.save(block, { addCoordinates: true }) as unknown as BlockJson;
        return { block, json };
      });
  }

  private reconcile(wanted: BlockJson[]): void {
    const current = this.stacks().filter((s) => isProgramStack(s.json));
    const spare = new Map<string, Blockly.BlockSvg[]>();
    for (const { block, json } of current) {
      const print = fingerprint(json);
      spare.set(print, [...(spare.get(print) ?? []), block]);
    }
    const positions = { ...this.layout.positions };
    stackKeys(current.map((s) => s.json)).forEach((key, i) => {
      const { x, y } = (current[i] as { block: Blockly.BlockSvg }).block.getRelativeToSurfaceXY();
      positions[key] = { x, y };
    });

    const kept = wanted.map((json) => spare.get(fingerprint(json))?.shift() ?? null);
    for (const blocks of spare.values()) for (const b of blocks) b.dispose(false);
    const blocks = wanted.map((json, i) => kept[i] ?? this.append(json));
    Blockly.renderManagement.triggerQueuedRenders(this.workspace);

    const keys = stackKeys(wanted);
    let last: Spot | null = null;
    blocks.forEach((b, i) => {
      last = place(b, positions[keys[i] as string], last);
    });
  }

  private changed(e: Blockly.Events.Abstract): void {
    if (e instanceof Blockly.Events.BlockDrag) {
      if (e.isStart) return;
    } else if (e.isUiEvent) return;
    if (e instanceof Blockly.Events.BlockCreate) this.nameNewFunctions(e.ids ?? []);
    if (e instanceof Blockly.Events.BlockChange && e.element === 'field') this.updateCalls(e);
    this.timer ??= setTimeout(() => this.write(), 0);
  }

  // Turns the canvas into Python, now.
  private write(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    // The end of the drag sends an event of its own.
    if (this.stale || this.opening || this.workspace.isDragging()) return;
    const stacks = this.stacks().map((s) => s.json);
    const program = stacks.filter(isProgramStack);
    const positions: CanvasLayout['positions'] = {};
    stackKeys(program).forEach((key, i) => {
      const { x = 0, y = 0 } = program[i] as BlockJson;
      positions[key] = { x: Math.round(x), y: Math.round(y) };
    });
    this.layout = { version: 1, positions, loose: stacks.filter((s) => !isProgramStack(s)) };
    this.host.onLayout(this.layout);
    const text = fromBlocks({ header: this.header, stacks: program }, this.host.globals());
    if (text === this.text) return;
    this.text = text;
    this.host.onText(text);
  }

  // Two functions with one name would hide each other in Python.
  private nameNewFunctions(ids: string[]): void {
    for (const id of ids) {
      const block = this.workspace.getBlockById(id);
      if (!block || !(block.type === 'define' || block.type.startsWith('hat_'))) continue;
      const others = this.workspace.getTopBlocks(false).filter((b) => b !== block);
      const taken = new Set(others.map((b) => String(b.getFieldValue('NAME'))));
      const name = String(block.getFieldValue('NAME'));
      let unique = name;
      for (let n = 2; taken.has(unique); n++) unique = `${name}_${n}`;
      if (unique !== name) block.setFieldValue(unique, 'NAME');
    }
  }

  // Renaming a custom block, or changing its inputs, changes the blocks that call it.
  private updateCalls(e: Blockly.Events.BlockChange): void {
    const block = e.blockId ? this.workspace.getBlockById(e.blockId) : null;
    if (block?.type !== 'define') return;
    const renamed = e.name === 'NAME';
    const name = String(renamed ? e.oldValue : block.getFieldValue('NAME'));
    const params = paramNames(String(block.getFieldValue('PARAMS')));
    for (const type of ['call', 'call_value']) {
      for (const call of this.workspace.getBlocksByType(type) as CallBlock[]) {
        if (call.state_.name !== name) continue;
        if (renamed) call.state_.name = String(e.newValue);
        else if (e.name === 'PARAMS') call.state_.args = params.map((_, i) => call.state_.args[i] ?? null);
        call.build_();
        params.forEach((_, i) => {
          const connection = call.getInput(`ARG${i}`)?.connection;
          if (connection && !connection.targetBlock()) {
            connection.setShadowState({ type: 'value', fields: { VALUE: '0' } });
          }
        });
      }
    }
  }

  private functions(): FunctionShape[] {
    return this.workspace
      .getTopBlocks(true)
      .filter((b) => b.type === 'define')
      .map((b) => ({
        name: String(b.getFieldValue('NAME')),
        params: paramNames(String(b.getFieldValue('PARAMS'))),
        returnsValue: b.getDescendants(false).some((d) => d.type === 'return_value'),
      }));
  }

  // Puts a new custom block in the middle of what's visible, or under the last stack.
  addFunction(name: string): void {
    const block = Blockly.serialization.blocks.append(
      { type: 'define', fields: { NAME: name, PARAMS: '', WARP: false } },
      this.workspace,
    ) as Blockly.BlockSvg;
    const bottom = Math.max(
      MARGIN,
      ...this.workspace
        .getTopBlocks(false)
        .filter((b) => b !== block)
        .map((b) => b.getRelativeToSurfaceXY().y + b.getHeightWidth().height + GAP),
    );
    block.moveBy(MARGIN, bottom);
    this.workspace.centerOnBlock(block.id);
  }
}

const paramNames = (text: string): string[] =>
  text
    .split(',')
    .map((p) => (p.split(':')[0] as string).trim())
    .filter(Boolean);
