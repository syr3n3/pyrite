# pyrite: sprite=Hero
# Runs with the arrow keys or A and D, and jumps with Space, W or the up arrow. Holding jump
# longer jumps higher.
import game
import settings
import tilemap

# How the hero moves. Change these to change how the game feels. Speeds are in steps per
# frame, and the game runs at 30 frames a second.
RUN_SPEED = 4.5           # the fastest the hero runs
ACCELERATION = 0.9        # speed gained each frame a direction is held, on the ground
AIR_ACCELERATION = 0.6    # the same in the air, so jumps can be steered a little
FRICTION = 0.9            # speed lost each frame no direction is held, on the ground
GRAVITY = 0.75            # pulls the hero down a little more every frame
JUMP_STRENGTH = 11.5      # speed upwards at the start of a jump
JUMP_CUT = 0.4            # letting go of jump on the way up keeps this much of the speed
MAX_FALL = 12             # the fastest the hero falls
COYOTE_FRAMES = 6         # a jump still works this many frames after running off an edge
JUMP_BUFFER_FRAMES = 6    # a jump pressed this many frames before landing happens on landing

# The hero's body, in steps. It's a little smaller than the picture.
WIDTH = 20
HEIGHT = 28

speed_x = 0
speed_y = 0
on_ground = False
# From the start of a jump until jump is let go or the hero stops going up.
rising = False
# Frames left in which a jump still counts, after leaving the ground or pressing jump.
coyote = 0
buffer = 0
jump_was_down = False
# Set on landing, until the landing animation has played.
landing = False

@no_refresh
def fits(x, y):
    return not tilemap.is_blocked(x, y, WIDTH, HEIGHT)

@no_refresh
def run(direction):
    global speed_x
    if direction != 0:
        if on_ground:
            speed_x += direction * ACCELERATION
        else:
            speed_x += direction * AIR_ACCELERATION
        speed_x = max(-RUN_SPEED, min(RUN_SPEED, speed_x))
    elif on_ground:
        if abs(speed_x) <= FRICTION:
            speed_x = 0
        elif speed_x > 0:
            speed_x -= FRICTION
        else:
            speed_x += FRICTION

@no_refresh
def jump(jump_down):
    global speed_y, rising, coyote, buffer, jump_was_down
    if on_ground:
        coyote = COYOTE_FRAMES
    else:
        coyote -= 1
    if jump_down and not jump_was_down:
        buffer = JUMP_BUFFER_FRAMES
    else:
        buffer -= 1
    jump_was_down = jump_down
    if buffer > 0 and coyote > 0:
        speed_y = JUMP_STRENGTH
        rising = True
        buffer = 0
        coyote = 0
        start_sound("jump")
    if rising and (not jump_down or speed_y <= 0):
        if speed_y > 0:
            speed_y *= JUMP_CUT
        rising = False

# Both move one step at a time, so the hero stops exactly against walls and floors.
@no_refresh
def move_x():
    global speed_x
    step = 1 if speed_x > 0 else -1
    for i in range(round(abs(speed_x))):
        if fits(game.hero_x + step, game.hero_y):
            game.hero_x += step
        else:
            speed_x = 0
            return

@no_refresh
def move_y():
    global speed_y, on_ground
    on_ground = False
    step = 1 if speed_y > 0 else -1
    for i in range(round(abs(speed_y))):
        if fits(game.hero_x, game.hero_y + step):
            game.hero_y += step
        else:
            if step < 0:
                on_ground = True
            speed_y = 0
            return

@no_refresh
def respawn():
    global speed_x, speed_y, rising
    game.lives -= 1
    game.hero_x = game.start_x
    game.hero_y = game.start_y
    speed_x = 0
    speed_y = 0
    rising = False
    start_sound("hurt")
    play_animation("hero-hurt")
    restart_animation()

# Picks up a coin in the same tile as the hero.
@no_refresh
def take_coin():
    column = game.hero_x // tilemap.tile_size
    row = game.hero_y // tilemap.tile_size
    for i in range(len(game.coin_x)):
        if game.coin_x[i] // tilemap.tile_size == column and game.coin_y[i] // tilemap.tile_size == row:
            game.coin_x.pop(i)
            game.coin_y.pop(i)
            game.coins += 1
            start_sound("pickup")
            return

# Checkpoints, the flag, and anything tagged "hazard" in the tileset, like spikes.
@no_refresh
def touch_tiles():
    tag = tilemap.tag_at(game.hero_x, game.hero_y)
    if tag == "checkpoint":
        game.start_x = game.hero_x
        game.start_y = game.hero_y
    elif tag == "goal":
        game.reached_flag = True
    take_coin()
    feet = game.hero_y - HEIGHT / 2 + 2
    if tilemap.is_hazard(game.hero_x, game.hero_y) or tilemap.is_hazard(game.hero_x, feet) or game.hero_y < 24:
        respawn()

# Jumps show how high the hero is going: crouching to jump, rising, at the top, and falling.
@no_refresh
def jump_frame():
    if speed_y > JUMP_STRENGTH - GRAVITY * 2:
        return 0
    if speed_y > 3:
        return 1
    if speed_y > -3:
        return 2
    return 3

@no_refresh
def animate(direction):
    global landing
    if current_animation() == "hero-hurt" and not animation_finished():
        return
    if not on_ground:
        landing = False
        play_animation("hero-jump")
        set_animation_frame(jump_frame())
    elif current_animation() == "hero-jump":
        landing = True
        play_animation("hero-land")
    elif direction != 0:
        landing = False
        play_animation("hero-run")
    elif not landing:
        play_animation("hero-idle")

@when_animation_finished("hero-land")
def landed():
    global landing
    landing = False

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def play():
    global speed_x, speed_y, on_ground, rising, coyote, buffer, jump_was_down, landing
    landing = False
    play_animation("hero-idle")
    speed_x = 0
    speed_y = 0
    on_ground = False
    rising = False
    coyote = 0
    buffer = 0
    jump_was_down = False
    show()
    while game.playing:
        direction = 0
        if key_pressed("right arrow") or key_pressed("d"):
            direction += 1
            point_in_direction(90)
        if key_pressed("left arrow") or key_pressed("a"):
            direction -= 1
            point_in_direction(-90)
        run(direction)
        jump(key_pressed("space") or key_pressed("w") or key_pressed("up arrow"))
        speed_y = max(speed_y - GRAVITY, -MAX_FALL)
        move_x()
        move_y()
        touch_tiles()
        animate(direction)
        tilemap.look_at(game.hero_x, game.hero_y)
        # The picture's feet are at its rotation centre.
        tilemap.put_at(game.hero_x, game.hero_y - HEIGHT / 2)
    if game.lives <= 0:
        play_animation("hero-death")
        wait_until(animation_finished())
    hide()

# Slimes call this when they touch the hero from the side.
@when_i_receive("bitten")
def bitten():
    respawn()

@when_i_receive("bounce")
def bounce():
    global speed_y, rising
    speed_y = 9
    rising = False
