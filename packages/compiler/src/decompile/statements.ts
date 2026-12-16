import { isKnownOpcode } from '../compile/lower/raw';
import type { SbInput } from '../emit';
import type * as A from '../syntax/ast';
import { expr } from '../syntax/format';
import type { Expressions, Scope } from './expressions';
import type { SbSourceBlock } from './project';
import * as t from './tree';

// Turns a stack of blocks into the lines of a function body.

const INDENT = '    ';

export class Statements {
  // Globals the function changes, which Python wants declared at its top.
  readonly assigned = new Set<string>();

  constructor(
    private readonly scope: Scope,
    private readonly expressions: Expressions,
    // Takes the comments of the blocks visited since it was last called.
    private readonly takeComments: () => string[],
  ) {}

  // The lines of a function, with its `global` line.
  body(first: string | null): string[] {
    const lines = this.stack(first);
    if (this.assigned.size) lines.unshift(`global ${[...this.assigned].join(', ')}`);
    return (lines.some((l) => !l.startsWith('#')) ? lines : [...lines, 'pass']).map((l) => (l ? INDENT + l : l));
  }

  private stack(first: string | null): string[] {
    const lines: string[] = [];
    for (let id = first; id;) {
      const b = this.scope.block(id);
      if (!b) break;
      this.scope.visit(id);
      const own = this.statement(b);
      lines.push(...this.takeComments().flatMap((c) => c.split('\n').map((l) => `# ${l}`.trimEnd())), ...own);
      id = b.next;
    }
    return lines;
  }

  private branch(b: SbSourceBlock, key: string): string[] {
    const input: SbInput | undefined = b.inputs[key];
    const lines = this.stack(typeof input?.[1] === 'string' ? input[1] : null);
    return (lines.some((l) => !l.startsWith('#')) ? lines : [...lines, 'pass']).map((l) => INDENT + l);
  }

  private loop(head: string, b: SbSourceBlock): string[] {
    return [`${head}:`, ...this.branch(b, 'SUBSTACK')];
  }

  private list(b: SbSourceBlock): A.Name {
    return t.name(this.expressions.field(b, 'LIST', 'list').name);
  }

