import { describe, expect, it } from 'vitest';
import { build, codes, errors, scripts, target, validate } from './helpers';

const flag = (body: string) => `@when_flag_clicked\ndef start():\n    ${body}\n`;

describe('variables that keep their value', () => {
  it('sets ordinary globals when the game starts, but not Saved or Cloud ones', () => {
    const r = build(`best: Cloud[int] = 0\ncoins: Saved[int] = 5\nitems: Saved[list] = [1, 2]\n${flag('move(1)')}`);
    expect(errors(r)).toEqual([]);
    const all = [...scripts(r, 'Stage'), ...scripts(r)].join('\n');
    expect(all).not.toContain('data_');
    expect(all).toContain('event_whenflagclicked');
    expect(Object.values(target(r, 'Stage').variables)).toContainEqual(['coins', 5]);
    expect(Object.values(target(r, 'Stage').lists)).toContainEqual(['items', [1, 2]]);
  });

  it('can be Local too', () => {
    const r = build(`hp: Local[Saved[int]] = 3\n${flag('say(hp)')}`);
    expect(Object.values(target(r, 'Sprite1').variables)).toEqual([['hp', 3]]);
  });

  it('needs a plain starting value', () => {
    expect(codes(build('x: Saved[int] = pick_random(1, 2)\n'), 'error')).toEqual(['saved-start']);
  });
});

describe('scratch_block', () => {
  it('writes out the block it describes', () => {
    const r = build(
      flag(
        'scratch_block("music_playDrumForBeats DRUM=music_menu_DRUM:DRUM BEATS=number", 3, 1 + 2)\n    say(scratch_block("music_getTempo"))',
      ),
    );
    expect(errors(r)).toEqual([]);
    expect(validate(r.project)).toEqual([]);
    expect(r.project.extensions).toEqual(['music']);
    expect(scripts(r)[0]).toContain('music_playDrumForBeats DRUM:3 BEATS:(operator_add NUM1:"1" NUM2:"2")');
    expect(scripts(r)[0]).toContain('looks_say MESSAGE:(music_getTempo)');
  });

  it('writes out events', () => {
    const r = build(
      '@scratch_hat("makeymakey_whenMakeyKeyPressed KEY=makeymakey_menu_KEY:KEY", "SPACE")\ndef go():\n    move(1)\n',
    );
    expect(errors(r)).toEqual([]);
    expect(scripts(r)[0]).toContain('makeymakey_whenMakeyKeyPressed KEY:SPACE\nmotion_movesteps');
  });

  it('refuses blocks Scratch could not load', () => {
    expect(codes(build(flag('scratch_block("nope_thing")')), 'error')).toEqual(['scratch-block']);
    expect(codes(build(flag('scratch_block("music_x A=number")')), 'error')).toEqual(['scratch-block']);
  });
});

describe('list positions', () => {
  it("doesn't subtract one only to add it back", () => {
    const r = build(`items = [1]\n${flag('say(items[items.index(1)])\n    say(items.index(1) + 1)')}`);
    const out = scripts(r).join('\n');
    expect(out).toContain('data_itemoflist LIST=items INDEX:(data_itemnumoflist');
    expect(out).toContain('looks_say MESSAGE:(data_itemnumoflist');
  });
});
