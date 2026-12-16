import { resolveKey } from '../api/menus';
import { ownerHeader } from '../compile/owner';
import { RAW_HAT } from '../compile/lower/raw';
import type { ScalarValue } from '../ir';
import { docstring, expr, formatSource } from '../syntax/format';
import { Expressions, isReporter, type Scope } from './expressions';
import { identifier, Names } from './names';
import type { Declared, ImportNote, SbSourceBlock, SbSourceTarget } from './project';
import { Statements } from './statements';
import * as t from './tree';

// Turns a Scratch project into Pyrite scripts, one per sprite. The code does what the blocks
// did when it is compiled again; anything that can't be carried over is listed in `notes`.

export interface DecompiledSprite {
  // The name in the .sb3, and the one it has in Python.
  scratchName: string;
  name: string;
  script: string;
}

export interface Decompiled {
  sprites: DecompiledSprite[];
  stageScript: string;
  // Long lists, by the path their script loads them from.
  data: Record<string, ScalarValue[]>;
  variables: Declared[];
  notes: ImportNote[];
}

// Lists longer than this go in a data file instead of the script.
const MAX_INLINE_ITEMS = 24;
const TURBOWARP_CONFIG = '_twconfig_';

interface Custom {
  name: string;
  argumentIds: string[];
  booleans: boolean[];
}

export function decompile(targets: SbSourceTarget[]): Decompiled {
  return new Decompiler(targets).run();
}

class Decompiler {
  private readonly names = new Names();
  private readonly spriteNames = new Map<string, string>();
  private readonly declared: Declared[] = [];
  private readonly data: Record<string, ScalarValue[]> = {};
  private readonly notes: ImportNote[] = [];
  private textVariables = new Set<string>();

