# Maps made of square tiles, drawn by stamping, with a camera that follows the player.
#
# Every tile is one character. The sprite that draws the map needs a costume for each, named
# "tile " and the character, such as "tile #". A space is an empty tile.
#
#     import tilemap
#
#     tilemap.begin(32)
#     tilemap.add_row("########")
#     tilemap.add_row("#      #")
#     tilemap.add_row("########")
#     tilemap.set_solid("#")
#
# Positions are in steps, like the stage's, with (0, 0) at the bottom left corner of the map.
# Scratch sees "a" and "A" as the same when comparing, so don't use both as tiles.

tiles = []
columns = 0
rows = 0
tile_size = 32
solid_tiles = ""

# The place on the map shown in the middle of the stage.
camera_x = 0
camera_y = 0

# Starts a new map with tiles of this many steps.
@no_refresh
def begin(size_of_tile):
    global columns, rows, tile_size
    tiles.clear()
    columns = 0
    rows = 0
    tile_size = size_of_tile

# Adds a row of tiles below the others. Every row should be as long as the first.
@no_refresh
def add_row(row):
    global columns, rows
    if rows == 0:
        columns = len(row)
    for i in range(columns):
        if i < len(row):
            tiles.append(row[i])
        else:
            tiles.append(" ")
    rows += 1

# Which tiles can't be walked through, written one after the other: "#~".
@no_refresh
def set_solid(which):
    global solid_tiles
    solid_tiles = which

# How wide the whole map is, in steps.
@no_refresh
def width():
    return columns * tile_size

# How high the whole map is, in steps.
@no_refresh
def height():
    return rows * tile_size

# Where the tile under a place is in the list of tiles, or -1 off the map.
@no_refresh
def index_at(x, y):
    column = x // tile_size
    row = rows - 1 - y // tile_size
    if column < 0 or column >= columns or row < 0 or row >= rows:
        return -1
    return row * columns + column

# The tile under a place, or a space off the map.
@no_refresh
def tile_at(x, y):
    i = index_at(x, y)
    if i < 0:
        return " "
    return tiles[i]

# Changes the tile under a place, to open a door or take away a coin.
@no_refresh
def set_tile_at(x, y, tile):
    i = index_at(x, y)
    if i >= 0:
        tiles[i] = tile

# Everything off the map is solid, so nothing can leave it.
@no_refresh
def is_solid(x, y):
    i = index_at(x, y)
    if i < 0:
        return True
    return tiles[i] in solid_tiles

# Whether a box of this size, with its middle at (x, y), touches a solid tile. Good for moving:
# try the new x and the new y separately, and walls can be slid along.
@no_refresh
def is_blocked(x, y, box_width, box_height):
    left = x - box_width / 2
    bottom = y - box_height / 2
    across = math.ceil(box_width / tile_size)
    up = math.ceil(box_height / tile_size)
    for i in range(across + 1):
        for j in range(up + 1):
            # The far edges stop just short, so a box exactly as wide as a gap fits in it.
            if is_solid(left + (box_width - 0.01) * i / across, bottom + (box_height - 0.01) * j / up):
                return True
    return False

# Whether there is no solid tile on the straight line between two places.
@no_refresh
def can_see(x1, y1, x2, y2):
    distance = math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))
    steps = math.ceil(distance / (tile_size / 4))
    for i in range(1, steps):
        if is_solid(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps):
            return False
    return True

# Points the camera at a place, without showing anything past the edges of the map.
@no_refresh
def look_at(x, y):
    global camera_x, camera_y
    camera_x = width() / 2
    if width() > 480:
        camera_x = min(max(x, 240), width() - 240)
    camera_y = height() / 2
    if height() > 360:
        camera_y = min(max(y, 180), height() - 180)

# Where a place on the map is on the stage.
@no_refresh
def screen_x(x):
    return x - camera_x

# The same for y.
@no_refresh
def screen_y(y):
    return y - camera_y

# Moves the sprite to a place on the map, or as far as Scratch lets it when that is off the stage.
@no_refresh
def put_at(x, y):
    go_to_xy(x - camera_x, y - camera_y)

# Stamps every tile that shows. The sprite's costume and size are put back afterwards.
@no_refresh
def draw():
    old_costume = costume_number()
    old_size = size()
    set_size_to(100)
    first_column = max((camera_x - 240) // tile_size, 0)
    last_column = min((camera_x + 239) // tile_size, columns - 1)
    first_row = max((camera_y - 180) // tile_size, 0)
    last_row = min((camera_y + 179) // tile_size, rows - 1)
    for row in range(first_row, last_row + 1):
        y = (row + 0.5) * tile_size - camera_y
        for column in range(first_column, last_column + 1):
            tile = tiles[(rows - 1 - row) * columns + column]
            if tile != " ":
                # Scratch won't let a small sprite go past the edge. This costume is as big as the
                # stage, so it can be anywhere, and changing costume doesn't move the sprite.
                switch_costume_to("pyrite:big")
                go_to_xy((column + 0.5) * tile_size - camera_x, y)
                switch_costume_to("tile " + tile)
                stamp()
    switch_costume_to(old_costume)
    set_size_to(old_size)
