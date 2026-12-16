# pyrite: sprite=Hero
# Walks with the arrow keys or WASD, and picks up coins.
import game
import tilemap

SPEED = 4

def walk(dx, dy):
    # Trying each direction on its own lets the hero slide along walls.
    if not tilemap.is_blocked(game.hero_x + dx, game.hero_y, 20, 20):
        game.hero_x += dx
    if not tilemap.is_blocked(game.hero_x, game.hero_y + dy, 20, 20):
        game.hero_y += dy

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
        if tilemap.tile_at(game.hero_x, game.hero_y) == "o":
            tilemap.set_tile_at(game.hero_x, game.hero_y, ".")
            game.pick_up_coin()
            start_sound("pickup")
        tilemap.look_at(game.hero_x, game.hero_y)
        tilemap.put_at(game.hero_x, game.hero_y)
    hide()
