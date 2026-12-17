# Platformer movement: runs with the arrow keys or A and D, and jumps with Space, W or the up
# arrow. Holding jump longer jumps higher, a jump just after running off an edge still works,
# and a jump pressed just before landing happens on landing.
#
# It lands on the ground at GROUND_Y. For levels with platforms, start from the platformer
# template, which moves the same way through a tilemap.

# How it moves. Change these to change how the game feels. Speeds are in steps per frame, and
# games run at 30 frames a second.
RUN_SPEED: Local[float] = 4.5           # the fastest it runs
ACCELERATION: Local[float] = 0.9        # speed gained each frame a direction is held, on the ground
AIR_ACCELERATION: Local[float] = 0.6    # the same in the air, so jumps can be steered a little
FRICTION: Local[float] = 0.9            # speed lost each frame no direction is held, on the ground
GRAVITY: Local[float] = 0.75            # pulls it down a little more every frame
JUMP_STRENGTH: Local[float] = 11.5      # speed upwards at the start of a jump
JUMP_CUT: Local[float] = 0.4            # letting go of jump on the way up keeps this much of the speed
MAX_FALL: Local[int] = 12               # the fastest it falls
COYOTE_FRAMES: Local[int] = 6           # a jump still works this many frames after running off an edge
JUMP_BUFFER_FRAMES: Local[int] = 6      # a jump pressed this many frames before landing happens on landing

# Where its middle is when it stands on the ground, and half its width.
GROUND_Y: Local[int] = -140
HALF_WIDTH: Local[int] = 16

speed_x: Local[float] = 0
speed_y: Local[float] = 0
on_ground: Local[bool] = False
rising: Local[bool] = False
coyote: Local[int] = 0
buffer: Local[int] = 0
jump_was_down: Local[bool] = False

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
    if rising and (not jump_down or speed_y <= 0):
        if speed_y > 0:
            speed_y *= JUMP_CUT
        rising = False

@no_refresh
def fall():
    global speed_y, on_ground
    speed_y = max(-MAX_FALL, speed_y - GRAVITY)
    y = y_position() + speed_y
    on_ground = y <= GROUND_Y
    if on_ground:
        y = GROUND_Y
        speed_y = 0
    set_y_to(y)

@no_refresh
def step():
    direction = 0
    if key_pressed("right arrow") or key_pressed("d"):
        direction += 1
        point_in_direction(90)
    if key_pressed("left arrow") or key_pressed("a"):
        direction -= 1
        point_in_direction(-90)
    run(direction)
    jump(key_pressed("space") or key_pressed("up arrow") or key_pressed("w"))
    fall()
    set_x_to(max(-240 + HALF_WIDTH, min(240 - HALF_WIDTH, x_position() + speed_x)))

@when_flag_clicked
def move():
    set_rotation_style("left-right")
    go_to_xy(0, GROUND_Y)
    while True:
        step()
