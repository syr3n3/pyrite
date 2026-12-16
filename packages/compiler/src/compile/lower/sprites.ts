import { API, API_BY_NAME } from '../../api/table';
import type { Span } from '../../diagnostics';
import { block, type Block, type VariableSym } from '../../ir';
import type * as A from '../../syntax/ast';
import { STAGE } from '../storage';
import { didYouMean } from '../suggest';
import { callApi, callFunction } from './calls';
import { FnContext } from './context';
import { isLiteral, lowerExpr, lowerOperands, op, setVar } from './expr';

// Scratch can read another sprite but not command it, so a command is sent as a broadcast
// the other sprite answers. Every call in the source gets a message of its own: Scratch
// restarts a script that is sent the same message twice in one frame, so two scripts
// sharing one message would lose a command.

// What assigning to `Player.x` runs in Player, and what `+=` runs.
const SETTERS: Record<string, { set: string; change?: string }> = {
  x: { set: 'set_x_to', change: 'change_x_by' },
  y: { set: 'set_y_to', change: 'change_y_by' },
  direction: { set: 'point_in_direction', change: 'turn_right' },
  size: { set: 'set_size_to', change: 'change_size_by' },
  volume: { set: 'set_volume_to', change: 'change_volume_by' },
  costume_number: { set: 'switch_costume_to' },
  costume_name: { set: 'switch_costume_to' },
};

export const SPRITE_COMMANDS: readonly string[] = API.filter((e) => e.shape === 'stack' || e.shape === 'cap').map(
  (e) => e.name,
);

type Build = (receiver: FnContext, args: A.Expr[]) => Block[];

// Broadcasts a command and adds the script that carries it out to the target sprite.
// Arguments written as plain values go straight into that script; the rest are worked out
// here, where their names mean something, and handed over in global variables.
function send(
  ctx: FnContext,
  to: string,
  label: string,
  span: Span,
  args: A.Expr[],
  keep: (index: number) => boolean,
  pre: Block[],
  build: Build,
): Block[] {
  const { project } = ctx.target;
  const channel = project.channel(to, label);
  const passed = new Map<string, VariableSym>();
  const sent: { expr: A.Expr; sym: VariableSym }[] = [];
  const received = args.map((expr, i): A.Expr => {
    if (keep(i) || isConstant(ctx, expr)) return expr;
    // "@" can't appear in a Python name, so this never hides one of the user's.
    const id = `@${sent.length + 1}`;
    const sym = project.storage.variable(STAGE, `${channel}:${sent.length + 1}`);
    passed.set(id, sym);
    sent.push({ expr, sym });
    return { kind: 'Name', id, span: expr.span };
  });

  const receiver = new FnContext(project.target(to), ctx.unit, null, ctx.bag, { name: channel, vars: passed });
  const message = project.storage.broadcast(channel);
  const body = build(receiver, received);
  const hat = block('event_whenbroadcastreceived', {}, { BROADCAST_OPTION: [message.name, message.id] });
  receiver.target.receivers.push([hat, ...body]);

  const values = lowerOperands(
    ctx,
    sent.map((s) => s.expr),
    pre,
  );
  // Waiting inside a custom block that runs without screen refresh would freeze the game,
  // because the sprite being waited for can't run until the block has finished.
  const opcode = ctx.fn?.warp ? 'event_broadcast' : 'event_broadcastandwait';
  if (ctx.fn?.warp) {
    ctx.warning(
      span,
      'sprite-command-later',
      `${to} only does this after ${ctx.fn.def.name}() has finished, because @no_refresh functions can't wait for other sprites.`,
      'Remove @no_refresh if the order matters. Inside a loop, only the last command is carried out.',
    );
  }
  return [
    ...sent.map((s, i) => setVar(ctx, span, s.sym, values[i] as (typeof values)[number])),
    op(ctx, span, opcode, { BROADCAST_INPUT: { k: 'broadcast', sym: message } }),
  ];
}

// Means the same in every sprite: plain values, and the names of sprites.
function isConstant(ctx: FnContext, e: A.Expr): boolean {
  if (isLiteral(e)) return true;
  if (e.kind === 'UnaryOp' && e.op === '-') return e.operand.kind === 'Num';
  if (e.kind !== 'Name') return false;
  const kind = ctx.resolve(e.id).kind;
  return kind === 'sprite' || kind === 'stage';
}

