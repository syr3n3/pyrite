# pyrite: sprite=Hero
# Walks with the arrow keys or WASD, picks up coins and keys, and opens doors with keys.
import game
import settings
import tilemap

# Steps per frame. The game runs at 30 frames a second.
SPEED = 4
# The hero's body, in steps.
SIZE = 20

# Walking into a locked door with a key opens it.
@no_refresh
def try_door(x, y):
    if tilemap.tile_at(x, y) == "D" and game.keys > 0:
        tilemap.set_tile_at(x, y, ".")
        game.keys -= 1
        start_sound("door")

@no_refresh
def walk(dx, dy):
    # Trying each direction on its own lets the hero slide along walls.
    if dx != 0:
        try_door(game.hero_x + dx + SIZE / 2 * dx / abs(dx), game.hero_y)
        if not tilemap.is_blocked(game.hero_x + dx, game.hero_y, SIZE, SIZE):
            game.hero_x += dx
    if dy != 0:
        try_door(game.hero_x, game.hero_y + dy + SIZE / 2 * dy / abs(dy))
        if not tilemap.is_blocked(game.hero_x, game.hero_y + dy, SIZE, SIZE):
            game.hero_y += dy

@no_refresh
def pick_up():
    tile = tilemap.tile_at(game.hero_x, game.hero_y)
    if tile == "o":
        tilemap.set_tile_at(game.hero_x, game.hero_y, ".")
        game.pick_up_coin()
        start_sound("pickup")
    elif tile == "k":
        tilemap.set_tile_at(game.hero_x, game.hero_y, ".")
        game.keys += 1
        start_sound("pickup")
    elif tile == ">" and (not settings.COINS or game.coins == game.coins_needed):
        game.left_room = True

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def play():
    steps = 0
    show()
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
            steps += 1
            switch_costume_to("hero-1" if steps // 5 % 2 == 0 else "hero-2")
        pick_up()
        tilemap.look_at(game.hero_x, game.hero_y)
        tilemap.put_at(game.hero_x, game.hero_y)
    hide()
