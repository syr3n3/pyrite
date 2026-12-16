import { API, HATS, type ApiParam } from '@pyrite/compiler';

// Writes random scripts from Pyrite's grammar, for testing that nothing is lost between
// Python and blocks. The same seed always gives the same script.

export class ScriptFuzzer {
  private state: number;

  constructor(seed: number) {
    this.state = (seed * 2654435761) >>> 0 || 1;
  }

  // mulberry32
  private random(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private int(max: number): number {
    return Math.floor(this.random() * max);
  }

  private chance(p: number): boolean {
    return this.random() < p;
  }

  private pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)] as T;
  }

  private list(max: number, make: () => string): string[] {
    return Array.from({ length: this.int(max + 1) }, make);
  }

  script(): string {
    const out: string[] = [];
    if (this.chance(0.8)) out.push('# pyrite: sprite=Player');
    if (this.chance(0.2)) out.push('"""What this script does."""');
    if (this.chance(0.5)) out.push('import math', '');
    for (let i = this.int(6) + 1; i > 0; i--) {
      if (this.chance(0.35)) this.trivia(out, '');
      if (this.chance(0.3)) this.simple(out, '');
      else if (this.chance(0.1)) this.compound(out, '', 2);
      else this.function(out);
    }
    if (this.chance(0.3)) this.trivia(out, '');
    return `${out.join('\n')}\n`;
  }

  private comment(): string {
    return this.pick([
      '# a note',
      '#tight',
      '#',
      '# # doubled',
      '#  wide',
      '# "quotes" and \\ slashes',
      '# naïve ünïcode',
    ]);
  }

  private trivia(out: string[], indent: string): void {
    for (let i = this.int(4); i > 0; i--) out.push(this.chance(0.35) ? '' : indent + this.comment());
  }

  private end(): string {
    return this.chance(0.12) ? `  ${this.comment()}` : '';
  }

  private function(out: string[]): void {
    const name = this.pick(['start', 'update', 'draw_map', 'f2', '_tick']);
    if (this.chance(0.5)) {
      const hat = this.pick(HATS);
      const args = hat.params.map((p) => (p.kind === 'value' ? this.number() : this.string()));
      out.push(`@${hat.name}${args.length ? `(${args.join(', ')})` : ''}${this.end()}`, `def ${name}():${this.end()}`);
    } else {
      if (this.chance(0.3)) out.push(`@no_refresh${this.end()}`);
      const params = this.pick(['', 'x', 'x, y', 'x: int, name: str', 'a, b, c, d']);
      out.push(`def ${name}(${params})${this.chance(0.1) ? ' -> int' : ''}:${this.end()}`);
    }
    if (this.chance(0.2))
      out.push(`    ${this.pick(['"""Says hello."""', '"""Two\n    lines."""', '\'one "line"\''])}`);
    this.body(out, '    ', 3);
  }

  private body(out: string[], indent: string, depth: number): void {
    for (let i = this.int(4) + 1; i > 0; i--) {
      if (this.chance(0.2)) this.trivia(out, indent);
      if (depth > 0 && this.chance(0.3)) this.compound(out, indent, depth);
      else this.simple(out, indent);
    }
    if (this.chance(0.15)) this.trivia(out, indent);
  }

  private compound(out: string[], indent: string, depth: number): void {
    const inner = () => this.body(out, `${indent}    `, depth - 1);
    const open = (text: string) => {
      out.push(`${indent}${text}:${this.end()}`);
      inner();
    };
    switch (this.int(4)) {
      case 0:
        open(`while ${this.chance(0.4) ? 'True' : this.expr(2)}`);
        return;
      case 1: {
        const args = Array.from({ length: this.int(3) + 1 }, () => this.expr(1));
        open(`for ${this.name()} in ${this.chance(0.7) ? `range(${args.join(', ')})` : this.expr(1)}`);
        return;
      }
      default:
        open(`if ${this.expr(3)}`);
        for (let i = this.chance(0.4) ? this.int(3) : 0; i > 0; i--) open(`elif ${this.expr(2)}`);
        if (this.chance(0.4)) open('else');
    }
  }

  private simple(out: string[], indent: string): void {
    out.push(indent + this.simpleText() + this.end());
  }

  private simpleText(): string {
    const op = this.pick(['+', '-', '*', '/', '//', '%', '**']);
    switch (this.int(14)) {
      case 0:
        return `${this.target()} = ${this.expr(3)}`;
      case 1:
        return `${this.target()} ${op}= ${this.expr(2)}`;
      case 2:
        return `${this.name()}: ${this.pick(['int', 'Local[int]', 'Cloud[int]'])}${this.chance(0.9) ? ` = ${this.expr(1)}` : ''}`;
      case 3:
        return `global ${this.name()}, ${this.name()}`;
      case 4:
        return this.pick([
          'pass',
          'break',
          'continue',
          'return',
          'import random as r, math',
          'from helpers import a, b as c',
        ]);
      case 5:
        return `return ${this.expr(2)}`;
      case 6:
        return `del ${this.expr(0)}[${this.expr(1)}]`;
      case 7:
        return this.expr(3);
      default:
        return this.apiCall(2, ['stack', 'cap']);
    }
  }

  private target(): string {
    if (this.chance(0.7)) return this.name();
    return this.chance(0.5) ? `Player.${this.name()}` : `${this.name()}[${this.expr(1)}]`;
  }

  private name(): string {
    return this.pick(['x', 'y', 'score', 'hp', 'items', 'player_2', 'größe']);
  }

  private number(): string {
    return this.pick(['0', '5', '-3', '2.5', '.5', '0xff0000', '1_000', '1e6', '-0.25']);
  }

  private string(): string {
    return this.pick([
      '"hi"',
      "'single'",
      '"5"',
      '""',
      '" 5 "',
      '"it\'s"',
      '\'say "hi"\'',
      '"new\\nline"',
      '"True"',
      '"007"',
      '"{x}"',
      '"mouse"',
      '"é"',
      '"back\\\\slash"',
      '"-3"',
      '"\\u200b"',
    ]);
  }

  private argument(p: ApiParam, depth: number): string {
    const fixed = p.type.kind === 'field' || p.type.kind === 'property';
    return (fixed && this.chance(0.9)) || this.chance(0.3) ? this.string() : this.expr(depth - 1);
  }

  private apiCall(depth: number, shapes: string[]): string {
    const entry = this.pick(API.filter((e) => shapes.includes(e.shape)));
    const args = entry.params.map((p) => this.argument(p, depth));
    if (this.chance(0.05)) args.pop();
    return `${entry.name}(${args.join(', ')})`;
  }

  expr(depth: number): string {
    if (depth <= 0) return this.pick([() => this.name(), () => this.number(), () => this.string()])();
    const sub = () => this.expr(depth - 1);
    switch (this.int(17)) {
      case 0:
      case 1:
        return `(${sub()} ${this.pick(['+', '-', '*', '/', '//', '%', '**'])} ${sub()})`;
      case 2:
        return `${sub()} ${this.pick(['+', '-', '*'])} ${sub()}`;
      case 3:
        return `(${sub()} ${this.pick(['==', '!=', '<', '>', '<=', '>=', 'in', 'not in', 'is'])} ${sub()})`;
      case 4:
        return `(${sub()} < ${sub()} <= ${sub()}${this.chance(0.2) ? ` != ${sub()}` : ''})`;
      case 5:
        return `(${sub()} ${this.pick(['and', 'or'])} ${sub()})`;
      case 6:
        return `(not ${sub()})`;
      case 7:
        return `(${this.pick(['-', '-', '+'])}${sub()})`;
      case 8:
        return `(${sub()} if ${sub()} else ${sub()})`;
      case 9:
        return `[${this.list(4, sub).join(', ')}]`;
      case 10:
        return `${this.name()}[${sub()}]`;
      case 11:
        return `${this.pick(['math.sin', 'helper', 'items.pop', 'random.randint', 'len'])}(${this.list(3, sub).join(', ')}${this.chance(0.1) ? ', key=1' : ''})`.replace(
          '(, ',
          '(',
        );
      case 12:
        return this.pick([
          'True',
          'False',
          'None',
          'Player.x',
          'Player.costumes.walk',
          '(a + b).c',
          'f(x)[0]',
          'f(1)(2)',
        ]);
      case 13:
        return this.pick([
          'f"Score {score}"',
          'f\'{x + 1:.2f} "q"\'',
          'f"{{literal}} {x!r}"',
          'f"it\'s {y}"',

          'f\'{d["k"]}\'',
          'f""',
          'f"a\\nb{x}"',
        ]);
      default:
        return this.apiCall(depth, ['reporter', 'boolean']);
    }
  }
}
