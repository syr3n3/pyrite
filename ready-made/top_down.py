# Top-down movement: walks in eight directions with the arrow keys or WASD, speeding up and
# slowing down smoothly, and stays on the stage.

# How it moves. Speeds are in steps per frame, and games run at 30 frames a second.
SPEED: Local[float] = 4                 # the fastest it walks
ACCELERATION: Local[float] = 0.8        # speed gained each frame a key is held
FRICTION: Local[float] = 0.8            # speed lost each frame no key is held
# Half its width and height, so it stops at the edge of the stage rather than past it.
HALF_WIDTH: Local[int] = 16
HALF_HEIGHT: Local[int] = 16

speed_x: Local[float] = 0
speed_y: Local[float] = 0

@no_refresh
def towards(speed, direction):
    if direction != 0:
        return max(-SPEED, min(SPEED, speed + direction * ACCELERATION))
    if abs(speed) <= FRICTION:
        return 0
    if speed > 0:
        return speed - FRICTION
    return speed + FRICTION

@no_refresh
def held(key, other):
    return key_pressed(key) or key_pressed(other)

@no_refresh
def step():
    global speed_x, speed_y
    dx = 0
    dy = 0
    if held("right arrow", "d"):
        dx += 1
    if held("left arrow", "a"):
        dx -= 1
    if held("up arrow", "w"):
        dy += 1
    if held("down arrow", "s"):
        dy -= 1
    speed_x = towards(speed_x, dx)
    speed_y = towards(speed_y, dy)
    if dx > 0:
        point_in_direction(90)
    elif dx < 0:
        point_in_direction(-90)
    # Walking diagonally is no faster than walking straight.
    scale = 0.7071 if speed_x != 0 and speed_y != 0 else 1
    set_x_to(max(-240 + HALF_WIDTH, min(240 - HALF_WIDTH, x_position() + speed_x * scale)))
    set_y_to(max(-180 + HALF_HEIGHT, min(180 - HALF_HEIGHT, y_position() + speed_y * scale)))

@when_flag_clicked
def walk():
    set_rotation_style("left-right")
    while True:
        step()
