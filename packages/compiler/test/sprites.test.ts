import { describe, expect, it } from 'vitest';
import { SPRITE_PROPERTIES } from '../src/compile/lower/expr';
import { build, codes, errors, scripts, target, validate, type Fixture } from './helpers';

const flag = (body: string) => `@when_flag_clicked\ndef start():\n    ${body.replaceAll('\n', '\n    ')}\n`;

function two(sender: string, player = '', extra: Partial<Fixture> = {}) {
  return build({ sprites: { Enemy: sender, Player: player }, ...extra });
}

function ok(sender: string, player = '') {
  const r = two(sender, player);
  expect(errors(r)).toEqual([]);
  expect(validate(r.project)).toEqual([]);
  return { enemy: scripts(r, 'Enemy').join('\n'), player: scripts(r, 'Player').join('\n'), result: r };
}

describe('commanding another sprite', () => {
  it('sends a message that the other sprite answers', () => {
    const { enemy, player } = ok(flag('Player.go_to_xy(0, 5)'));
    expect(enemy).toContain('event_broadcastandwait BROADCAST_INPUT:<__px:Player:go_to_xy>');
    expect(player).toBe('event_whenbroadcastreceived BROADCAST_OPTION=__px:Player:go_to_xy\nmotion_gotoxy X:"0" Y:"5"');
  });

  it('works out other arguments in the sender and passes them in globals', () => {
    const { enemy, player } = ok(flag('speed = 3\nPlayer.go_to_xy(speed * 2, 5)'));
    expect(enemy).toContain('data_setvariableto VARIABLE=__px:Player:go_to_xy:1 VALUE:(operator_multiply');
    expect(player).toContain('motion_gotoxy X:[__px:Player:go_to_xy:1] Y:"5"');
  });

  it('gives each call its own message, so none is lost', () => {
    const { player } = ok(flag('Player.move(1)\nPlayer.move(1)'));
    expect(player).toContain('BROADCAST_OPTION=__px:Player:move\n');
    expect(player).toContain('BROADCAST_OPTION=__px:Player:move#2\n');
  });

  it('adds nothing to a sprite nobody commands', () => {
    const { result } = ok(flag('move(1)'));
    expect(target(result, 'Player').blocks).toEqual({});
  });

  it('sets and changes properties', () => {
    const { player } = ok(flag('Player.x = 10\nPlayer.size += 5\nPlayer.direction -= 90\nPlayer.y *= 2'));
    expect(player).toContain('motion_setx X:"10"');
    expect(player).toContain('looks_changesizeby CHANGE:"5"');
    expect(player).toContain('motion_turnright');
    expect(player).toContain('motion_sety Y:[__px:Player:set_y_to:1]');
  });

  it('can set every property it can read', () => {
    for (const property of Object.keys(SPRITE_PROPERTIES)) ok(flag(`Player.${property} = 1`));
  });

  it('reads and sets Local variables, keeping their starting value', () => {
    const { enemy, player, result } = ok(flag('Player.var("hp", Player.var("hp") - 1)'), 'hp: Local[int] = 100\n');
    expect(enemy).toContain('sensing_of');
    expect(player).toContain('data_setvariableto VARIABLE=hp VALUE:[__px:Player:hp:1]');
    expect(Object.values(target(result, 'Player').variables)).toContainEqual(['hp', 100]);
  });

  it('calls a function defined in the other sprite', () => {
    const { player } = ok(flag('Player.take_damage(3)'), 'def take_damage(n):\n    change_x_by(n)\n');
    expect(player).toContain('BROADCAST_OPTION=__px:Player:take_damage\nprocedures_call "take_damage %s"');
  });

  it('commands the stage', () => {
    const r = build({ sprites: { Enemy: flag('Stage.volume = 50\nStage.clear_graphic_effects()') } });
    expect(errors(r)).toEqual([]);
    expect(scripts(r, 'Stage').join('\n')).toContain('sound_setvolumeto VOLUME:"50"');
  });

  it('checks names against the sprite being commanded', () => {
    const r = two(flag('Player.switch_costume_to("nope")'));
    expect(r.diagnostics.find((d) => d.code === 'unknown-costume')).toMatchObject({
      file: 'scripts/Enemy.py',
      line: 4,
    });
  });

  it("doesn't wait inside a function without screen refresh", () => {
    const r = two(`@no_refresh\ndef f():\n    Player.hide()\n\n${flag('f()')}`);
    expect(codes(r, 'warning')).toContain('sprite-command-later');
    expect(scripts(r, 'Enemy').join('\n')).toContain('event_broadcast BROADCAST_INPUT:<__px:Player:hide>');
  });

  it('explains what another sprite cannot do', () => {
    expect(codes(two(flag('Player.jmup()'), 'def jump():\n    pass\n'), 'error')).toEqual(['unknown-sprite-command']);
    expect(codes(two(flag('if Player.touching("edge"):\n    pass')), 'error')).toContain('cross-sprite-value');
    expect(codes(two(flag('Player.colour = 1')), 'error')).toEqual(['sprite-property-assign']);
    expect(codes(two(flag('Player.var("hp", 1)')), 'error')).toEqual(['unknown-sprite-variable']);
    expect(codes(two(flag('Player.var("bag", 1)'), 'bag: Local[list] = []\n'), 'error')).toEqual(['sprite-list']);
  });

  it('defines module functions used only when the game starts', () => {
    const r = build({
      sprites: { Enemy: 'import tools\ntools.setup()\n' },
      modules: { tools: 'def setup():\n    print("x")\n' },
    });
    expect(errors(r)).toEqual([]);
    expect(scripts(r, 'Enemy').join('\n')).toContain('procedures_definition');
  });
});

describe('cloud variables', () => {
  const cloud = (n: number) => Array.from({ length: n }, (_, i) => `c${i}: Cloud[int] = 0\n`).join('');

  it('allows ten in a project', () => {
    expect(codes(build(cloud(10)), 'error')).toEqual([]);
    expect(codes(build(cloud(11)), 'error')).toEqual(['cloud-count']);
  });

  it('accepts digits and refuses text', () => {
    const set = (value: string) => codes(build(`${cloud(1)}\n${flag(`global c0\nc0 = ${value}`)}`), 'error');
    expect(set('"0123456789"')).toEqual([]);
    expect(set('"hello"')).toEqual(['cloud-number']);
    expect(set(`"${'9'.repeat(257)}"`)).toEqual(['cloud-digits']);
  });
});
