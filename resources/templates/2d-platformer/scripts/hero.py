# pyrite: sprite=Hero
# Runs with the arrow keys or A and D, and jumps with Space, W or the up arrow.
import game
import tilemap

SPEED = 4.5
JUMP = 11.5
GRAVITY = 0.8
# Scratch steps for the hero's body. It's a little smaller than the picture.
WIDTH = 20
HEIGHT = 28

speed_y = 0
on_ground = False
# Frames left in which a jump still counts after walking off an edge.
grace = 0

@no_refresh
def fits(x, y):
    return not tilemap.is_blocked(x, y, WIDTH, HEIGHT)

@no_refresh
def fall():
    global speed_y, on_ground, grace
    speed_y = max(speed_y - GRAVITY, -12)
    on_ground = False
    # One step at a time, so the hero stops exactly on the ground and never goes through it.
    step = 1 if speed_y > 0 else -1
    for i in range(round(abs(speed_y))):
        if fits(game.hero_x, game.hero_y + step):
            game.hero_y += step
        else:
            if step < 0:
                on_ground = True
                grace = 5
            speed_y = 0
            return

@no_refresh
def respawn():
    global speed_y
    game.lives -= 1
    game.hero_x = game.start_x
    game.hero_y = game.start_y
    speed_y = 0
    start_sound("hurt")

@no_refresh
def touch_tiles():
    tile = tilemap.tile_at(game.hero_x, game.hero_y)
    if tile == "o":
        tilemap.set_tile_at(game.hero_x, game.hero_y, " ")
        game.coins += 1
        start_sound("pickup")
    elif tile == "f":
        game.won = True
    elif tile == "^" or game.hero_y < 24:
        respawn()

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def play():
    global speed_y, grace
    speed_y = 0
    steps = 0
    show()
    while game.playing:
        dx = 0
        if key_pressed("right arrow") or key_pressed("d"):
            dx = SPEED
            point_in_direction(90)
        if key_pressed("left arrow") or key_pressed("a"):
            dx = -SPEED
            point_in_direction(-90)
        if dx != 0 and fits(game.hero_x + dx, game.hero_y):
            game.hero_x += dx
            steps += 1
        grace -= 1
        if grace > 0 and (key_pressed("space") or key_pressed("w") or key_pressed("up arrow")):
            speed_y = JUMP
            grace = 0
            start_sound("jump")
        fall()
        touch_tiles()
        if not on_ground:
            switch_costume_to("hero-jump")
        elif dx != 0 and steps // 5 % 2 == 1:
            switch_costume_to("hero-2")
        else:
            switch_costume_to("hero-1")
        tilemap.look_at(game.hero_x, game.hero_y)
        tilemap.put_at(game.hero_x, game.hero_y)
    hide()

# Slimes call this when they touch the hero from the side.
@when_i_receive("bitten")
def bitten():
    respawn()

@when_i_receive("bounce")
def bounce():
    global speed_y
    speed_y = 9
