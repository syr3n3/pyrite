# The revolver: six shots, then R loads more from the bullets in the player's pocket. It loads
# by itself when it's empty and Space is pressed.
import enemies
import math
import player

SHOTS = 6
# Bullets in a box picked up off the floor.
BOX = 12
# Frames between shots, and frames it takes to load.
COOLDOWN = 12
LOAD_TIME = 36

loaded = SHOTS
pocket = BOX
cooldown = 0
loading = 0

@no_refresh
def reset():
    global loaded, pocket, cooldown, loading
    loaded = SHOTS
    pocket = BOX
    cooldown = 0
    loading = 0

@no_refresh
def start_loading():
    global loading
    loading = LOAD_TIME
    start_sound("rv-open")

@no_refresh
def load():
    global loading, loaded, pocket
    loading -= 1
    if loading == LOAD_TIME // 2:
        start_sound("rv-load")
    if loading == 0:
        bullets = min(SHOTS - loaded, pocket)
        loaded += bullets
        pocket -= bullets
        start_sound("rv-close")

@no_refresh
def fire():
    global loaded, cooldown
    if loaded > 0:
        loaded -= 1
        cooldown = COOLDOWN
        start_sound("shot")
        enemies.shoot()
    elif pocket > 0:
        start_loading()
    else:
        cooldown = COOLDOWN
        start_sound("clang")
        player.tell("NO BULLETS LEFT")

@no_refresh
def update():
    global cooldown, pocket
    cooldown = max(cooldown - 1, 0)
    pocket += player.pick_up(BOX)
    if loading > 0:
        load()
    elif key_pressed("r") and loaded < SHOTS and pocket > 0:
        start_loading()
    elif key_pressed("space") and cooldown == 0:
        fire()

# The picture for what the revolver is doing: loading, firing, kicking back, or still.
@no_refresh
def picture():
    if loading > LOAD_TIME * 2 // 3:
        return "revolver-load-1"
    if loading > LOAD_TIME // 3:
        return "revolver-load-2"
    if loading > 0:
        return "revolver-load-3"
    if cooldown >= COOLDOWN - 2:
        return "revolver-fire"
    if cooldown >= COOLDOWN - 5:
        return "revolver-kick-1"
    if cooldown >= COOLDOWN - 8:
        return "revolver-kick-2"
    return "revolver"

# Draws the revolver over the view. It sways a little while the player walks.
@no_refresh
def draw(sway):
    switch_costume_to(picture())
    go_to_xy(math.sin(sway * 8) * 6, -40 - abs(math.cos(sway * 8)) * 4)
    stamp()
