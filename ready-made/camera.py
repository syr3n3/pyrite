# A camera that follows the player around a world bigger than the stage. Other scripts use it
# with "import camera":
#
#     camera.follow(player_x, player_y)     # once a frame, from the player
#     camera.place(my_x, my_y)              # once a frame, from everything else in the world
#
# Positions are in world steps; the camera works out where on the stage they are.

SMOOTHING = 0.2     # how much of the way to the player the camera moves each frame; 1 is at once
# The edges of the world. The camera stops at them, so the stage never shows past the edge.
WORLD_LEFT = -1000
WORLD_RIGHT = 1000
WORLD_BOTTOM = -180
WORLD_TOP = 540

x = 0
y = 0

@no_refresh
def follow(target_x, target_y):
    global x, y
    x += (target_x - x) * SMOOTHING
    y += (target_y - y) * SMOOTHING
    x = max(WORLD_LEFT + 240, min(WORLD_RIGHT - 240, x))
    y = max(WORLD_BOTTOM + 180, min(WORLD_TOP - 180, y))

# Jumps straight to a place, for the start of a level.
def jump_to(target_x, target_y):
    global x, y
    x = target_x
    y = target_y
    follow(target_x, target_y)

def screen_x(world_x):
    return world_x - x

def screen_y(world_y):
    return world_y - y

# Moves the sprite that calls it to its place on the stage, hiding it while it's off the stage.
@no_refresh
def place(world_x, world_y):
    sx = screen_x(world_x)
    sy = screen_y(world_y)
    if abs(sx) > 280 or abs(sy) > 220:
        hide()
    else:
        show()
        go_to_xy(sx, sy)