  constructor(private readonly targets: SbSourceTarget[]) {
    // Folder names ignore case on Windows, so sprite names have to differ by more than that.
    const folders = new Set<string>();
    for (const s of targets) {
      if (s.isStage) continue;
      // Sprites are folders too, and Windows keeps a few names for itself.
      const base = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s.name) ? `${s.name}_sprite` : s.name.slice(0, 56);
      let name = this.names.claim(base, 'Sprite');
      while (folders.has(name.toLowerCase())) name = this.names.claim(`${base}_2`, 'Sprite');
      folders.add(name.toLowerCase());
      this.spriteNames.set(s.name, name);
      if (name !== s.name) this.note(s.name, `The sprite is called ${name} in Python.`);
    }
    for (const s of targets) this.declare(s);
    this.findText();
  }

  private note(where: string, message: string): void {
    if (!this.notes.some((n) => n.where === where && n.message === message)) this.notes.push({ where, message });
  }

  private declare(s: SbSourceTarget): void {
    const sprite = s.isStage ? null : s.name;
    for (const [id, [scratchName, initial, cloud]] of Object.entries(s.variables)) {
      const plain = scratchName.replace(/^☁\s*/, '');
      const name = this.names.claim(plain, 'variable');
      this.declared.push({ id, kind: 'variable', scratchName, name, sprite, cloud: !!cloud, initial });
    }
    for (const [id, [scratchName, initial]] of Object.entries(s.lists)) {
      const name = this.names.claim(scratchName, 'items');
      this.declared.push({ id, kind: 'list', scratchName, name, sprite, cloud: false, initial });
    }
  }

  private find(s: SbSourceTarget, id: string | null | undefined, name: string, kind: Declared['kind']): Declared {
    const own = s.isStage ? null : s.name;
    const visible = this.declared.filter((d) => d.kind === kind && (d.sprite === null || d.sprite === own));
    const found =
      visible.find((d) => d.id === id && d.sprite === own) ??
      visible.find((d) => d.id === id) ??
      visible.find((d) => d.scratchName === name);
    if (found) return found;
    // Scratch makes a missing variable the first time a block uses it.
    const made: Declared = {
      id: id ?? name,
      kind,
      scratchName: name,
      name: this.names.claim(name, 'variable'),
      sprite: own,
      cloud: false,
      initial: kind === 'list' ? [] : 0,
    };
    this.declared.push(made);
    return made;
  }

  // Which variables are ever given text, following values from one variable to another. The
  // compiler works this out the same way to choose between adding and joining.
  private findText(): void {
    const isNumber = (v: ScalarValue) => typeof v === 'number' || t.isPlainNumber(String(v));
    for (const d of this.declared) {
      if (d.kind === 'variable' && !Array.isArray(d.initial) && !isNumber(d.initial)) this.textVariables.add(d.name);
    }
    for (let before = -1; before !== this.textVariables.size;) {
      before = this.textVariables.size;
      for (const s of this.targets) {
        const { scope } = this.scopeOf(s, () => undefined);
        const expressions = new Expressions(scope);
        for (const b of Object.values(s.blocks)) {
          if (Array.isArray(b) || b.opcode !== 'data_setvariableto') continue;
          const { name } = expressions.field(b, 'VARIABLE', 'variable');
          if (!this.textVariables.has(name) && expressions.mayBeText(expressions.value(b.inputs['VALUE'])))
            this.textVariables.add(name);
        }
      }
    }
  }

  private scopeOf(s: SbSourceTarget, unsupported: (opcode: string) => void) {
    const params = new Map<string, string>();
    const customs = new Map<string, Custom>();
    const comments = new Map<string, string>();
    const pending: string[] = [];
    for (const c of Object.values(s.comments ?? {})) if (c.blockId) comments.set(c.blockId, c.text);
    const stage = this.targets.find((x) => x.isStage);
    const scope: Scope = {
      block: (id) => {
        const b = s.blocks[id];
        return b && !Array.isArray(b) ? b : null;
      },
      find: (id, name, kind) => this.find(s, id, name, kind),
      findIn: (sprite, name) =>
        this.declared.find((d) => d.kind === 'variable' && d.sprite === sprite && d.scratchName === name) ?? null,
      sprite: (name) => this.spriteNames.get(name) ?? null,
      param: (name) => params.get(name) ?? null,
      custom: (proccode) => customs.get(proccode) ?? null,
      has: (what, name) => {
        const owner = what === 'backdrop' ? stage : s;
        return !!(what === 'sound' ? owner?.sounds : owner?.costumes)?.some((x) => x.name === name);
      },
      isText: (variable) => this.textVariables.has(variable),
      visit: (id) => {
        const text = comments.get(id);
        if (text !== undefined) pending.push(text);
        comments.delete(id);
      },
      unsupported,
    };
    return { scope, params, customs, takeComments: () => pending.splice(0) };
  }

  run(): Decompiled {
    const stage = this.targets.find((s) => s.isStage);
    const scripts = new Map(this.targets.map((s) => [s, this.functions(s)]));
    const script = (s: SbSourceTarget) => {
      const owner = s.isStage
        ? ownerHeader({ kind: 'stage' })
        : ownerHeader({ kind: 'sprite', name: this.spriteNames.get(s.name) as string });
      const code = (scripts.get(s) ?? []).join('\n\n');
      const imports = ['math', 'random'].filter((m) => new RegExp(`\\b${m}\\.`).test(code)).map((m) => `import ${m}`);
      const text = [owner, ...imports, '', ...this.looseComments(s), ...this.declarations(s), '', code, ''].join('\n');
      return formatSource(text) ?? text;
    };
    return {
      sprites: this.targets
        .filter((s) => !s.isStage)
        .map((s) => ({ scratchName: s.name, name: this.spriteNames.get(s.name) as string, script: script(s) })),
      stageScript: stage ? script(stage) : '',
      data: this.data,
      variables: this.declared,
      notes: this.notes,
    };
  }

  private looseComments(s: SbSourceTarget): string[] {
    return Object.values(s.comments ?? {})
      .filter((c) => !c.blockId && !c.text.includes(TURBOWARP_CONFIG))
      .flatMap((c) => [...c.text.split('\n').map((l) => `# ${l}`.trimEnd()), '']);
  }

  private declarations(s: SbSourceTarget): string[] {
    const own = s.isStage ? null : s.name;
    return this.declared
      .filter((d) => d.sprite === own)
      .map((d) => {
        const { type, value } = this.initial(d);
        const kept = d.cloud ? `Cloud[${type}]` : `Saved[${type}]`;
        return `${d.name}: ${own === null ? kept : `Local[${kept}]`} = ${value}`;
      });
  }

  private initial(d: Declared): { type: string; value: string } {
    if (Array.isArray(d.initial)) {
      if (d.initial.length <= MAX_INLINE_ITEMS)
        return { type: 'list', value: `[${d.initial.map((v) => expr(t.literal(String(v)))).join(', ')}]` };
      let path = `assets/data/${d.name}.json`;
      // Names that differ only in case are the same file on Windows.
      const used = new Set(Object.keys(this.data).map((p) => p.toLowerCase()));
      for (let n = 2; used.has(path.toLowerCase()); n++) path = `assets/data/${d.name}_${n}.json`;
      this.data[path] = d.initial;
      return { type: 'list', value: `load_list(${expr(t.str(path))})` };
    }
    const text = String(d.initial);
    // Cloud variables hold numbers, however they were stored.
    if (d.cloud)
      return { type: 'int', value: Number.isFinite(Number(text)) && text !== '' ? String(Number(text)) : '0' };
    const e = t.literal(text);
    const type = e.kind === 'Str' ? 'str' : Number.isInteger(Number(text)) ? 'int' : 'float';
    return { type, value: expr(e) };
  }

  // Every script of a sprite as a function.
  private functions(s: SbSourceTarget): string[] {
    const where = s.isStage ? 'Stage' : s.name;
    const { scope, params, customs, takeComments } = this.scopeOf(s, (opcode) =>
      this.note(where, `The block "${opcode}" comes from an extension Scratch doesn't have, so it was left out.`),
    );
    const expressions = new Expressions(scope);
    const names = new Names(this.names);
    const tops = Object.entries(s.blocks).flatMap(([id, b]) =>
      !Array.isArray(b) && b.topLevel && !b.shadow ? [[id, b] as const] : [],
    );

    const prototypes = new Map<string, SbSourceBlock>();
    for (const [id, b] of tops) {
      if (b.opcode !== 'procedures_definition') continue;
      const inner = b.inputs['custom_block']?.[1];
      const prototype = typeof inner === 'string' ? scope.block(inner) : null;
      const proccode = String(prototype?.mutation?.['proccode'] ?? '');
      // Scratch runs the first definition when there are several with the same name.
      if (!prototype || customs.has(proccode)) continue;
      prototypes.set(id, prototype);
      customs.set(proccode, {
        name: names.claim(proccode.replace(/%[snb]/g, ' ').trim(), 'block'),
        argumentIds: parseList(prototype.mutation?.['argumentids']),
        booleans: [...proccode.matchAll(/%([snb])/g)].map((m) => m[1] === 'b'),
      });
    }

    const define = (id: string, b: SbSourceBlock): string | null => {
      params.clear();
      const statements = new Statements(scope, expressions, takeComments);
      scope.visit(id);
      const lead = takeComments().flatMap((c) => c.split('\n').map((l) => `# ${l}`.trimEnd()));
      const prototype = prototypes.get(id);
      if (prototype) {
        const proccode = String(prototype.mutation?.['proccode']);
        const inputs = new Names(names);
        for (const p of parseList(prototype.mutation?.['argumentnames'])) params.set(p, inputs.claim(p, 'value'));
        const head = `def ${(customs.get(proccode) as Custom).name}(${[...params.values()].join(', ')}):`;
        const warp = String(prototype.mutation?.['warp']) === 'true' ? ['@no_refresh'] : [];
        return [...lead, ...warp, head, ...statements.body(b.next)].join('\n');
      }
      const hat = this.hat(s, b, expressions);
      if (hat) {
        const body = statements.body(b.next);
        return [...lead, hat.decorator, `def ${names.claim(hat.name, 'on_event')}():`, ...body].join('\n');
      }
      if (b.opcode === 'procedures_definition' || isReporter(b)) return null;
      this.note(where, 'Some scripts had no event on top. Each is now a function that nothing calls.');
      const about = docstring('This script had no event on top in Scratch, so it never ran.', '    ');
      return [...lead, `def ${names.claim('unused_script', 'unused_script')}():`, about, ...statements.body(id)].join(
        '\n',
      );
    };
    return tops.flatMap(([id, b]) => define(id, b) ?? []);
  }

  private hat(
    s: SbSourceTarget,
    b: SbSourceBlock,
    expressions: Expressions,
  ): { decorator: string; name: string } | null {
    const field = (key: string) => b.fields[key]?.[0] ?? '';
    const named = (prefix: string, what: string, suffix = '') =>
      `${prefix}${identifier(what, 'event').toLowerCase().replace(/^_/, '')}${suffix}`;
    const quoted = (text: string) => expr(t.str(text));
    switch (b.opcode) {
      case 'event_whenflagclicked':
        return { decorator: '@when_flag_clicked', name: 'on_start' };
      case 'event_whenthisspriteclicked':
        return { decorator: '@when_this_sprite_clicked', name: 'on_click' };
      case 'event_whenstageclicked':
        return { decorator: '@when_stage_clicked', name: 'on_click' };
      case 'control_start_as_clone':
        return { decorator: '@when_i_start_as_clone', name: 'on_clone' };
      case 'event_whenbroadcastreceived': {
        const message = field('BROADCAST_OPTION');
        return { decorator: `@when_i_receive(${quoted(message)})`, name: named('on_', message) };
      }
      case 'event_whenkeypressed': {
        const key = field('KEY_OPTION');
        if (resolveKey(key) !== key) break;
        return { decorator: `@when_key_pressed(${quoted(key)})`, name: named('on_', key, '_key') };
      }
      case 'event_whenbackdropswitchesto': {
        const backdrop = field('BACKDROP');
        if (!this.targets.find((x) => x.isStage)?.costumes.some((c) => c.name === backdrop)) break;
        return { decorator: `@when_backdrop_switches_to(${quoted(backdrop)})`, name: named('on_', backdrop) };
      }
      case 'event_whengreaterthan': {
        const what = field('WHENGREATERTHANMENU').toLowerCase();
        const value = expr(expressions.value(b.inputs['VALUE']));
        return { decorator: `@when_greater_than(${quoted(what)}, ${value})`, name: named('on_', what) };
      }
    }
    if (!/(^|_)when/i.test(b.opcode)) return null;
    const raw = expressions.raw(b, false, RAW_HAT);
    // An event from an unknown extension can't be kept, so its script stays as a function.
    return raw.kind === 'Call' ? { decorator: `@${expr(raw)}`, name: 'on_event' } : null;
  }
}

function parseList(json: unknown): string[] {
  if (Array.isArray(json)) return json.map(String);
  try {
    const parsed: unknown = JSON.parse(String(json ?? '[]'));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
