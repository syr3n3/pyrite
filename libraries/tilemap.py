# Maps made of square tiles, drawn by stamping, with a camera that follows the player.
#
# Maps drawn in the tilemap editor are loaded by name, with layers, tags and markers:
#
#     import tilemap
#
#     tilemap.load("level-1")
#     x = tilemap.start_x()
#
# Maps can also be written as rows of text, where every tile is one character. The sprite that draws the map needs a costume for each, named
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

# Filled in when the game is built, from the tilemap editor's files.
set_first_tag = load_list("pyrite:tilemaps/set_first_tag")
tag_names = load_list("pyrite:tilemaps/tag_names")
set_tile_size = load_list("pyrite:tilemaps/set_tile_size")
set_first_tile = load_list("pyrite:tilemaps/set_first_tile")
set_first_group = load_list("pyrite:tilemaps/set_first_group")
tile_tags = load_list("pyrite:tilemaps/tile_tags")
tile_groups = load_list("pyrite:tilemaps/tile_groups")
group_names = load_list("pyrite:tilemaps/group_names")
group_sets = load_list("pyrite:tilemaps/group_sets")
autotile_table = load_list("pyrite:tilemaps/autotile_table")
map_names = load_list("pyrite:tilemaps/map_names")
map_sets = load_list("pyrite:tilemaps/map_sets")
map_columns = load_list("pyrite:tilemaps/map_columns")
map_rows = load_list("pyrite:tilemaps/map_rows")
map_layer_count = load_list("pyrite:tilemaps/map_layer_count")
map_first_layer = load_list("pyrite:tilemaps/map_first_layer")
layer_names = load_list("pyrite:tilemaps/layer_names")
map_first_cell = load_list("pyrite:tilemaps/map_first_cell")
map_cells = load_list("pyrite:tilemaps/cells")
map_first_collision = load_list("pyrite:tilemaps/map_first_collision")
map_collision = load_list("pyrite:tilemaps/collision")
map_first_marker = load_list("pyrite:tilemaps/map_first_marker")
map_marker_count = load_list("pyrite:tilemaps/map_marker_count")
marker_kinds = load_list("pyrite:tilemaps/marker_kinds")
marker_xs = load_list("pyrite:tilemaps/marker_x")
marker_ys = load_list("pyrite:tilemaps/marker_y")
marker_names = load_list("pyrite:tilemaps/marker_names")

# The loaded map, counting from 1, or 0 for a map of text rows.
loaded = 0
tileset = 0
layer_count = 0
first_layer = 0
first_marker = 0
marker_total = 0
# Every layer's tile numbers, one layer after another. 0 is an empty cell.
layer_tiles = []
# Each cell's tag number, from the collision layer or else the top tile with a tag.
cell_tags = []
collision = []

# The eight neighbours of a cell, and the number each adds when it's in the same group.
AROUND_X = [0, 1, 1, 1, 0, -1, -1, -1]
AROUND_Y = [-1, -1, 0, 1, 1, 1, 0, -1]
AROUND_BIT = [1, 2, 4, 8, 16, 32, 64, 128]

# The place on the map shown in the middle of the stage.
camera_x = 0
camera_y = 0

# Starts a new map with tiles of this many steps.
@no_refresh
def begin(size_of_tile):
    global columns, rows, tile_size, loaded
    loaded = 0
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

# Loads a map made in the tilemap editor, by its file name without .tilemap.json. Returns False
# when there is no such map.
@no_refresh
def load(name):
    global loaded, tileset, columns, rows, tile_size, layer_count, first_layer, first_marker, marker_total
    m = map_names.index(name)
    if m < 0:
        return False
    loaded = m + 1
    tileset = map_sets[m]
    columns = map_columns[m]
    rows = map_rows[m]
    tile_size = set_tile_size[tileset - 1]
    layer_count = map_layer_count[m]
    first_layer = map_first_layer[m]
    first_marker = map_first_marker[m]
    marker_total = map_marker_count[m]
    size = columns * rows
    first = map_first_cell[m]
    layer_tiles.clear()
    for i in range(layer_count * size):
        layer_tiles.append(map_cells[first + i])
    collision.clear()
    cell_tags.clear()
    for i in range(size):
        collision.append(map_collision[map_first_collision[m] + i])
        cell_tags.append(0)
        update_tag(i)
    return True

# Works out a cell's tag again after its tiles change.
@no_refresh
def update_tag(i):
    tag = collision[i]
    layer = layer_count - 1
    while tag == 0 and layer >= 0:
        tile = layer_tiles[layer * columns * rows + i]
        if tile > 0:
            tag = tile_tags[set_first_tile[tileset - 1] + tile - 1]
        layer -= 1
    cell_tags[i] = tag

# The number of a layer, from its name or its number counting from 1, or -1.
@no_refresh
def find_layer(layer):
    for i in range(layer_count):
        if layer_names[first_layer + i] == layer or layer == i + 1:
            return i
    return -1

# The tag of the place: "solid", "one-way", "hazard", "ladder", a tag of your own, or "".
@no_refresh
def tag_at(x, y):
    i = index_at(x, y)
    if i < 0 or loaded == 0:
        return ""
    tag = cell_tags[i]
    if tag == 0:
        return ""
    return tag_names[set_first_tag[tileset - 1] + tag - 1]

# Whether the place is a platform that can be jumped up through and stood on.
@no_refresh
def is_one_way(x, y):
    return tag_at(x, y) == "one-way"

# Whether the place hurts, like spikes or lava.
@no_refresh
def is_hazard(x, y):
    return tag_at(x, y) == "hazard"

