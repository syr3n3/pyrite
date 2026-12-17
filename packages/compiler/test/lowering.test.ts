import { describe, expect, it } from 'vitest';
import { allOpcodes, build, codes, errors, scripts, target, validate, type Fixture } from './helpers';

// Compiles, checks the project is well formed and error-free, and returns the
// rendered scripts of Sprite1 joined into one string for easy matching.
function ok(fixture: Fixture | string, sprite = 'Sprite1'): string {
  const r = build(fixture);
  expect(errors(r)).toEqual([]);
  expect(validate(r.project)).toEqual([]);
  return scripts(r, sprite).join('\n---\n');
}

const flag = (body: string) => `@when_flag_clicked\ndef go():\n${body.replace(/^/gm, '    ')}\n`;

describe('showing variables', () => {
  it('lists what a script shows, since Scratch can show nothing else', () => {
    const r = build(
      'score = 0\nnames = []\nquiet = 1\n\n' +
        flag('show_variable("score")\nhide_variable("score")\nshow_list("names")'),
    );
    expect(errors(r)).toEqual([]);
    const stage = target(r, 'Stage');
    expect(r.project.monitors).toMatchObject([
      { id: Object.keys(stage.variables).find((id) => stage.variables[id]?.[0] === 'score'), visible: false, y: 5 },
      { id: Object.keys(stage.lists)[0], opcode: 'data_listcontents', visible: false, y: 32 },
    ]);
  });
});

describe('local variables', () => {
  it('names locals after their function and keeps them on the sprite', () => {
    const r = build(`
def f():
    count = 1
    say(count)

@when_flag_clicked
def go():
    count = 2
    f()
`);
    expect(errors(r)).toEqual([]);
    const sprite = Object.values(target(r, 'Sprite1').variables).map((v) => v[0]);
    expect(sprite).toEqual(expect.arrayContaining(['f.count', 'go.count']));
    expect(Object.values(target(r, 'Stage').variables)).toEqual([]);
  });

  it('assigns to the global only when declared global', () => {
    const text = ok(`
lives = 3

def lose():
    global lives
    lives -= 1

def peek():
    lives = 99
`);
    expect(text).toContain('data_changevariableby VARIABLE=lives VALUE:"-1"');
    expect(text).toContain('data_setvariableto VARIABLE=peek.lives VALUE:"99"');
  });

  it('warns when a local hides a global', () => {
    const r = build('score = 0\n\ndef reset():\n    score = 0\n');
    expect(codes(r, 'warning')).toContain('local-shadows-global');
  });

  it('copies inputs that the function changes into a local', () => {
    const text = ok('def clamp(v):\n    if v > 10:\n        v = 10\n    say(v)\n');
    expect(text).toContain('data_setvariableto VARIABLE=clamp.v VALUE:(argument_reporter_string_number VALUE=v)');
    expect(text).toContain('looks_say MESSAGE:[clamp.v]');
  });
});

describe('return values', () => {
  it('runs the call first and reads the return variable', () => {
    const text = ok(`
def double(n):
    return n * 2

${flag('say(double(4) + 1)')}`);
    expect(text).toContain(
      'procedures_call "double %s" p0-0:"4"\nlooks_say MESSAGE:(operator_add NUM1:[double.return] NUM2:"1")',
    );
    expect(text).toContain('data_setvariableto VARIABLE=double.return VALUE:(operator_multiply');
  });

  it('stops the custom block on an early return but not on the last line', () => {
    const text = ok('def sign(n):\n    if n < 0:\n        return -1\n    return 1\n');
    expect(text.match(/control_stop STOP_OPTION=this script/g)).toHaveLength(1);
  });

  it('keeps hoisted calls in order when two appear in one expression', () => {
    const text = ok(`
def a():
    return 1

def b():
    return 2

${flag('say(a() + b())')}`);
    expect(text).toMatch(
      /procedures_call "a"\ndata_setvariableto VARIABLE=go\.tmp#\d+ VALUE:\[a\.return\]\nprocedures_call "b"/,
    );
  });

  it('refuses a function without return used as a value', () => {
    const r = build(`def f():\n    move(1)\n\n${flag('say(f())')}`);
    expect(codes(r, 'error')).toContain('no-return-value');
  });

  it('warns that recursion shares locals between calls', () => {
    const r = build('def count(n):\n    m = n - 1\n    if m > 0:\n        count(m)\n');
    expect(codes(r, 'warning')).toContain('recursion-locals');
  });
});

