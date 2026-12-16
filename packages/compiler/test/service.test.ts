import { describe, expect, it } from 'vitest';
import { LanguageService, type ServiceInput } from '../src';

const costume = (name: string) => ({
  name,
  assetId: '0',
  md5ext: '0.svg',
  dataFormat: 'svg',
  rotationCenterX: 0,
  rotationCenterY: 0,
});

const PLAYER = [
  '# pyrite: sprite=Player',
  'import helpers',
  'score = 0',
  '',
  'def jump(height):',
  '    """Jumps up and lands."""',
  '    global score',
  '    count = height',
  '    change_y_by(count)',
  '    score += 1',
  '    say(f"score {score}")',
  '    return count',
  '',
  '@when_flag_clicked',
  'def start():',
  '    jump(10)',
  '    helpers.shout("hi")',
  '    switch_costume_to("walk1")',
  '    broadcast("game over")',
  '',
].join('\n');

const ENEMY = [
  '# pyrite: sprite=Enemy',
  '@when_i_receive("level up")',
  'def go():',
  '    score = 5',
  '    print(score)',
  '',
].join('\n');

const HELPERS = ['"""Shared helpers."""', 'def shout(text):', '    say(text)', ''].join('\n');

function service(player = PLAYER): LanguageService {
  const input: ServiceInput = {
    stage: { name: 'Stage', costumes: [costume('backdrop1'), costume('night')], sounds: [] },
    sprites: [
      { name: 'Player', costumes: [costume('idle'), costume('walk1')], sounds: [] },
      { name: 'Enemy', costumes: [costume('enemy')], sounds: [] },
    ],
    scripts: [
      { path: 'scripts/player.py', source: player },
      { path: 'scripts/enemy.py', source: ENEMY },
    ],
    modules: { helpers: { path: 'scripts/helpers.py', source: HELPERS } },
    dataFiles: ['assets/level1.json'],
  };
  const s = new LanguageService();
  s.update(input);
  return s;
}

// Finds `needle` in the file and returns its 1-based position, plus an offset into it.
function at(source: string, needle: string, offset = 0, nth = 0): [number, number] {
  const lines = source.split('\n');
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    let col = (lines[i] as string).indexOf(needle);
    while (col >= 0) {
      if (seen++ === nth) return [i + 1, col + 1 + offset];
      col = (lines[i] as string).indexOf(needle, col + 1);
    }
  }
  throw new Error(`not found: ${needle}`);
}

const labels = (s: LanguageService, file: string, line: number, col: number) =>
  s.completions(file, line, col).items.map((i) => i.label);