# Whether the place can be climbed.
@no_refresh
def is_ladder(x, y):
    return tag_at(x, y) == "ladder"

# The tile number on a layer under a place, or 0 for none. Tile numbers are the ones the tileset
# editor shows. Layers can be given by name or by number from 1.
@no_refresh
def tile_on(layer, x, y):
    i = index_at(x, y)
    l = find_layer(layer)
    if i < 0 or l < 0:
        return 0
    return layer_tiles[l * columns * rows + i]

# Changes a tile on a layer, 0 to take it away. Autotiles around it pick their piece again.
@no_refresh
def set_tile(layer, x, y, tile):
    i = index_at(x, y)
    l = find_layer(layer)
    if i >= 0 and l >= 0:
        place(l, i, tile)

# Puts a piece of an autotile group on a layer, and lets it and the tiles around it pick the
# right piece.
@no_refresh
def set_autotile(layer, x, y, group):
    i = index_at(x, y)
    l = find_layer(layer)
    if i < 0 or l < 0:
        return
    first = set_first_group[tileset - 1]
    for g in range(first, len(group_names)):
        if group_sets[g] == tileset and group_names[g] == group:
            place(l, i, autotile_table[g * 256])
            return

@no_refresh
def place(l, i, tile):
    layer_tiles[l * columns * rows + i] = tile
    column = i % columns
    row = i // columns
    for dy in range(-1, 2):
        for dx in range(-1, 2):
            c = column + dx
            r = row + dy
            if c >= 0 and c < columns and r >= 0 and r < rows:
                fit_autotile(l, r * columns + c)
                update_tag(r * columns + c)

# Picks the piece of an autotile from the cells around it.
@no_refresh
def fit_autotile(l, i):
    base = l * columns * rows
    tile = layer_tiles[base + i]
    if tile == 0:
        return
    first = set_first_tile[tileset - 1]
    group = tile_groups[first + tile - 1]
    if group == 0:
        return
    mask = 0
    for k in range(8):
        c = i % columns + AROUND_X[k]
        r = i // columns + AROUND_Y[k]
        if c < 0 or c >= columns or r < 0 or r >= rows:
            mask += AROUND_BIT[k]
        else:
            other = layer_tiles[base + r * columns + c]
            if other > 0 and tile_groups[first + other - 1] == group:
                mask += AROUND_BIT[k]
    layer_tiles[base + i] = autotile_table[(group - 1) * 256 + mask]

# How many markers of a kind the map has: "player", "enemy", "item" or "other".
@no_refresh
def marker_count(kind):
    count = 0
    for i in range(first_marker, first_marker + marker_total):
        if marker_kinds[i] == kind:
            count += 1
    return count

# Where a marker of a kind is in the list of all markers, counting that kind from 0, or -1.
@no_refresh
def find_marker(kind, n):
    for i in range(first_marker, first_marker + marker_total):
        if marker_kinds[i] == kind:
            if n == 0:
                return i
            n -= 1
    return -1

# Where the nth marker of a kind is, counting from 0. Markers sit in the middle of their cell.
@no_refresh
def marker_x(kind, n):
    i = find_marker(kind, n)
    if i < 0:
        return 0
    return marker_xs[i]

# The same for y.
@no_refresh
def marker_y(kind, n):
    i = find_marker(kind, n)
    if i < 0:
        return 0
    return marker_ys[i]

# What the nth marker of a kind was called in the editor, such as "slime".
@no_refresh
def marker_name(kind, n):
    i = find_marker(kind, n)
    if i < 0:
        return ""
    return marker_names[i]

# Where the player starts: the first player marker, or the middle of the map.
@no_refresh
def start_x():
    if find_marker("player", 0) < 0:
        return width() / 2
    return marker_x("player", 0)

# The same for y.
@no_refresh
def start_y():
    if find_marker("player", 0) < 0:
        return height() / 2
    return marker_y("player", 0)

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

# The tile under a place, or a space off the map. On a loaded map, the tile number on the top
# layer, or 0.
@no_refresh
def tile_at(x, y):
    if loaded > 0:
        return tile_on(layer_count, x, y)
    i = index_at(x, y)
    if i < 0:
        return " "
    return tiles[i]

# Changes the tile under a place, to open a door or take away a coin. On a loaded map, the tile
# on the top layer.
@no_refresh
def set_tile_at(x, y, tile):
    if loaded > 0:
        set_tile(layer_count, x, y, tile)
        return
    i = index_at(x, y)
    if i >= 0:
        tiles[i] = tile

# Everything off the map is solid, so nothing can leave it.
@no_refresh
def is_solid(x, y):
    i = index_at(x, y)
    if i < 0:
        return True
    if loaded > 0:
        return cell_tags[i] == 1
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
    if loaded > 0:
        draw_layers(first_column, last_column, first_row, last_row)
        switch_costume_to(old_costume)
        set_size_to(old_size)
        return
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

@no_refresh
def draw_layers(first_column, last_column, first_row, last_row):
    costume = "tile:" + str(tileset) + ":"
    for l in range(layer_count):
        base = l * columns * rows
        for row in range(first_row, last_row + 1):
            y = (row + 0.5) * tile_size - camera_y
            for column in range(first_column, last_column + 1):
                tile = layer_tiles[base + (rows - 1 - row) * columns + column]
                if tile > 0:
                    switch_costume_to("pyrite:big")
                    go_to_xy((column + 0.5) * tile_size - camera_x, y)
                    switch_costume_to(costume + str(tile))
                    stamp()
