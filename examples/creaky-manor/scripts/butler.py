# pyrite: sprite=Butler
# The butler wanders between the patrol markers. When he hears the hero he goes to look, and
# when he sees them he gives chase. He can't see into wardrobes.
import game
import math
import tilemap

# Steps per frame on the first floor. He is a little quicker on each floor down.
WANDER_SPEED = 1.4
HUNT_SPEED = 2.4
CHASE_SPEED = 2.9
# How far he can see, and how close he has to be to catch the hero, in steps.
SIGHT = 260
REACH = 20
# Frames he looks around where he heard something before he gives up.
LOOK_TIME = 45

# "wander", "hunt", "chase" or "look".
mood = "wander"
look_left = 0
# The tiles of the patrol markers, and which one he is walking to.
patrol = []
patrol_stop = 0
# The tile he last heard or saw the hero in.
heard = 0

# Which tiles he can stand on, worked out once for each floor.
open_tiles = []
# How many steps each tile is from where he is going, walking round walls. -1 is out of reach.
distance = []
queue = []
target = -1
# The middle of the tile he is walking to next.
next_x = 0
next_y = 0

@no_refresh
def tile_of(x, y):
    return (y // tilemap.tile_size) * tilemap.columns + x // tilemap.tile_size

@no_refresh
def middle_x(tile):
    return (tile % tilemap.columns + 0.5) * tilemap.tile_size

@no_refresh
def middle_y(tile):
    return (tile // tilemap.columns + 0.5) * tilemap.tile_size

@no_refresh
def find_open_tiles():
    open_tiles.clear()
    for tile in range(tilemap.columns * tilemap.rows):
        open_tiles.append(game.open_at(middle_x(tile), middle_y(tile)))

@no_refresh
def visit(tile, far):
    if distance[tile] == -1 and open_tiles[tile]:
        distance[tile] = far
        queue.append(tile)

# Works out how far every tile is from the one he is heading for, by spreading out from it one
# tile at a time.
@no_refresh
def head_for(tile):
    global target
    if tile == target:
        return
    target = tile
    distance.clear()
    queue.clear()
    for i in range(tilemap.columns * tilemap.rows):
        distance.append(-1)
    distance[tile] = 0
    queue.append(tile)
    n = 0
    while n < len(queue):
        here = queue[n]
        n += 1
        further = distance[here] + 1
        column = here % tilemap.columns
        if column > 0:
            visit(here - 1, further)
        if column < tilemap.columns - 1:
            visit(here + 1, further)
        if here >= tilemap.columns:
            visit(here - tilemap.columns, further)
        if here + tilemap.columns < len(distance):
            visit(here + tilemap.columns, further)

# Whether this tile is nearer where he is going than the best one so far.
@no_refresh
def nearer(tile, best):
    if distance[tile] < 0:
        return False
    return distance[best] < 0 or distance[tile] < distance[best]

# The next tile on the way: the one next to his that is nearest to where he is going.
@no_refresh
def pick_next():
    global next_x, next_y
    here = tile_of(game.butler_x, game.butler_y)
    best = here
    column = here % tilemap.columns
    if column > 0 and nearer(here - 1, best):
        best = here - 1
    if column < tilemap.columns - 1 and nearer(here + 1, best):
        best = here + 1
    if here >= tilemap.columns and nearer(here - tilemap.columns, best):
        best = here - tilemap.columns
    if here + tilemap.columns < len(distance) and nearer(here + tilemap.columns, best):
        best = here + tilemap.columns
    next_x = middle_x(best)
    next_y = middle_y(best)

@no_refresh
def walk(speed):
    speed = speed * (1 + (game.floor - 1) * 0.1)
    dx = next_x - game.butler_x
    dy = next_y - game.butler_y
    if abs(dx) <= speed and abs(dy) <= speed:
        game.butler_x = next_x
        game.butler_y = next_y
        pick_next()
    elif abs(dx) > speed:
        game.butler_x += speed if dx > 0 else -speed
        play_animation("butler-right" if dx > 0 else "butler-left")
    else:
        game.butler_y += speed if dy > 0 else -speed
        play_animation("butler-up" if dy > 0 else "butler-down")

@no_refresh
def arrived():
    return tile_of(game.butler_x, game.butler_y) == target

@no_refresh
def distance_to_hero():
    return math.sqrt((game.hero_x - game.butler_x) ** 2 + (game.hero_y - game.butler_y) ** 2)

@no_refresh
def sees_hero():
    if game.hiding or distance_to_hero() > SIGHT:
        return False
    return tilemap.can_see(game.butler_x, game.butler_y, game.hero_x, game.hero_y)

@no_refresh
def decide():
    global mood, heard, look_left, patrol_stop
    if sees_hero():
        if mood != "chase":
            start_sound("heartbeat")
        mood = "chase"
        heard = tile_of(game.hero_x, game.hero_y)
    elif mood == "chase":
        # He lost sight of the hero, so he goes to where they were.
        mood = "hunt"
    elif game.noise > distance_to_hero():
        mood = "hunt"
        heard = tile_of(game.hero_x, game.hero_y)
    if mood == "chase":
        head_for(heard)
        walk(CHASE_SPEED)
    elif mood == "hunt":
        head_for(heard)
        walk(HUNT_SPEED)
        if arrived():
            mood = "look"
            look_left = LOOK_TIME
    elif mood == "look":
        look_left -= 1
        stop_animation()
        # He looks one way, then the other.
        switch_costume_to("butler-left-1" if look_left > LOOK_TIME / 2 else "butler-right-1")
        if look_left == 0:
            mood = "wander"
    else:
        head_for(patrol[patrol_stop])
        walk(WANDER_SPEED)
        if arrived():
            patrol_stop = pick_random(0, len(patrol) - 1)

@no_refresh
def begin():
    global mood, target, patrol_stop
    mood = "wander"
    target = -1
    game.butler_x = tilemap.marker_x("enemy", 0)
    game.butler_y = tilemap.marker_y("enemy", 0)
    find_open_tiles()
    patrol.clear()
    for i in range(tilemap.marker_count("other")):
        patrol.append(tile_of(tilemap.marker_x("other", i), tilemap.marker_y("other", i)))
    patrol_stop = pick_random(0, len(patrol) - 1)
    head_for(patrol[patrol_stop])
    pick_next()

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def play():
    begin()
    show()
    while game.playing:
        decide()
        if not game.hiding and abs(game.hero_x - game.butler_x) < REACH and abs(game.hero_y - game.butler_y) < REACH:
            game.caught = True
        tilemap.put_at(game.butler_x, game.butler_y + 6)
    hide()
