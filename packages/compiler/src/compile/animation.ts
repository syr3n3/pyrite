import type { AnimationInput, SourceFile, SpriteInput } from './input';

// A sprite's animations become one more script of that sprite, written in Pyrite like any
// other and compiled with the rest, so they turn into ordinary costume switching that works
// on scratch.mit.edu. play_animation() and the other animation functions call into it.

export const ANIMATION_FOLDER = 'pyrite/animation/';
export const ANIMATION_MODES = ['loop', 'once', 'ping-pong', 'manual'] as const;

// The functions a script calls by these names are the generated script's, with a "_" in front.
export const ANIMATION_FUNCTIONS = [
  'play_animation',
  'restart_animation',
  'stop_animation',
  'animation_finished',
  'current_animation',
  'animation_frame',
  'set_animation_frame',
] as const;

export const animationPath = (sprite: string): string => `${ANIMATION_FOLDER}${sprite}.py`;

const quoted = (s: string) => JSON.stringify(s);
const list = (items: readonly (string | number)[]) =>
  `[${items.map((i) => (typeof i === 'string' ? quoted(i) : String(i))).join(', ')}]`;

export function animationScript(sprite: string, animations: readonly AnimationInput[]): string {
  const first: number[] = [];
  let at = 0;
  for (const a of animations) {
    first.push(at);
    at += a.frames.length;
  }
  return `# pyrite: sprite=${sprite}
# Made by Pyrite from this sprite's animations. Change them in its Animations panel.

_animation_names: Local[list] = ${list(animations.map((a) => a.name))}
_animation_first: Local[list] = ${list(first)}
_animation_length: Local[list] = ${list(animations.map((a) => a.frames.length))}
_animation_speed: Local[list] = ${list(animations.map((a) => a.fps))}
_animation_mode: Local[list] = ${list(animations.map((a) => a.mode))}
_animation_frames: Local[list] = ${list(animations.flatMap((a) => a.frames))}

# The animation playing, as its place in the lists above, or -1 for none.
_animation: Local[int] = -1
_animation_started: Local[float] = 0
_animation_shown: Local[int] = -1
_animation_done: Local[bool] = False
# How many times an animation has finished, and the last one that did, for the
# @when_animation_finished scripts.
_animation_finishes: Local[int] = 0
_animation_event: Local[str] = ""

# Seconds, from a clock that reset_timer() doesn't change.
@no_refresh
def _animation_clock():
    return days_since_2000() * 86400

@no_refresh
def _show_animation_frame(frame):
    global _animation_shown
    _animation_shown = frame
    switch_costume_to(_animation_frames[_animation_first[_animation] + frame])

@no_refresh
def _restart_animation():
    global _animation_started, _animation_done
    if _animation >= 0:
        _animation_started = _animation_clock()
        _animation_done = False
        _show_animation_frame(0)

@no_refresh
def _play_animation(name):
    global _animation
    # Scratch works out both sides of "and", so the list is only read once _animation is a place.
    if _animation >= 0 and not _animation_done:
        if _animation_names[_animation] == name:
            return
    for i in range(len(_animation_names)):
        if _animation_names[i] == name:
            _animation = i
            _restart_animation()
            return

@no_refresh
def _stop_animation():
    global _animation
    _animation = -1

@no_refresh
def _animation_finished():
    return _animation_done

@no_refresh
def _current_animation():
    if _animation < 0:
        return ""
    return _animation_names[_animation]

@no_refresh
def _animation_frame():
    return max(_animation_shown, 0)

@no_refresh
def _set_animation_frame(frame):
    global _animation_started, _animation_done
    if _animation < 0:
        return
    shown = max(0, min(math.floor(frame), _animation_length[_animation] - 1))
    _animation_started = _animation_clock() - shown / _animation_speed[_animation]
    _animation_done = False
    _show_animation_frame(shown)

@no_refresh
def _step_animation():
    global _animation_done, _animation_event, _animation_finishes
    if _animation < 0 or _animation_done:
        return
    if _animation_mode[_animation] == "manual":
        return
    length = _animation_length[_animation]
    # A frame due exactly now can come out a hair early from rounding, so allow for it.
    passed = math.floor((_animation_clock() - _animation_started) * _animation_speed[_animation] + 0.001)
    frame = 0
    if _animation_mode[_animation] == "loop":
        frame = passed % length
    elif _animation_mode[_animation] == "ping-pong":
        if length > 1:
            frame = passed % (length * 2 - 2)
            if frame >= length:
                frame = length * 2 - 2 - frame
    elif passed >= length:
        frame = length - 1
        _animation_done = True
        _animation_event = _animation_names[_animation]
        _animation_finishes += 1
    else:
        frame = passed
    if frame != _animation_shown:
        _show_animation_frame(frame)

@when_flag_clicked
def _animate():
    while True:
        _step_animation()

@when_i_start_as_clone
def _animate_clone():
    while True:
        _step_animation()
`;
}

// The generated scripts of every sprite with animations.
export function animationScripts(sprites: readonly SpriteInput[]): SourceFile[] {
  return sprites
    .filter((s) => s.animations?.length)
    .map((s) => ({
      path: animationPath(s.name),
      source: animationScript(s.name, s.animations ?? []),
      readOnly: true,
    }));
}
