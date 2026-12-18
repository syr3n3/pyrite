# pyrite: sprite=Hero
# Walks with the arrow keys or WASD, and tiptoes without a sound while Z is held. Creaky boards
# are loud however the hero walks on them. Space hides in a wardrobe next to the hero, and
# Space again comes out.
import game
import tilemap

# Steps per frame. The game runs at 30 frames a second.
WALK = 3.4
TIPTOE = 1.6
# The hero's body, in steps.
SIZE = 18
# How far away the butler hears the hero, in steps.
FOOTSTEPS = 150
CREAK = 300

# Frames spent walking, to space out the footstep sounds.
steps = 0
# Space hides and comes out once each time it is pressed, not every frame it is held.
space_was_down = True

# Whether the hero's body would touch a wall, furniture, a wardrobe or the way out here.
@no_refresh
def blocked(x, y):
    left = x - SIZE / 2
    right = x + SIZE / 2 - 0.01
    bottom = y - SIZE / 2
    top = y + SIZE / 2 - 0.01
    if not game.open_at(left, bottom) or not game.open_at(right, bottom):
        return True
    return not game.open_at(left, top) or not game.open_at(right, top)

# Walking into the way out with the key gets the hero out.
@no_refresh
def try_way_out(x, y):
    if game.has_key and tilemap.tag_at(x, y) == "exit":
        game.escaped = True

@no_refresh
def walk(dx, dy):
    # Trying each direction on its own lets the hero slide along walls.
    if dx != 0:
        try_way_out(game.hero_x + dx + SIZE / 2 * dx / abs(dx), game.hero_y)
        if not blocked(game.hero_x + dx, game.hero_y):
            game.hero_x += dx
    if dy != 0:
        try_way_out(game.hero_x, game.hero_y + dy + SIZE / 2 * dy / abs(dy))
        if not blocked(game.hero_x, game.hero_y + dy):
            game.hero_y += dy

@no_refresh
def make_noise(moving, tiptoeing):
    global steps
    game.noise = 0
    if not moving:
        return
    steps += 1
    if tilemap.tag_at(game.hero_x, game.hero_y) == "creaky":
        game.noise = CREAK
        if steps % 12 == 1:
            start_sound("creak")
    elif not tiptoeing:
        game.noise = FOOTSTEPS
        if steps % 10 == 1:
            start_sound("footstep")

# Whether there is a wardrobe in the tile next to the hero, on any side.
@no_refresh
def wardrobe_near():
    size = tilemap.tile_size
    x = game.hero_x
    y = game.hero_y
    if tilemap.tag_at(x + size, y) == "wardrobe" or tilemap.tag_at(x - size, y) == "wardrobe":
        return True
    return tilemap.tag_at(x, y + size) == "wardrobe" or tilemap.tag_at(x, y - size) == "wardrobe"

@no_refresh
def pick_up_key():
    if not game.has_key and abs(game.hero_x - game.key_x) < 20 and abs(game.hero_y - game.key_y) < 20:
        game.take_key()
        start_sound("pickup")

@no_refresh
def animate(dx, dy):
    if dx == 0 and dy == 0:
        set_animation_frame(0)
        stop_animation()
    elif dy > 0:
        play_animation("hero-up")
    elif dy < 0:
        play_animation("hero-down")
    elif dx > 0:
        play_animation("hero-right")
    else:
        play_animation("hero-left")

@no_refresh
def hide_or_come_out():
    global space_was_down
    space = key_pressed("space")
    if space and not space_was_down and (game.hiding or wardrobe_near()):
        game.hiding = not game.hiding
        start_sound("door-creak")
    space_was_down = space

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def play():
    global space_was_down
    space_was_down = True
    switch_costume_to("hero-down-1")
    while game.playing:
        hide_or_come_out()
        if game.hiding:
            hide()
            game.noise = 0
        else:
            show()
            tiptoeing = key_pressed("z")
            speed = TIPTOE if tiptoeing else WALK
            dx = 0
            dy = 0
            if key_pressed("right arrow") or key_pressed("d"):
                dx = speed
            if key_pressed("left arrow") or key_pressed("a"):
                dx = -speed
            if key_pressed("up arrow") or key_pressed("w"):
                dy = speed
            if key_pressed("down arrow") or key_pressed("s"):
                dy = -speed
            if dx != 0 or dy != 0:
                walk(dx, dy)
            make_noise(dx != 0 or dy != 0, tiptoeing)
            animate(dx, dy)
            pick_up_key()
        tilemap.look_at(game.hero_x, game.hero_y)
        # The picture's middle is the middle of the hero's tile.
        tilemap.put_at(game.hero_x, game.hero_y + 6)
    hide()
