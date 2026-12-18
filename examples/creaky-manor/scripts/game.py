# What every sprite needs to know. The other scripts use it with "import game".
import tilemap

# The floors are the maps floor-1, floor-2 and floor-3, drawn in the tilemap editor.
FLOORS = 3
LIVES = 3

floor = 1
lives = LIVES
playing = False
# Set when the hero walks out of the way out with the key.
escaped = False
caught = False
has_key = False
hiding = False
# How far away the butler can hear the hero this frame, in steps. 0 is silent.
noise = 0

# Where things are on the map.
hero_x = 0
hero_y = 0
butler_x = 0
butler_y = 0
key_x = 0
key_y = 0
exit_x = 0
exit_y = 0

@no_refresh
def floor_name():
    if floor == 1:
        return "THE HALL"
    if floor == 2:
        return "THE LIBRARY"
    return "THE CELLAR"

# Whether someone can stand here. Walls, furniture, wardrobes and the way out are in the way.
@no_refresh
def open_at(x, y):
    if tilemap.is_solid(x, y):
        return False
    tag = tilemap.tag_at(x, y)
    return tag != "wardrobe" and tag != "exit"

# Finds the way out: the tile tagged "exit".
@no_refresh
def find_exit():
    global exit_x, exit_y
    for row in range(tilemap.rows):
        for column in range(tilemap.columns):
            x = (column + 0.5) * tilemap.tile_size
            y = (row + 0.5) * tilemap.tile_size
            if tilemap.tag_at(x, y) == "exit":
                exit_x = x
                exit_y = y

def new_game():
    global floor, lives
    floor = 1
    lives = LIVES

@no_refresh
def new_floor():
    global escaped, caught, has_key, hiding, noise, hero_x, hero_y, key_x, key_y
    escaped = False
    caught = False
    has_key = False
    hiding = False
    noise = 0
    tilemap.load(f"floor-{floor}")
    hero_x = tilemap.start_x()
    hero_y = tilemap.start_y()
    key_x = tilemap.marker_x("item", 0)
    key_y = tilemap.marker_y("item", 0)
    find_exit()

# The open way out is the tile after the shut one in the tileset.
@no_refresh
def take_key():
    global has_key
    has_key = True
    tilemap.set_tile("walls", exit_x, exit_y, tilemap.tile_on("walls", exit_x, exit_y) + 1)
