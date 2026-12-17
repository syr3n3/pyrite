# pyrite: sprite=Hero
# Walks with the arrow keys or WASD, picks up coins and keys, and opens doors with keys.
import game
import settings
import tilemap

# Steps per frame. The game runs at 30 frames a second.
SPEED = 4
# The hero's body, in steps.
SIZE = 20

# Doors are tiles tagged "door" in the tileset. They are shut until opened with a key.
@no_refresh
def door_at(x, y):
    return tilemap.tag_at(x, y) == "door"

# Whether the hero's body would touch a wall, water, a tree or a shut door here.
@no_refresh
def blocked(x, y):
    if tilemap.is_blocked(x, y, SIZE, SIZE):
        return True
    left = x - SIZE / 2
    right = x + SIZE / 2 - 0.01
    bottom = y - SIZE / 2
    top = y + SIZE / 2 - 0.01
    return door_at(left, bottom) or door_at(right, bottom) or door_at(left, top) or door_at(right, top)

# Walking into a locked door with a key opens it.
@no_refresh
def try_door(x, y):
    if door_at(x, y) and game.keys > 0:
        tilemap.set_tile("walls", x, y, 0)
        game.keys -= 1
        start_sound("door")

@no_refresh
def walk(dx, dy):
    # Trying each direction on its own lets the hero slide along walls.
    if dx != 0:
        try_door(game.hero_x + dx + SIZE / 2 * dx / abs(dx), game.hero_y)
        if not blocked(game.hero_x + dx, game.hero_y):
            game.hero_x += dx
    if dy != 0:
        try_door(game.hero_x, game.hero_y + dy + SIZE / 2 * dy / abs(dy))
        if not blocked(game.hero_x, game.hero_y + dy):
            game.hero_y += dy

# Whether a place on the map is in the same tile as the hero.
@no_refresh
def here(x, y):
    size = tilemap.tile_size
    return x // size == game.hero_x // size and y // size == game.hero_y // size

@no_refresh
def pick_up():
    for i in range(len(game.coin_x)):
        if here(game.coin_x[i], game.coin_y[i]):
            game.coin_x.pop(i)
            game.coin_y.pop(i)
            game.pick_up_coin()
            start_sound("pickup")
            break
    for i in range(len(game.key_x)):
        if here(game.key_x[i], game.key_y[i]):
            game.key_x.pop(i)
            game.key_y.pop(i)
            game.keys += 1
            start_sound("pickup")
            break
    on_exit = tilemap.tag_at(game.hero_x, game.hero_y) == "exit"
    if on_exit and (not settings.COINS or game.coins == game.coins_needed):
        game.left_room = True

# Walking up shows the hero's back, down their front, and sideways their side. Standing still
# shows the first frame.
@no_refresh
def animate(dx, dy):
    if dx == 0 and dy == 0:
        set_animation_frame(0)
        stop_animation()
    elif dy > 0:
        play_animation("hero-up")
    elif dy < 0:
        play_animation("hero-down")
    else:
        play_animation("hero-side")

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def play():
    show()
    play_animation("hero-down")
    while game.playing:
        dx = 0
        dy = 0
        if key_pressed("right arrow") or key_pressed("d"):
            dx = SPEED
            point_in_direction(90)
        if key_pressed("left arrow") or key_pressed("a"):
            dx = -SPEED
            point_in_direction(-90)
        if key_pressed("up arrow") or key_pressed("w"):
            dy = SPEED
        if key_pressed("down arrow") or key_pressed("s"):
            dy = -SPEED
        if dx != 0 or dy != 0:
            walk(dx, dy)
        animate(dx, dy)
        pick_up()
        tilemap.look_at(game.hero_x, game.hero_y)
        # The picture's feet are at its rotation centre, at the bottom of the hero's body.
        tilemap.put_at(game.hero_x, game.hero_y - SIZE / 2)
    hide()