const callTo = (name: string, args: A.Expr[], span: Span): A.Call => ({
  kind: 'Call',
  func: { kind: 'Name', id: name, span },
  args,
  keywords: [],
  span,
});

// Player.go_to_xy(0, 0), Player.take_damage(3)
export function commandSprite(ctx: FnContext, to: string, method: string, call: A.Call, pre: Block[]): Block[] | null {
  const values = [...call.args, ...call.keywords.map((k) => k.value)];
  // Puts the received values back where the call had them.
  const rebuilt = (args: A.Expr[]): A.Call => ({
    ...call,
    args: args.slice(0, call.args.length),
    keywords: call.keywords.map((k, i) => ({ ...k, value: args[call.args.length + i] as A.Expr })),
  });

  const own = ctx.target.project.target(to).customBlock(method);
  if (own) {
    return send(
      ctx,
      to,
      method,
      call.span,
      values,
      () => false,
      pre,
      (receiver, args) => {
        const before: Block[] = [];
        const result = callFunction(receiver, own, rebuilt(args), before, 'statement');
        return result.kind === 'stack' ? [...before, ...result.blocks] : before;
      },
    );
  }

  const entry = API_BY_NAME.get(method);
  if (entry && SPRITE_COMMANDS.includes(method)) {
    // Menus and options have to be written out in the block itself.
    const fixed = (i: number) => {
      const param =
        i < call.args.length
          ? entry.params[i]
          : entry.params.find((p) => p.name === call.keywords[i - call.args.length]?.name);
      return param?.type.kind === 'field' || param?.type.kind === 'property';
    };
    return send(ctx, to, method, call.span, values, fixed, pre, (receiver, args) => {
      const before: Block[] = [];
      const result = callApi(receiver, entry, rebuilt(args), before);
      return result.kind === 'stack' ? [...before, ...result.blocks] : before;
    });
  }

  if (entry) {
    ctx.error(
      call.span,
      'cross-sprite-value',
      `${method}() can't be asked of another sprite.`,
      `Scratch can read ${to}'s position, direction, size, volume, costume and Local variables, like ${to}.x or ${to}.var("hp").`,
    );
    return null;
  }
  const known = [...ctx.target.project.target(to).customBlocks(), 'var', ...SPRITE_COMMANDS];
  ctx.error(
    call.span,
    'unknown-sprite-command',
    `${to} has no function or block called ${method}().`,
    didYouMean(method, known) ?? `Define it in one of ${to}'s scripts.`,
  );
  return null;
}

// Player.var("hp", 50)
export function setSpriteVariable(
  ctx: FnContext,
  to: string,
  name: string,
  value: A.Expr,
  span: Span,
  pre: Block[],
): Block[] {
  const sym = ctx.target.project.spriteVariable(ctx, span, to, name);
  if (!sym) return [];
  return send(
    ctx,
    to,
    name,
    span,
    [value],
    () => false,
    pre,
    (receiver, [arg]) => {
      const before: Block[] = [];
      const lowered = lowerExpr(receiver, arg as A.Expr, before);
      return [...before, setVar(receiver, span, sym, lowered)];
    },
  );
}

// Player.x = 10
export function assignToSprite(
  ctx: FnContext,
  to: string,
  attr: string,
  value: A.Expr,
  span: Span,
  pre: Block[],
): Block[] {
  const setter = SETTERS[attr];
  if (!setter) {
    ctx.error(
      span,
      'sprite-property-assign',
      `${to}.${attr} can't be set.`,
      didYouMean(attr, Object.keys(SETTERS)) ?? `Set a Local variable of ${to} with ${to}.var("${attr}", value).`,
    );
    return [];
  }
  return commandSprite(ctx, to, setter.set, callTo(setter.set, [value], span), pre) ?? [];
}

// Player.x += 10. The sprite adds it up itself, so each clone moves from where it is.
export function changeSprite(ctx: FnContext, to: string, attr: string, s: A.AugAssign, pre: Block[]): Block[] {
  const change = SETTERS[attr]?.change;
  if (change && (s.op === '+' || s.op === '-')) {
    const amount: A.Expr = s.op === '+' ? s.value : { kind: 'UnaryOp', op: '-', operand: s.value, span: s.value.span };
    return commandSprite(ctx, to, change, callTo(change, [amount], s.span), pre) ?? [];
  }
  const combined: A.BinOp = { kind: 'BinOp', op: s.op, left: s.target, right: s.value, span: s.span };
  return assignToSprite(ctx, to, attr, combined, s.span, pre);
}