describe('loops', () => {
  it('compiles break into a flag checked by the loop', () => {
    const text = ok(flag('while True:\n    if touching("edge"):\n        break\n    move(1)'));
    expect(text).toContain('data_setvariableto VARIABLE=go.break#1 VALUE:"0"');
    expect(text).toContain('control_repeat_until CONDITION:(operator_equals OPERAND1:[go.break#1] OPERAND2:"1")');
    expect(text).toContain('control_if CONDITION:(operator_equals OPERAND1:[go.break#1] OPERAND2:"0")');
  });

  it('uses a plain forever loop when there is no break', () => {
    expect(ok(flag('while True:\n    move(1)'))).toContain('control_forever');
  });

  it('re-evaluates hoisted calls in a while condition every pass', () => {
    const text = ok(`
def far():
    return x_position() < 100

${flag('while far():\n    move(1)')}`);
    expect(text.match(/procedures_call "far"/g)).toHaveLength(2);
  });

  it('counts range() with a start, stop and negative step', () => {
    const text = ok(flag('for i in range(10, 0, -2):\n    say(i)'));
    expect(text).toContain('data_setvariableto VARIABLE=go.i VALUE:"10"');
    expect(text).toContain(
      'control_repeat_until CONDITION:(operator_not OPERAND:(operator_gt OPERAND1:[go.i] OPERAND2:"0"))',
    );
    expect(text).toContain('data_changevariableby VARIABLE=go.i VALUE:"-2"');
  });

  it('iterates over a list item by item', () => {
    const text = ok(`names = ["a", "b"]\n\n${flag('for n in names:\n    say(n)')}`);
    expect(text).toContain('control_repeat TIMES:(data_lengthoflist LIST=names)');
    expect(text).toMatch(
      /data_setvariableto VARIABLE=go\.n VALUE:\(data_itemoflist LIST=names INDEX:\[go\.tmp#\d+\]\)/,
    );
  });
});

describe('expressions', () => {
  it('compiles a conditional expression through a temporary', () => {
    const text = ok(flag('x = 1\nsay("big" if x > 5 else "small")'));
    expect(text).toMatch(
      /control_if_else CONDITION:\(operator_gt OPERAND1:\[go\.x\] OPERAND2:"5"\)\n\s+SUBSTACK:\n\s+data_setvariableto VARIABLE=go\.tmp#1 VALUE:"big"/,
    );
    expect(text).toContain('looks_say MESSAGE:[go.tmp#1]');
  });

  it('evaluates the middle of a chained comparison once', () => {
    const text = ok(`
def mid():
    return 5

${flag('if 0 < mid() < 10:\n    move(1)')}`);
    expect(text.match(/procedures_call "mid"/g)).toHaveLength(1);
    expect(text).toContain('operator_and');
  });

  it('joins text with + and adds numbers', () => {
    const text = ok(flag('name = "Ada"\nsay("Hi " + name)\nsay(1 + 2)'));
    expect(text).toContain('looks_say MESSAGE:(operator_join STRING1:"Hi " STRING2:[go.name])');
    expect(text).toContain('looks_say MESSAGE:(operator_add NUM1:"1" NUM2:"2")');
  });

  it('short-circuits and/or around calls', () => {
    const text = ok(`
def ready():
    return True

${flag('if touching("edge") and ready():\n    move(1)')}`);
    // ready() only runs when touching() was true.
    expect(text).toMatch(
      /control_if CONDITION:\(operator_equals OPERAND1:\[go\.tmp#1\] OPERAND2:"true"\)\n\s+SUBSTACK:\n\s+procedures_call "ready"/,
    );
    // ready() returns a bool, so its truthiness is a single comparison.
    expect(text).toContain(
      'data_setvariableto VARIABLE=go.tmp#1 VALUE:(operator_equals OPERAND1:[ready.return] OPERAND2:"true")',
    );
  });

  it('formats f-strings with a precision', () => {
    expect(ok(flag('t = 1.23456\nsay(f"{t:.2f}s")'))).toContain('operator_round');
  });

  it('truncates int() towards zero', () => {
    const text = ok(flag('v = -2.5\nsay(int(v))'));
    expect(text).toContain('operator_mathop OPERATOR=floor NUM:(operator_mathop OPERATOR=abs NUM:[go.v])');
  });
});

describe('indexing', () => {
  it('converts zero-based indexes', () => {
    const text = ok(
      `items = [1, 2, 3]\n\n${flag('i = 1\nsay(items[0])\nsay(items[-1])\nsay(items[i - 1])\nsay(items[i])')}`,
    );
    expect(text).toContain('data_itemoflist LIST=items INDEX:"1"');
    expect(text).toContain('data_itemoflist LIST=items INDEX:"last"');
    expect(text).toContain('data_itemoflist LIST=items INDEX:[go.i]');
    expect(text).toContain('data_itemoflist LIST=items INDEX:(operator_add NUM1:[go.i] NUM2:"1")');
  });

  it('reads letters of text', () => {
    expect(ok(flag('w = "cat"\nsay(w[0])'))).toContain('operator_letter_of LETTER:"1" STRING:[go.w]');
  });
});

describe('maths', () => {
  it('builds atan2 from atan with a quadrant correction', () => {
    const text = ok(flag('a = math.atan2(y_position(), x_position())'));
    expect(text).toContain('operator_mathop OPERATOR=atan NUM:(operator_divide');
    expect(text).toContain('operator_multiply NUM1:"180" NUM2:(operator_lt');
  });

  it('notes once per file that trig uses degrees', () => {
    const r = build(flag('a = math.sin(30)\nb = math.cos(30)'));
    expect(codes(r, 'info').filter((c) => c === 'trig-degrees')).toHaveLength(1);
  });

  it('handles powers without a power block', () => {
    const text = ok(flag('v = 3\nsay(v ** 2)\nsay(v ** 0.5)\nsay(10 ** v)\nsay(v ** v)'));
    expect(text).toContain('operator_multiply NUM1:[go.v] NUM2:[go.v]');
    expect(text).toContain('OPERATOR=sqrt');
    expect(text).toContain('OPERATOR=10 ^');
    expect(text).toContain('OPERATOR=e ^');
  });

  it('accepts colours as hex numbers', () => {
    expect(ok(flag('set_pen_color_to(0xff8800)'))).toContain('COLOR:"#ff8800"');
  });

  it('works with import random', () => {
    expect(ok(`import random\n\n${flag('say(random.randint(1, 6))')}`)).toContain('operator_random FROM:"1" TO:"6"');
  });
});

describe('assets and data', () => {
  it('turns costume("name") into its number', () => {
    const text = ok({ sprites: { Sprite1: flag('switch_costume_to(costume("walk"))') }, costumes: ['idle', 'walk'] });
    expect(text).toContain('looks_switchcostumeto COSTUME:2');
  });

  it('reports an unknown costume with a suggestion', () => {
    const r = build({ sprites: { Sprite1: flag('switch_costume_to("wlak")') }, costumes: ['idle', 'walk'] });
    const d = r.diagnostics.find((x) => x.code === 'unknown-costume');
    expect(d?.hint).toContain('walk');
  });

  it('loads list contents from data files into project.json', () => {
    const r = build({
      sprites: { Sprite1: 'LEVEL = load_list("assets/level.json")\n' },
      data: { 'assets/level.json': [1, 0, 1] },
    });
    expect(errors(r)).toEqual([]);
    expect(Object.values(target(r, 'Stage').lists)).toEqual([['LEVEL', [1, 0, 1]]]);
  });
});

describe('names', () => {
  it('rejects a function named like a block', () => {
    expect(codes(build('def move():\n    pass\n'), 'error')).toContain('name-clash');
  });

  it('suggests a close name for a typo', () => {
    const r = build(flag('mvoe(10)'));
    expect(r.diagnostics.find((d) => d.code === 'unknown-function')?.hint).toContain('move');
  });

  it('gives every diagnostic a precise location', () => {
    const r = build(flag('say(undefined_thing)'));
    const d = r.diagnostics.find((x) => x.code === 'undefined-name');
    expect(d).toMatchObject({ file: 'scripts/Sprite1.py', line: 4, col: 9 });
  });
});

describe('boot sequence and print', () => {
  it('starts green-flag scripts after the stage has set globals', () => {
    const r = build({ sprites: { Sprite1: `speed = 4\n\n${flag('move(speed)')}` } });
    const stage = scripts(r, 'Stage').join('\n');
    expect(stage).toContain(
      'event_whenflagclicked\nevent_broadcastandwait BROADCAST_INPUT:<__pyrite_init>\nevent_broadcast BROADCAST_INPUT:<__pyrite_start>',
    );
    expect(scripts(r).join('\n')).toContain(
      'event_whenbroadcastreceived BROADCAST_OPTION=__pyrite_start\nmotion_movesteps',
    );
  });

  it('keeps plain green-flag hats when there is no top-level code', () => {
    expect(ok(flag('move(1)'))).toContain('event_whenflagclicked');
  });

  it('sends print() to the log list', () => {
    const r = build(flag('print("x", 1)'));
    expect(scripts(r).join('\n')).toContain('data_addtolist LIST=__pyrite_log ITEM:(operator_join');
  });

  it('drops print() when asked to', () => {
    const r = build({ sprites: { Sprite1: flag('print("x")') }, options: { print: 'none' } });
    expect(scripts(r).join('\n')).not.toContain('__pyrite_log');
  });
});

describe('variables of a module', () => {
  const modules = { hud: 'score = 0\nnames = []\ntitle = "a"\n\ndef reset():\n    global score\n    score = 0\n' };
  const body = (line: string) =>
    build({ sprites: { Sprite1: `import hud\n\n@when_flag_clicked\ndef go():\n    ${line}\n` }, modules });

  it('can be set and changed from another file', () => {
    expect(codes(body('hud.score = 5'), 'error')).toEqual([]);
    expect(scripts(body('hud.score += 2')).join('\n')).toContain('data_changevariableby VARIABLE=hud.score');
    expect(scripts(body('hud.title += "b"')).join('\n')).toContain('operator_join');
  });

  it('can be lists', () => {
    const lines = ['hud.names.append("x")', 'hud.names[0] = "y"', 'del hud.names[0]', 'hud.names = []'];
    for (const line of lines) expect(codes(body(line), 'error')).toEqual([]);
  });

  it('must exist', () => {
    expect(codes(body('hud.scroe = 5'), 'error')).toEqual(['bad-assign-target']);
    expect(codes(body('hud.reset = 5'), 'error')).toEqual(['bad-assign-target']);
  });
});

describe('lists where Scratch only takes text', () => {
  it('warns when a list is given to a function or put in a variable', () => {
    const r = build(`
items = [10, 20]

def first(things):
    return things[0]

${flag('first(items)\ncopy = items\nsay(items)')}`);
    expect(codes(r, 'warning')).toEqual(['list-as-text', 'list-as-text']);
  });
});

describe('wait_until', () => {
  it('stays a plain wait when the condition is simple', () => {
    const r = build('@when_flag_clicked\ndef go():\n    wait_until(key_pressed("space"))\n');
    expect(allOpcodes(r)).toContain('control_wait_until');
  });

  // The custom block has to run again each frame, or the wait would never see a change.
  it('checks a custom block in its condition every frame', () => {
    const r = build(
      'def ready():\n    return key_pressed("space")\n\n@when_flag_clicked\ndef go():\n    wait_until(ready())\n',
    );
    expect(errors(r)).toEqual([]);
    expect(allOpcodes(r)).not.toContain('control_wait_until');
    const go = scripts(r).find((s) => s.includes('repeat_until')) ?? '';
    expect(go.match(/procedures_call/g)).toHaveLength(2);
  });
});
