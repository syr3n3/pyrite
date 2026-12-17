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

@no_refresh
def touch_tiles():
    tile = tilemap.tile_at(game.hero_x, game.hero_y)
    feet = tilemap.tile_at(game.hero_x, game.hero_y - HEIGHT / 2 + 2)
    if tile == "o":
        tilemap.set_tile_at(game.hero_x, game.hero_y, " ")
        game.coins += 1
        start_sound("pickup")
    elif tile == "c" and settings.DIFFICULTY != "hard":
        game.start_x = game.hero_x
        game.start_y = game.hero_y
    elif tile == "f":
        game.reached_flag = True
    if tile == "^" or feet == "^" or game.hero_y < 24:
        respawn()

@no_refresh
def pick_costume():
    if not on_ground:
        switch_costume_to("hero-jump")
    elif speed_x != 0 and timer() * 6 % 2 < 1:
        switch_costume_to("hero-2")
    else:
        switch_costume_to("hero-1")

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def play():
    global speed_x, speed_y, on_ground, rising, coyote, buffer, jump_was_down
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
        pick_costume()
        tilemap.look_at(game.hero_x, game.hero_y)
        tilemap.put_at(game.hero_x, game.hero_y)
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
