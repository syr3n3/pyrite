import type { GlobalDecl } from './program';
import type { BroadcastSym, ListSym, ScalarValue, VariableSym } from '../ir';

export const STAGE = 'stage';

// Hands out variable, list and broadcast symbols with deterministic ids.
//
// Scratch refuses a sprite-local variable whose name matches a global one, so names
// are kept unique across the stage and every sprite: a clash gets a "#2" suffix.
export class Storage {
  private readonly vars = new Map<string, VariableSym>();
  private readonly lists = new Map<string, ListSym>();
  private readonly varNames = new Map<string, Set<string>>();
  private readonly listNames = new Map<string, Set<string>>();
  readonly broadcasts = new Map<string, BroadcastSym>();
  private counter = 0;

  private id(prefix: string): string {
    return `${prefix}${(this.counter++).toString(36)}`;
  }

  variable(owner: string, name: string, initial: ScalarValue = 0, cloud = false): VariableSym {
    const key = `${owner}\u0000${name}`;
    let sym = this.vars.get(key);
    if (!sym) {
      const shown = cloud ? `☁ ${name}` : this.uniqueName(this.varNames, owner, name);
      sym = { kind: 'variable', id: this.id('v'), name: shown, owner, cloud, initial };
      this.vars.set(key, sym);
    }
    return sym;
  }

  // The symbol for a variable or list declared at the top of a file.
  declare(decl: GlobalDecl): VariableSym | ListSym {
    const { unit, kind, initial, cloud } = decl;
    const owner = decl.spriteLocal && unit.owner.kind === 'sprite' ? unit.owner.name : STAGE;
    const name = unit.moduleName ? `${unit.moduleName}.${decl.name}` : decl.name;
    if (kind === 'list') return this.list(owner, name, Array.isArray(initial) ? initial : []);
    return this.variable(owner, name, Array.isArray(initial) ? 0 : initial, cloud);
  }

  list(owner: string, name: string, initial: ScalarValue[] = []): ListSym {
    const key = `${owner}\u0000${name}`;
    let sym = this.lists.get(key);
    if (!sym) {
      sym = { kind: 'list', id: this.id('l'), name: this.uniqueName(this.listNames, owner, name), owner, initial };
      this.lists.set(key, sym);
    }
    return sym;
  }

  broadcast(name: string): BroadcastSym {
    let sym = this.broadcasts.get(name);
    if (!sym) {
      sym = { id: this.id('m'), name };
      this.broadcasts.set(name, sym);
    }
    return sym;
  }

  variablesOf(owner: string): VariableSym[] {
    return [...this.vars.values()].filter((v) => v.owner === owner);
  }

  listsOf(owner: string): ListSym[] {
    return [...this.lists.values()].filter((l) => l.owner === owner);
  }

  private uniqueName(registry: Map<string, Set<string>>, owner: string, name: string): string {
    const taken = (candidate: string) => {
      for (const [o, names] of registry) {
        if (!names.has(candidate)) continue;
        // Two different sprites may share a local name; only stage-vs-anything clashes.
        if (o === owner || o === STAGE || owner === STAGE) return true;
      }
      return false;
    };
    let candidate = name;
    for (let n = 2; taken(candidate); n++) candidate = `${name}#${n}`;
    let names = registry.get(owner);
    if (!names) {
      names = new Set();
      registry.set(owner, names);
    }
    names.add(candidate);
    return candidate;
  }
}
