import { describe, expect, it, vi } from 'vitest';
import { defaultSprite, type ProjectSnapshot } from '@shared/project';

// The stores talk to the language worker, which needs a browser.
vi.mock('../code/language-client', () => ({ callWorker: vi.fn() }));
const { insertDeclaration, levelFile, movedNextTo, uniqueName, usesOf, withRenamedSprite } =
  await import('./model-actions');

const costume = (file: string) => ({ name: 'a', file, rotationCenterX: 0, rotationCenterY: 0 });

const snapshot = {
  manifest: { spriteOrder: ['Pyro', 'Box'] },
  stage: {
    backdrops: [costume('assets/sky.png')],
    sounds: [],
    currentBackdrop: 0,
    volume: 100,
    monitors: [{ name: 'hp', sprite: 'Pyro' }],
  },
  sprites: [
    { name: 'Pyro', data: defaultSprite([costume('sprites/Pyro/costumes/a.svg')]) },
    { name: 'Box', data: defaultSprite([costume('assets/box.png'), costume('sprites/Pyro/costumes/a.svg')]) },
  ],
} as unknown as ProjectSnapshot;

describe('levelFile', () => {
  it('numbers a level after the others', () => {
    expect(levelFile('The Crypt!', [])).toBe('levels/1-the-crypt.map');
    expect(levelFile('Deeper', ['levels/1-a.map', 'levels/7-b.map'])).toBe('levels/8-deeper.map');
    expect(levelFile('地下', ['levels/1-a.map'])).toBe('levels/2.map');
  });
});

describe('model actions', () => {
  it('numbers duplicate names like Scratch', () => {
    expect(uniqueName('walk', ['run'])).toBe('walk');
    expect(uniqueName('walk', ['Walk', 'walk2'])).toBe('walk3');
  });

  it('moves a sprite next to another', () => {
    expect(movedNextTo(['a', 'b', 'c'], 'a', 'c', 'after')).toEqual(['b', 'c', 'a']);
    expect(movedNextTo(['a', 'b', 'c'], 'c', 'a', 'before')).toEqual(['c', 'a', 'b']);
    expect(movedNextTo(['a', 'b'], 'a', 'a', 'before')).toEqual(['a', 'b']);
  });

  it("renames a sprite along with every use of its folder's files", () => {
    const next = withRenamedSprite(snapshot, 'Pyro', 'Hero');
    expect(next.manifest.spriteOrder).toEqual(['Hero', 'Box']);
    expect(next.stage.monitors[0]?.sprite).toBe('Hero');
    expect(next.sprites.map((s) => s.data.costumes.map((c) => c.file))).toEqual([
      ['sprites/Hero/costumes/a.svg'],
      ['assets/box.png', 'sprites/Hero/costumes/a.svg'],
    ]);
  });

  it('finds every use of a file', () => {
    expect(usesOf(snapshot, 'sprites/Pyro/costumes/a.svg').map((u) => u.index)).toEqual([0, 1]);
  });

  it('declares a list after the header and imports', () => {
    const line = 'DATA = load_list("a.csv")';
    expect(insertDeclaration('# pyrite: sprite=A\n\n@when_flag_clicked\ndef go():\n    pass\n', line)).toBe(
      `# pyrite: sprite=A\n\n${line}\n\n@when_flag_clicked\ndef go():\n    pass\n`,
    );
    expect(insertDeclaration('# pyrite: stage\nimport math\n\nscore = 0\n# later\n', line)).toBe(
      `# pyrite: stage\nimport math\n\n${line}\nscore = 0\n# later\n`,
    );
  });
});