  private statement(b: SbSourceBlock): string[] {
    const e = this.expressions;
    const value = (name: string) => e.value(b.inputs[name]);
    const condition = (name: string) => e.condition(b.inputs[name]);
    const method = (list: A.Expr, name: string, ...args: A.Expr[]) => [expr(t.call(t.attribute(list, name), ...args))];

    switch (b.opcode) {
      case 'control_repeat':
        return this.loop(`for _ in range(${expr(value('TIMES'))})`, b);
      case 'control_for_each': {
        // An old hidden loop. Its counter starts at 1.
        const counter = this.assign(b);
        const body = this.branch(b, 'SUBSTACK');
        return [`${counter} = 0`, `for _ in range(${expr(value('VALUE'))}):`, `${INDENT}${counter} += 1`, ...body];
      }
      case 'control_forever':
        return this.loop('while True', b);
      case 'control_while':
        return this.loop(`while ${expr(condition('CONDITION'))}`, b);
      case 'control_repeat_until': {
        const until = condition('CONDITION');
        const again =
          until.kind === 'Bool'
            ? t.bool(!until.value)
            : until.kind === 'UnaryOp' && until.op === 'not'
              ? until.operand
              : t.not(until);
        return this.loop(`while ${expr(again)}`, b);
      }
      case 'control_all_at_once': {
        const first = b.inputs['SUBSTACK']?.[1];
        return this.stack(typeof first === 'string' ? first : null);
      }
      case 'control_if':
        return this.loop(`if ${expr(condition('CONDITION'))}`, b);
      case 'control_if_else': {
        const head = `if ${expr(condition('CONDITION'))}:`;
        const yes = this.branch(b, 'SUBSTACK');
        const no = this.branch(b, 'SUBSTACK2');
        // An if that is all there is after "else" reads better as elif.
        const first = no[0]?.slice(INDENT.length) ?? '';
        const alone = first.startsWith('if ') && no.slice(1).every((l) => /^ {8}|^ {4}(else:|elif )/.test(l));
        if (alone) return [head, ...yes, `el${first}`, ...no.slice(1).map((l) => l.slice(INDENT.length))];
        return no.length === 1 && no[0]?.trim() === 'pass' ? [head, ...yes] : [head, ...yes, 'else:', ...no];
      }
      case 'control_stop':
        if (b.fields['STOP_OPTION']?.[0] === 'this script') return ['return'];
        break;
      case 'data_setvariableto': {
        const name = this.assign(b);
        return [`${name} = ${expr(value('VALUE'))}`];
      }
      case 'data_changevariableby': {
        const name = this.assign(b);
        const amount = value('VALUE');
        const by = e.mayBeText(amount) ? t.call('float', amount) : amount;
        // Adding to a variable that can hold text would join it in Python.
        if (this.scope.isText(name)) return [`${name} = ${expr(t.binary('+', t.call('float', t.name(name)), by))}`];
        if (by.kind === 'UnaryOp' && by.op === '-') return [`${name} -= ${expr(by.operand)}`];
        return [`${name} += ${expr(by)}`];
      }
      case 'data_showvariable':
      case 'data_hidevariable': {
        const variable = e.field(b, 'VARIABLE', 'variable').name;
        return [`${b.opcode === 'data_showvariable' ? 'show' : 'hide'}_variable(${variable})`];
      }
      case 'data_showlist':
      case 'data_hidelist':
        return [`${b.opcode === 'data_showlist' ? 'show' : 'hide'}_list(${this.list(b).id})`];
      case 'data_addtolist':
        return method(this.list(b), 'append', value('ITEM'));
      case 'data_deletealloflist':
        return method(this.list(b), 'clear');
      case 'data_deleteoflist': {
        const list = this.list(b);
        const index = b.inputs['INDEX'];
        if (e.isAll(index)) return method(list, 'clear');
        return [`del ${expr(t.subscript(list, e.isRandom(index) ? randomPosition(list, 0) : e.position(index)))}`];
      }
      case 'data_insertatlist': {
        const list = this.list(b);
        const index = b.inputs['INDEX'];
        if (e.isLast(index)) return method(list, 'append', value('ITEM'));
        const at = e.isRandom(index) ? randomPosition(list, 1) : e.position(index);
        return method(list, 'insert', at, value('ITEM'));
      }
      case 'data_replaceitemoflist': {
        const list = this.list(b);
        const index = b.inputs['INDEX'];
        const at = e.isRandom(index) ? randomPosition(list, 0) : e.position(index);
        return [`${expr(t.subscript(list, at))} = ${expr(value('ITEM'))}`];
      }
      case 'procedures_call': {
        const call = e.customCall(b);
        // Scratch skips a call whose definition was deleted.
        return call ? [expr(call)] : [];
      }
      case 'procedures_return':
        return [`return ${expr(value('VALUE'))}`];
    }
    const api = e.api(b);
    if (api) return [expr(api)];
    if (!isKnownOpcode(b.opcode) || b.inputs['SUBSTACK']) {
      this.scope.unsupported(b.opcode);
      return [`# Not imported: ${b.opcode}`];
    }
    return [expr(e.raw(b, false))];
  }

  private assign(b: SbSourceBlock): string {
    const { name } = this.expressions.field(b, 'VARIABLE', 'variable');
    this.assigned.add(name);
    return name;
  }
}

function randomPosition(list: A.Expr, beyond: number): A.Expr {
  const length = t.call('len', list);
  const high = beyond ? t.binary('+', length, t.num(beyond)) : length;
  return t.binary('-', t.call('pick_random', t.num(1), high), t.num(1));
}