describe('LanguageService', () => {
  it('reports compiler diagnostics', () => {
    const s = service(PLAYER.replace('change_y_by(count)', 'chnage_y_by(count)'));
    const d = s.compile().diagnostics.find((x) => x.severity === 'error');
    expect(d?.hint).toBe('Did you mean "change_y_by"?');
    expect(s.codeActions(d!)).toEqual([
      {
        title: 'Change to change_y_by',
        edits: [{ file: 'scripts/player.py', span: expect.anything(), text: 'change_y_by' }],
      },
    ]);
  });

  it('completes blocks, project names, locals and keywords', () => {
    const s = service();
    const [line, col] = at(PLAYER, 'change_y_by(count)');
    const items = labels(s, 'scripts/player.py', line, col);
    expect(items).toEqual(
      expect.arrayContaining(['count', 'height', 'score', 'jump', 'start', 'move', 'while', 'Enemy']),
    );
    expect(items).not.toContain('when_stage_clicked');
    const move = s.completions('scripts/player.py', line, col).items.find((i) => i.label === 'move');
    expect(move?.insertText).toBe('move(${1:10})');
  });

  it('completes hats after @, with a def to fill in', () => {
    const s = service('# pyrite: sprite=Player\n@\n');
    const hats = s.completions('scripts/player.py', 2, 2).items;
    expect(hats.map((h) => h.label)).toContain('when_key_pressed');
    expect(hats.map((h) => h.label)).not.toContain('when_stage_clicked');
    expect(hats.find((h) => h.label === 'when_key_pressed')?.insertText).toBe(
      'when_key_pressed(${1:"space"})\ndef ${2:on_key_pressed}():\n    ${0:pass}',
    );
  });

  it('completes members of math, modules and lists', () => {
    const src = '# pyrite: sprite=Player\nimport helpers\nitems = []\nmath.\nhelpers.\nitems.\n';
    const s = service(src);
    expect(labels(s, 'scripts/player.py', 4, 6)).toEqual(expect.arrayContaining(['sin', 'atan2', 'pi']));
    expect(labels(s, 'scripts/player.py', 5, 9)).toEqual(['shout']);
    expect(labels(s, 'scripts/player.py', 6, 7)).toEqual(expect.arrayContaining(['append', 'pop']));
  });

  it('completes costume, backdrop, key and message names inside strings', () => {
    const src = [
      '# pyrite: sprite=Player',
      'switch_costume_to("',
      'switch_backdrop_to("n',
      '@when_key_pressed("',
      'broadcast("',
      'go_to("',
      'load_list("',
      '',
    ].join('\n');
    const s = service(src);
    const file = 'scripts/player.py';
    expect(labels(s, file, 2, 20)).toEqual(['idle', 'walk1']);
    expect(s.completions(file, 3, 22).fromCol).toBe(21);
    expect(labels(s, file, 3, 22)).toEqual(['backdrop1', 'night']);
    expect(labels(s, file, 4, 20)).toContain('left arrow');
    expect(labels(s, file, 5, 12)).toEqual(['level up']);
    expect(labels(s, file, 6, 8)).toEqual(['random position', 'mouse-pointer', 'Enemy']);
    expect(labels(s, file, 7, 12)).toEqual(['assets/level1.json']);
  });

  it('suggests nothing in comments or where a new name is being written', () => {
    const s = service('# pyrite: sprite=Player\nx = 1  # mo\ndef mo\n');
    expect(labels(s, 'scripts/player.py', 2, 12)).toEqual([]);
    expect(labels(s, 'scripts/player.py', 3, 7)).toEqual([]);
  });

  it('completes what another sprite can do, with its own names', () => {
    const file = 'scripts/player.py';
    const src = (code: string) => `${PLAYER}hp: Local[int] = 3\n${code}`;
    // `after` is what the editor closes by itself.
    const complete = (code: string, after = '') => {
      const line = src('').split('\n').length;
      return labels(service(src(code + after)), file, line, code.length + 1);
    };
    expect(complete('Player.')).toEqual(expect.arrayContaining(['x', 'var', 'jump', 'hide']));
    expect(complete('Player.')).not.toContain('start');
    expect(complete('Enemy.switch_costume_to("', '")')).toEqual(['enemy']);
    expect(complete('Player.var("', '")')).toEqual(['hp']);
  });

  it('follows functions called on another sprite', () => {
    const src = `${PLAYER}Player.jump(5)\n`;
    const s = service(src);
    const file = 'scripts/player.py';
    expect(s.definition(file, ...at(src, 'Player.jump', 8))).toMatchObject({ file, span: { line: 5 } });
    expect(s.references(file, ...at(src, 'def jump', 5)).length).toBe(3);
    expect(s.signatureHelp(file, ...at(src, 'Player.jump(', 12))?.label).toContain('jump(height)');
  });

  it('describes blocks, functions and variables on hover', () => {
    const s = service();
    const file = 'scripts/player.py';
    const block = s.hover(file, ...at(PLAYER, 'change_y_by', 2));
    expect(block?.markdown).toContain('change_y_by(dy)');
    expect(block?.block).toMatch(/^<svg/);
    expect(s.hover(file, ...at(PLAYER, 'jump(10)', 1))?.markdown).toContain('Jumps up and lands.');
    expect(s.hover(file, ...at(PLAYER, 'count)', 1))?.markdown).toContain('Local variable of jump()');
    expect(s.hover(file, ...at(PLAYER, 'score +=', 1))?.markdown).toContain('Global variable');
    expect(s.hover(file, ...at(PLAYER, 'helpers.shout', 9))?.markdown).toContain('def shout(text)');
  });

  it('shows the signature of the call being typed', () => {
    const s = service('# pyrite: sprite=Player\ngo_to_xy(1, \n');
    expect(s.signatureHelp('scripts/player.py', 2, 13)).toMatchObject({ label: 'go_to_xy(x, y)', active: 1 });
  });

  it('goes to definitions across files and finds references', () => {
    const s = service();
    const file = 'scripts/player.py';
    expect(s.definition(file, ...at(PLAYER, 'helpers.shout', 9))).toMatchObject({
      file: 'scripts/helpers.py',
      span: { line: 2, col: 5 },
    });
    expect(s.definition(file, ...at(PLAYER, 'helpers.shout', 2))).toMatchObject({
      file: 'scripts/helpers.py',
      span: { line: 1, col: 1 },
    });
    const refs = s.references(file, ...at(PLAYER, 'score = 0'));
    expect(refs.length).toBe(4);
    // Enemy's score is a local of go(), not the global.
    expect(refs.every((r) => r.file === file)).toBe(true);
  });

  it('renames across files, including inside f-strings', () => {
    const s = service();
    const result = s.rename('scripts/player.py', ...at(PLAYER, 'score = 0'), 'points');
    if ('error' in result) throw new Error(result.error);
    expect(result.edits.map((e) => [e.span.line, e.span.col])).toEqual([
      [3, 1],
      [7, 12],
      [10, 5],
      [11, 18],
    ]);
    const fn = s.rename('scripts/helpers.py', 2, 5, 'yell');
    if ('error' in fn) throw new Error(fn.error);
    expect(fn.edits.map((e) => e.file).sort()).toEqual(['scripts/helpers.py', 'scripts/player.py']);
  });

  it('refuses renames that would break the code', () => {
    const s = service();
    const pos = at(PLAYER, 'def jump', 4);
    expect(s.rename('scripts/player.py', ...pos, 'move')).toEqual({
      error: '"move" is already the name of a Pyrite block.',
    });
    expect(s.rename('scripts/player.py', ...pos, 'start')).toEqual({
      error: 'There is already something called "start" here.',
    });
    expect(s.rename('scripts/player.py', ...pos, 'while')).toEqual({ error: '"while" is a Python keyword.' });
    expect(s.rename('scripts/player.py', ...at(PLAYER, 'say('), 'talk')).toEqual({
      error: "Pyrite's built-in blocks can't be renamed.",
    });
  });

  it('offers a fix for a misspelled block called as a statement', () => {
    const s = service('# pyrite: sprite=Player\n@when_flag_clicked\ndef go():\n    mvoe(5)\n');
    const d = s.compile().diagnostics.find((x) => x.severity === 'error');
    expect(d).toMatchObject({ line: 4, col: 5, hint: 'Did you mean "move"?' });
    expect(s.codeActions(d!)).toEqual([
      {
        title: 'Change to move',
        edits: [{ file: 'scripts/player.py', span: { line: 4, col: 5, endLine: 4, endCol: 9 }, text: 'move' }],
      },
    ]);
  });

  it('offers a rename when a function clashes with a block name', () => {
    const s = service('# pyrite: sprite=Player\ndef move():\n    pass\n\n@when_flag_clicked\ndef go():\n    move()\n');
    const clash = s.compile().diagnostics.find((d) => d.code === 'name-clash');
    const [action] = s.codeActions(clash!);
    expect(action?.title).toBe('Rename to move_custom');
    expect(action?.edits).toHaveLength(2);
  });
});
