# Draws 3D levels made in the map editor, and moves things around in them.
#
# Give one hidden sprite this script. Pyrite adds the wall costumes to it when the game is built,
# from the images in assets/textures/ and the levels in levels/.
#
#     import sector3d
#
#     @when_flag_clicked
#     def start():
#         hide()
#         sector3d.load_level(1)
#         while True:
#             sector3d.move_player(4, 0)
#             sector3d.update_level()
#             sector3d.render()
#
# Distances are in world units. A map cell is 64 across, and the player is about 50 tall.
# Angles are in degrees, with 0 facing east and 90 facing north. That is the way sin() and
# cos() count, not the way sprite directions do.
#
# How it draws: a level is a set of flat-sided rooms called sectors, each with its own floor and
# ceiling height. Sectors that touch are joined by portals. Every frame starts in the player's
# sector and goes out through the portals it can see, noting down each wall, floor and sprite.
# Then everything is drawn from far to near, so near things cover far ones. A whole costume can
# be stamped that way without ever having to cut part of it off.

# Filled in when the game is built.
level_names = load_list("pyrite:levels/level_names")
level_first_sector = load_list("pyrite:levels/level_first_sector")
level_sector_count = load_list("pyrite:levels/level_sector_count")
vertex_x = load_list("pyrite:levels/vertex_x")
vertex_y = load_list("pyrite:levels/vertex_y")
sector_first_wall = load_list("pyrite:levels/sector_first_wall")
sector_wall_count = load_list("pyrite:levels/sector_wall_count")
sector_floor = load_list("pyrite:levels/sector_floor")
sector_built_ceiling = load_list("pyrite:levels/sector_built_ceiling")
sector_light = load_list("pyrite:levels/sector_light")
sector_door = load_list("pyrite:levels/sector_door")
sector_door_height = load_list("pyrite:levels/sector_door_height")
sector_kind = load_list("pyrite:levels/sector_kind")
sector_floor_colors = load_list("pyrite:levels/sector_floor_colors")
sector_ceiling_colors = load_list("pyrite:levels/sector_ceiling_colors")
wall_from = load_list("pyrite:levels/wall_from")
wall_to = load_list("pyrite:levels/wall_to")
wall_next = load_list("pyrite:levels/wall_next")
wall_texture = load_list("pyrite:levels/wall_texture")
wall_step_texture = load_list("pyrite:levels/wall_step_texture")
wall_length = load_list("pyrite:levels/wall_length")
placed_level = load_list("pyrite:levels/placed_level")
placed_kind = load_list("pyrite:levels/placed_kind")
placed_x = load_list("pyrite:levels/placed_x")
placed_y = load_list("pyrite:levels/placed_y")
placed_sector = load_list("pyrite:levels/placed_sector")
placed_angle = load_list("pyrite:levels/placed_angle")
# The map editor's "Play from here" puts a level, x, y and sector in this list.
play_from = load_list("pyrite:play_from")
texture_colors = load_list("pyrite:textures/colors")
texture_averages = load_list("pyrite:textures/averages")
costume_names = load_list("pyrite:costumes/names")
costume_widths = load_list("pyrite:costumes/widths")
costume_heights = load_list("pyrite:costumes/heights")

# Where the player is and which way they face.
player_x = 0
player_y = 0
player_angle = 90
player_sector = 0
# How high the player's eyes are. It glides up and down stairs.
eye = 0
EYE_HEIGHT = 44
PLAYER_RADIUS = 16
MAX_STEP = 24
HEADROOM = 56

level = 0
exit_x = -99999
exit_y = -99999
has_key = False
boss_beaten = False
secrets_found = 0
# "spikes" or "crusher" while the player stands in one, and "" otherwise.
danger = ""

# Extra darkness from 0 to 5, for a lantern that has gone out.
darkness = 0

# Everything standing in the level: enemies, pickups, decorations. Change these lists freely.
# A sprite with "" for its costume isn't drawn, and one with "" for its kind has been removed.
sprite_kind = []
sprite_x = []
sprite_y = []
# How high it is off the floor.
sprite_z = []
sprite_sector = []
sprite_costume = []
# How tall it is in world units. It starts at one unit for each pixel of its costume.
sprite_height = []
# Glowing sprites stay bright in the dark.
sprite_glow = []
# Whether aim() can find it.
sprite_target = []

# The ceilings as they are now. Doors and crushers move them.
sector_ceiling = []
sector_open = []
sector_visited = []
crushers = []
ticks = 0

# The view goes from the top of the stage down to view_bottom, which leaves room for a HUD.
view_bottom = -120
horizon = 30
columns = 80
column_width = 6
FOCAL = 240

# Scratch's brightness effect for each light band. Walls drawn with the pen use colours that are
# darkened in the same way, so the two can't be told apart.
BRIGHTNESS = [0, -8.63, -17.25, -25.88, -36.08, -46.27]
BAND_DISTANCE = 260

# How much of each column of the screen is still empty, and how far away its wall is.
open_top = []
open_bottom = []
depth = []

# Which sectors to draw, and the columns of the screen they can be seen in.
queue_sector = []
queue_left = []
queue_right = []
seen_in_frame = []
frame = 0

# What to draw, in the order it was found. The first_... lists say where each sector starts.
stamp_x = []
stamp_y = []
stamp_size = []
stamp_costume = []
stamp_light = []
stroke_x = []
stroke_top = []
stroke_bottom = []
stroke_color = []
picture_x = []
picture_y = []
picture_size = []
picture_costume = []
picture_light = []
first_stamp = []
first_stroke = []
first_picture = []
near_order = []
near_depth = []

# What the walls of the sector being drawn have in common.
cos_angle = 0
sin_angle = 1
floor_height = 0
ceiling_height = 0
light = 0
colors_at = 0
strip_costume = 1

# The columns of a solid wall, kept until it's known how to draw them.
column_top = []
column_bottom = []
column_scale = []
column_texel = []
column_light = []

# Neighbouring columns that show the same texel of a wall become one stamp.
run_open = False
run_first = 0
run_last = 0
run_texel = 0
run_light = 0
run_top = 0
run_bottom = 0
held = False
held_first = 0
held_last = 0
held_texel = 0
held_light = 0
held_top = 0
held_bottom = 0
runs = 0
texture = 0

# Where the last move ended up.
moved_x = 0
moved_y = 0
moved_sector = 0

# --- Levels ---

# Starts a level. They count from 1, in the order of their file names.
@no_refresh
def load_level(number):
    global level, player_x, player_y, player_angle, player_sector, eye, exit_x, exit_y
    global has_key, boss_beaten, secrets_found, danger, darkness, ticks
    level = number
    if len(play_from) > 0:
        level = play_from[0]
    has_key = False
    boss_beaten = False
    secrets_found = 0
    danger = ""
    darkness = 0
    ticks = 0
    exit_x = -99999
    exit_y = -99999
    set_view(view_bottom, columns)
    sector_ceiling.clear()
    sector_open.clear()
    sector_visited.clear()
    seen_in_frame.clear()
    crushers.clear()
    for s in range(len(sector_floor)):
        sector_ceiling.append(sector_built_ceiling[s])
        sector_open.append(False)
        sector_visited.append(False)
        seen_in_frame.append(0)
    first = level_first_sector[level - 1]
    for s in range(first, first + level_sector_count[level - 1]):
        if sector_kind[s] == 2:
            crushers.append(s)
    sprite_kind.clear()
    sprite_x.clear()
    sprite_y.clear()
    sprite_z.clear()
    sprite_sector.clear()
    sprite_costume.clear()
    sprite_height.clear()
    sprite_glow.clear()
    sprite_target.clear()
    for i in range(len(placed_kind)):
        if placed_level[i] == level - 1:
            kind = placed_kind[i]
            if kind == "player":
                player_x = placed_x[i]
                player_y = placed_y[i]
                player_sector = placed_sector[i]
                player_angle = placed_angle[i]
            elif kind == "exit":
                exit_x = placed_x[i]
                exit_y = placed_y[i]
            else:
                add_sprite_in(kind, placed_x[i], placed_y[i], placed_sector[i])
    if len(play_from) > 0:
        player_x = play_from[1]
        player_y = play_from[2]
        player_sector = play_from[3]
        # Only the first level is started from the chosen place.
        play_from.clear()
    eye = sector_floor[player_sector] + EYE_HEIGHT

# How many levels the game has.
@no_refresh
def level_count():
    return len(level_names)

# The name of the level being played.
@no_refresh
def level_name():
    return level_names[level - 1]

# Sets where the picture ends and how many columns it has. Fewer columns are faster but blockier:
# 80 runs well on scratch.mit.edu, and 120 or 160 look sharper in TurboWarp.
@no_refresh
def set_view(bottom, how_many_columns):
    global view_bottom, horizon, columns, column_width, strip_costume
    view_bottom = bottom
    horizon = (180 + bottom) / 2
    columns = how_many_columns
    column_width = 480 / columns
    open_top.clear()
    open_bottom.clear()
    depth.clear()
    column_top.clear()
    column_bottom.clear()
    column_scale.clear()
    column_texel.clear()
    column_light.clear()
    for i in range(columns):
        open_top.append(0)
        open_bottom.append(0)
        depth.append(0)
        column_top.append(0)
        column_bottom.append(0)
        column_scale.append(0)
        column_texel.append(0)
        column_light.append(0)
    old_costume = costume_number()
    switch_costume_to("strip:0:0:0")
    strip_costume = costume_number()
    switch_costume_to(old_costume)

# Moves doors and crushers, and notices spikes and secrets. Call it once a frame.
@no_refresh
def update_level():
    global ticks, danger, secrets_found
    ticks += 1
    first = level_first_sector[level - 1]
    for s in range(first, first + level_sector_count[level - 1]):
        if sector_open[s] and sector_ceiling[s] < sector_door_height[s]:
            sector_ceiling[s] = min(sector_ceiling[s] + 4, sector_door_height[s])
    # A crusher waits, slams down, holds and grinds back up.
    for i in range(len(crushers)):
        s = crushers[i]
        step = (ticks + i * 40) % 150
        if step >= 50 and step < 70:
            sector_ceiling[s] = max(sector_ceiling[s] - 5, sector_floor[s] + 22)
        elif step >= 90:
            sector_ceiling[s] = min(sector_ceiling[s] + 2, sector_built_ceiling[s])
    danger = ""
    kind = sector_kind[player_sector]
    if kind == 1:
        danger = "spikes"
    elif kind == 2 and sector_ceiling[player_sector] - sector_floor[player_sector] < 60:
        danger = "crusher"
    elif kind == 3 and not sector_visited[player_sector]:
        sector_visited[player_sector] = True
        secrets_found += 1

# Whether the player is standing on the exit.
@no_refresh
def at_exit():
    if sector_kind[player_sector] == 4:
        return True
    return distance_between(player_x, player_y, exit_x, exit_y) < 40

# Opens a door within reach. Gives "opened", "locked" when it needs the key, "sealed" when the
# boss has to be beaten first, or "" when there is no closed door here.
@no_refresh
def open_door():
    result = ""
    first = sector_first_wall[player_sector]
    for w in range(first, first + sector_wall_count[player_sector]):
        s = wall_next[w]
        if s >= 0:
            kind = sector_door[s]
            if kind > 0 and not sector_open[s]:
                middle_x = (vertex_x[wall_from[w]] + vertex_x[wall_to[w]]) / 2
                middle_y = (vertex_y[wall_from[w]] + vertex_y[wall_to[w]]) / 2
                if distance_between(player_x, player_y, middle_x, middle_y) < 90:
                    if kind == 2 and not has_key:
                        result = "locked"
                    elif kind == 4 and not boss_beaten:
                        result = "sealed"
                    else:
                        sector_open[s] = True
                        result = "opened"
    return result

# --- Moving ---

# How far apart two places are.
@no_refresh
def distance_between(x1, y1, x2, y2):
    return math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))

@no_refresh
def in_sector(s, x, y):
    first = sector_first_wall[s]
    for w in range(first, first + sector_wall_count[s]):
        ax = vertex_x[wall_from[w]]
        ay = vertex_y[wall_from[w]]
        if (vertex_x[wall_to[w]] - ax) * (y - ay) - (vertex_y[wall_to[w]] - ay) * (x - ax) < 0:
            return False
    return True

# Whether a body of this radius, standing at floor height `feet`, touches a wall of sector s that
# it can't walk through.
@no_refresh
def wall_clear(s, x, y, radius, feet):
    first = sector_first_wall[s]
    for w in range(first, first + sector_wall_count[s]):
        other = wall_next[w]
        blocks = True
        if other >= 0:
            lowest = min(sector_ceiling[other], sector_ceiling[s])
            highest = max(sector_floor[other], sector_floor[s])
            if highest - feet <= MAX_STEP and lowest - highest >= HEADROOM:
                blocks = False
        if blocks:
            ax = vertex_x[wall_from[w]]
            ay = vertex_y[wall_from[w]]
            ex = vertex_x[wall_to[w]] - ax
            ey = vertex_y[wall_to[w]] - ay
            along = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)
            along = min(max(along, 0), 1)
            dx = x - ax - ex * along
            dy = y - ay - ey * along
            if dx * dx + dy * dy < radius * radius:
                return False
    return True

# Tries to move a body from sector s to (x, y). When it fits, moved_x, moved_y and moved_sector
# say where it is now.
@no_refresh
def move_to(s, x, y, radius):
    global moved_x, moved_y, moved_sector
    target = -1
    if in_sector(s, x, y):
        target = s
    else:
        first = sector_first_wall[s]
        for w in range(first, first + sector_wall_count[s]):
            other = wall_next[w]
            if target < 0 and other >= 0:
                if in_sector(other, x, y):
                    target = other
    if target < 0:
        return False
    feet = sector_floor[target]
    if feet - sector_floor[s] > MAX_STEP:
        return False
    if target != s and sector_ceiling[target] - feet < HEADROOM:
        return False
    if not wall_clear(target, x, y, radius, feet):
        return False
    # The body can also touch walls of the sectors next door.
    first = sector_first_wall[target]
    for w in range(first, first + sector_wall_count[target]):
        other = wall_next[w]
        if other >= 0:
            if not wall_clear(other, x, y, radius, feet):
                return False
    moved_x = x
    moved_y = y
    moved_sector = target
    return True

# Moves the player relative to the way they face, sliding along walls. Call it every frame, with
# 0 and 0 to stand still, so the view keeps gliding to the height of the floor.
@no_refresh
def move_player(forward, left):
    global player_x, player_y, player_sector, eye
    dx = math.cos(player_angle) * forward - math.sin(player_angle) * left
    dy = math.sin(player_angle) * forward + math.cos(player_angle) * left
    if dx != 0 or dy != 0:
        moved = move_to(player_sector, player_x + dx, player_y + dy, PLAYER_RADIUS)
        if not moved:
            moved = move_to(player_sector, player_x + dx, player_y, PLAYER_RADIUS)
        if not moved:
            moved = move_to(player_sector, player_x, player_y + dy, PLAYER_RADIUS)
        if moved:
            player_x = moved_x
            player_y = moved_y
            player_sector = moved_sector
    eye += (sector_floor[player_sector] + EYE_HEIGHT - eye) * 0.35
    # A crusher coming down mustn't let the player see through the ceiling.
    eye = min(eye, sector_ceiling[player_sector] - 6)

# Turns the player. Positive numbers turn left.
@no_refresh
def turn_player(degrees):
    global player_angle
    player_angle = (player_angle + degrees) % 360

# Whether nothing is in the way between two places. The first is in sector s.
@no_refresh
def line_of_sight(s, x1, y1, z1, x2, y2, z2):
    dx = x2 - x1
    dy = y2 - y1
    reached = 0
    # Enough for any level. It only stops a line along a wall from going round in circles.
    for hop in range(32):
        nearest = 2
        crossed = -1
        first = sector_first_wall[s]
        for w in range(first, first + sector_wall_count[s]):
            ax = vertex_x[wall_from[w]]
            ay = vertex_y[wall_from[w]]
            ex = vertex_x[wall_to[w]] - ax
            ey = vertex_y[wall_to[w]] - ay
            facing = dx * ey - dy * ex
            if abs(facing) > 0.0001:
                at = ((ax - x1) * ey - (ay - y1) * ex) / facing
                along = ((ax - x1) * dy - (ay - y1) * dx) / facing
                if at > reached + 0.0001 and at < nearest and along >= 0 and along <= 1:
                    nearest = at
                    crossed = w
        if crossed < 0 or nearest >= 1:
            return True
        other = wall_next[crossed]
        if other < 0:
            return False
        z = z1 + (z2 - z1) * nearest
        if z <= max(sector_floor[other], sector_floor[s]):
            return False
        if z >= min(sector_ceiling[other], sector_ceiling[s]):
            return False
        s = other
        reached = nearest
    return False

# --- Sprites ---

@no_refresh
def add_sprite_in(kind, x, y, s):
    sprite_kind.append(kind)
    sprite_x.append(x)
    sprite_y.append(y)
    sprite_z.append(0)
    sprite_sector.append(s)
    sprite_glow.append(False)
    sprite_target.append(False)
    if kind in costume_names:
        sprite_costume.append(kind)
        sprite_height.append(costume_heights[costume_names.index(kind)])
    else:
        sprite_costume.append("")
        sprite_height.append(0)
    return len(sprite_kind) - 1

# Adds something to the level and gives its number. It's drawn with the costume that has the same
# name as its kind. Gives -1 when the place is inside a wall.
@no_refresh
def add_sprite(kind, x, y):
    first = level_first_sector[level - 1]
    for s in range(first, first + level_sector_count[level - 1]):
        if in_sector(s, x, y):
            return add_sprite_in(kind, x, y, s)
    return -1

# The other sprites keep their numbers, so this is safe inside a loop over them.
@no_refresh
def remove_sprite(i):
    sprite_kind[i] = ""
    sprite_costume[i] = ""
    sprite_target[i] = False

# How far sprite i is from the player.
@no_refresh
def player_distance(i):
    return distance_between(player_x, player_y, sprite_x[i], sprite_y[i])

# Whether sprite i and the player can see each other.
@no_refresh
def can_see(i):
    s = sprite_sector[i]
    z = sector_floor[s] + sprite_z[i] + sprite_height[i] * 0.7
    return line_of_sight(s, sprite_x[i], sprite_y[i], z, player_x, player_y, eye)

# Moves a sprite, going round things in its way. False when it's stuck.
@no_refresh
def move_sprite(i, dx, dy, radius):
    x = sprite_x[i]
    y = sprite_y[i]
    moved = move_to(sprite_sector[i], x + dx, y + dy, radius)
    if not moved:
        moved = move_to(sprite_sector[i], x - dy, y + dx, radius)
    if not moved:
        moved = move_to(sprite_sector[i], x + dy, y - dx, radius)
    if moved:
        sprite_x[i] = moved_x
        sprite_y[i] = moved_y
        sprite_sector[i] = moved_sector
    return moved

# Moves sprite i towards the player. False when it is stuck.
@no_refresh
def chase_player(i, speed):
    away = max(player_distance(i), 1)
    dx = (player_x - sprite_x[i]) / away * speed
    dy = (player_y - sprite_y[i]) / away * speed
    return move_sprite(i, dx, dy, 14)

# The nearest sprite in the middle of the view with sprite_target on, or -1. Walls block it.
@no_refresh
def aim():
    best = -1
    best_depth = 99999
    forward_x = math.cos(player_angle)
    forward_y = math.sin(player_angle)
    for i in range(len(sprite_kind)):
        if sprite_target[i]:
            dx = sprite_x[i] - player_x
            dy = sprite_y[i] - player_y
            ahead = dx * forward_x + dy * forward_y
            aside = abs(dx * forward_y - dy * forward_x)
            if ahead > 0 and ahead < best_depth and aside < 18:
                if can_see(i):
                    best = i
                    best_depth = ahead
    return best

# --- Drawing ---

# Draws the level as the player sees it. Draw the HUD after it, on top.
@no_refresh
def render():
    global frame, cos_angle, sin_angle
    frame += 1
    for i in range(columns):
        open_top[i] = 180
        open_bottom[i] = view_bottom
        depth[i] = 99999
    cos_angle = math.cos(player_angle)
    sin_angle = math.sin(player_angle)
    queue_sector.clear()
    queue_left.clear()
    queue_right.clear()
    stamp_x.clear()
    stamp_y.clear()
    stamp_size.clear()
    stamp_costume.clear()
    stamp_light.clear()
    stroke_x.clear()
    stroke_top.clear()
    stroke_bottom.clear()
    stroke_color.clear()
    picture_x.clear()
    picture_y.clear()
    picture_size.clear()
    picture_costume.clear()
    picture_light.clear()
    first_stamp.clear()
    first_stroke.clear()
    first_picture.clear()
    queue_sector.append(player_sector)
    queue_left.append(0)
    queue_right.append(columns - 1)
    visit = 0
    while visit < len(queue_sector) and visit < 80:
        mark_visit()
        draw_sector(queue_sector[visit], queue_left[visit], queue_right[visit])
        visit += 1
    mark_visit()
    draw_recorded(visit)

@no_refresh
def mark_visit():
    first_stamp.append(len(stamp_x))
    first_stroke.append(len(stroke_x))
    first_picture.append(len(picture_x))

# Far to near, so nothing has to be cut off where something nearer covers it.
@no_refresh
def draw_recorded(visits):
    erase_all()
    set_pen_size_to(column_width)
    for back in range(visits):
        v = visits - 1 - back
        # Scratch keeps sprites from leaving the stage, going by how big they are. The costume and
        # size have to be set before the position, or a tall wall would be pushed back on.
        for i in range(first_stamp[v], first_stamp[v + 1]):
            switch_costume_to(stamp_costume[i])
            set_size_to(stamp_size[i])
            set_effect_to("brightness", stamp_light[i])
            go_to_xy(stamp_x[i], stamp_y[i])
            stamp()
        for i in range(first_stroke[v], first_stroke[v + 1]):
            draw_stroke(stroke_x[i], stroke_top[i], stroke_bottom[i], stroke_color[i])
        for i in range(first_picture[v], first_picture[v + 1]):
            switch_costume_to(picture_costume[i])
            set_size_to(picture_size[i])
            set_effect_to("brightness", picture_light[i])
            go_to_xy(picture_x[i], picture_y[i])
            stamp()
    clear_graphic_effects()
    set_size_to(100)

# A line one column wide. The pen's ends are round, so it stops a little short of both.
@no_refresh
def draw_stroke(x, top, bottom, color):
    set_pen_color_to(color)
    if top - bottom > column_width:
        go_to_xy(x, top - column_width * 0.2)
        pen_down()
        go_to_xy(x, bottom + column_width * 0.2)
        pen_up()
    else:
        go_to_xy(x, (top + bottom) / 2)
        pen_down()
        pen_up()

@no_refresh
def add_stroke(x, top, bottom, color):
    stroke_x.append(x)
    stroke_top.append(top)
    stroke_bottom.append(bottom)
    stroke_color.append(color)

@no_refresh
def draw_sector(s, left, right):
    global floor_height, ceiling_height, light, colors_at
    if seen_in_frame[s] != frame:
        seen_in_frame[s] = frame
        record_sprites(s)
    floor_height = sector_floor[s]
    ceiling_height = sector_ceiling[s]
    light = min(sector_light[s] + darkness, 5)
    colors_at = s * 6
    first = sector_first_wall[s]
    for w in range(first, first + sector_wall_count[s]):
        ax = vertex_x[wall_from[w]] - player_x
        ay = vertex_y[wall_from[w]] - player_y
        bx = vertex_x[wall_to[w]] - player_x
        by = vertex_y[wall_to[w]] - player_y
        # Only walls that face the player.
        if (by - ay) * ax - (bx - ax) * ay > 0:
            near_a = ax * cos_angle + ay * sin_angle
            near_b = bx * cos_angle + by * sin_angle
            if near_a > 1 or near_b > 1:
                side_a = ax * sin_angle - ay * cos_angle
                side_b = bx * sin_angle - by * cos_angle
                along_a = 0
                along_b = wall_length[w]
                # The part of the wall behind the player is left out.
                if near_a < 1:
                    cut = (1 - near_a) / (near_b - near_a)
                    side_a += (side_b - side_a) * cut
                    along_a += (along_b - along_a) * cut
                    near_a = 1
                if near_b < 1:
                    cut = (1 - near_b) / (near_a - near_b)
                    side_b += (side_a - side_b) * cut
                    along_b += (along_a - along_b) * cut
                    near_b = 1
                screen_a = side_a * FOCAL / near_a
                screen_b = side_b * FOCAL / near_b
                if screen_a > screen_b:
                    from_column = max(math.floor((screen_b + 240) / column_width - 0.5) + 1, left)
                    to_column = min(math.floor((screen_a + 240) / column_width - 0.5), right)
                    if from_column <= to_column:
                        draw_wall(w, from_column, to_column, screen_a, screen_b, near_a, near_b, along_a, along_b)

# Draws one wall, with the floor and ceiling in front of it. Going through a portal only draws the
# parts above and below the opening, and puts the sector behind it in the queue.
@no_refresh
def draw_wall(w, from_column, to_column, screen_a, screen_b, near_a, near_b, along_a, along_b):
    global texture, run_open, run_first, run_last, run_texel, run_light, run_top, run_bottom
    global held, runs
    other = wall_next[w]
    texture = wall_texture[w]
    solid = True
    other_floor = 0
    other_ceiling = 0
    if other >= 0:
        other_floor = sector_floor[other]
        other_ceiling = sector_ceiling[other]
        # A portal with no gap, such as a closed door, is a solid wall.
        if min(other_ceiling, ceiling_height) > max(other_floor, floor_height):
            solid = False
    # 1 / distance changes evenly across the screen, and distance doesn't.
    inverse_a = 1 / near_a
    inverse_b = 1 / near_b
    run_open = False
    held = False
    runs = 0
    for c in range(from_column, to_column + 1):
        top = open_top[c]
        bottom = open_bottom[c]
        if top > bottom:
            x = (c + 0.5) * column_width - 240
            across = (x - screen_b) / (screen_a - screen_b)
            inverse = inverse_b + (inverse_a - inverse_b) * across
            away = 1 / inverse
            along = (along_b * inverse_b + (along_a * inverse_a - along_b * inverse_b) * across) * away
            scale = FOCAL * inverse
            wall_top = horizon + (ceiling_height - eye) * scale
            wall_bottom = horizon + (floor_height - eye) * scale
            band = min(light + away // BAND_DISTANCE, 5)
            if wall_top < top:
                draw_ceiling(x, top, max(wall_top, bottom))
            if wall_bottom > bottom:
                draw_floor(x, min(wall_bottom, top), bottom)
            if solid:
                column_top[c] = min(wall_top, top)
                column_bottom[c] = max(wall_bottom, bottom)
                column_scale[c] = scale
                texel = along // 4 % 32
                column_texel[c] = texel
                column_light[c] = band
                if column_top[c] <= column_bottom[c]:
                    end_run()
                elif run_open and texel == run_texel and band == run_light and c == run_last + 1:
                    run_last = c
                    run_top = max(run_top, wall_top)
                    run_bottom = min(run_bottom, wall_bottom)
                else:
                    end_run()
                    run_open = True
                    run_first = c
                    run_last = c
                    run_texel = texel
                    run_light = band
                    run_top = wall_top
                    run_bottom = wall_bottom
                open_top[c] = bottom - 1
                depth[c] = away
            else:
                new_top = min(wall_top, top)
                if other_ceiling < ceiling_height:
                    edge = min(max(horizon + (other_ceiling - eye) * scale, bottom), new_top)
                    if new_top > edge:
                        draw_strip(x, new_top, edge, ceiling_height, scale, texture, along // 4 % 32, band, 4, 1.25)
                    new_top = edge
                new_bottom = max(wall_bottom, bottom)
                if other_floor > floor_height:
                    edge = min(horizon + (other_floor - eye) * scale, top)
                    if edge > new_bottom:
                        draw_strip(x, edge, new_bottom, other_floor, scale, wall_step_texture[w], along // 4 % 32, band, 4, 1.25)
                        new_bottom = edge
                open_top[c] = new_top
                open_bottom[c] = new_bottom
        else:
            end_run()
    if solid:
        end_run()
        if held:
            draw_columns(held_first, held_last)
    else:
        queue_sector.append(other)
        queue_left.append(from_column)
        queue_right.append(to_column)

# Finishes a run of columns. It's drawn one run late, because a stamp can be a little wider than
# its run: the first and last run of a wall are drawn with the pen, which keeps its edges exact.
@no_refresh
def end_run():
    global run_open, held, held_first, held_last, held_texel, held_light, held_top, held_bottom, runs
    if run_open:
        run_open = False
        if held:
            if runs == 1:
                draw_columns(held_first, held_last)
            else:
                stamp_run()
        held = True
        runs += 1
        held_first = run_first
        held_last = run_last
        held_texel = run_texel
        held_light = run_light
        held_top = run_top
        held_bottom = run_bottom

# Scratch can't stretch a costume in one direction. Instead every texel column has five costumes of
# the same height, 3, 6, 12, 24 and 48 wide, and the one that just covers the run is stamped.
# Scratch also won't draw a costume taller than 540, so walls close up are drawn with the pen.
@no_refresh
def stamp_run():
    left = held_first * column_width - 240
    right = (held_last + 1) * column_width - 240
    tall = held_top - held_bottom
    ratio = tall / ((right - left) * 1.08)
    if tall < 40 or tall > 536 or ratio < 5.33:
        draw_columns(held_first, held_last)
        return
    variant = 4
    if ratio >= 85.3:
        variant = 0
    elif ratio >= 42.7:
        variant = 1
    elif ratio >= 21.3:
        variant = 2
    elif ratio >= 10.7:
        variant = 3
    stamp_x.append((left + right) / 2)
    stamp_y.append((held_top + held_bottom) / 2)
    stamp_size.append(tall / 2.56)
    stamp_costume.append(strip_costume + (texture * 32 + held_texel) * 5 + variant)
    stamp_light.append(BRIGHTNESS[held_light])

@no_refresh
def draw_columns(from_column, to_column):
    texel_height = (ceiling_height - floor_height) / 32
    for c in range(from_column, to_column + 1):
        x = (c + 0.5) * column_width - 240
        draw_strip(x, column_top[c], column_bottom[c], ceiling_height, column_scale[c], texture, column_texel[c], column_light[c], texel_height, 3.75)

# One column of a texture, drawn with the pen. The top of the texture is at height `anchor`.
# Texels smaller than `detail` columns would only be noise, so their average is drawn instead.
@no_refresh
def draw_strip(x, top, bottom, anchor, scale, which, texel, band, texel_height, detail):
    at = (which * 6 + band) * 32 + texel
    if texel_height * scale < column_width * detail:
        add_stroke(x, top, bottom, texture_averages[at])
        return
    row = math.floor((anchor - eye - (top - horizon) / scale) / texel_height)
    last_row = row + 48
    y = top
    while y > bottom and row < last_row:
        color = texture_colors[at * 32 + row % 32]
        row += 1
        # Texels of the same colour become one stroke.
        while row < last_row and texture_colors[at * 32 + row % 32] == color:
            row += 1
        next_y = max(horizon + (anchor - row * texel_height - eye) * scale, bottom)
        add_stroke(x, y, next_y, color)
        y = next_y

# Floors and ceilings are bands of plain colour, darker further away.
@no_refresh
def draw_floor(x, top, bottom):
    near = (eye - floor_height) * FOCAL / BAND_DISTANCE
    draw_band(x, top, bottom, -9999, horizon - near, sector_floor_colors[colors_at + light])
    draw_band(x, top, bottom, horizon - near, horizon - near / 2, sector_floor_colors[colors_at + min(light + 1, 5)])
    draw_band(x, top, bottom, horizon - near / 2, horizon - near / 3, sector_floor_colors[colors_at + min(light + 2, 5)])
    draw_band(x, top, bottom, horizon - near / 3, 9999, sector_floor_colors[colors_at + min(light + 3, 5)])

@no_refresh
def draw_ceiling(x, top, bottom):
    near = (ceiling_height - eye) * FOCAL / BAND_DISTANCE
    draw_band(x, top, bottom, horizon + near, 9999, sector_ceiling_colors[colors_at + light])
    draw_band(x, top, bottom, horizon + near / 2, horizon + near, sector_ceiling_colors[colors_at + min(light + 1, 5)])
    draw_band(x, top, bottom, horizon + near / 3, horizon + near / 2, sector_ceiling_colors[colors_at + min(light + 2, 5)])
    draw_band(x, top, bottom, -9999, horizon + near / 3, sector_ceiling_colors[colors_at + min(light + 3, 5)])

# The part of a floor or ceiling that is inside one band.
@no_refresh
def draw_band(x, top, bottom, band_bottom, band_top, color):
    if top > band_bottom and bottom < band_top:
        add_stroke(x, min(top, band_top), max(bottom, band_bottom), color)

# Notes down every sprite in a sector, furthest first.
@no_refresh
def record_sprites(s):
    near_order.clear()
    near_depth.clear()
    for i in range(len(sprite_kind)):
        if sprite_sector[i] == s and sprite_costume[i] != "":
            ahead = (sprite_x[i] - player_x) * cos_angle + (sprite_y[i] - player_y) * sin_angle
            if ahead > 10:
                place = 0
                while place < len(near_depth) and item_or_zero(place) > ahead:
                    place += 1
                near_order.insert(place, i)
                near_depth.insert(place, ahead)
    for n in range(len(near_order)):
        record_sprite(near_order[n], near_depth[n], s)

# Scratch works out both sides of `and`, so the loop above looks one past the end of the list.
@no_refresh
def item_or_zero(place):
    if place < len(near_depth):
        return near_depth[place]
    return 0

@no_refresh
def record_sprite(i, ahead, s):
    picture = costume_names.index(sprite_costume[i])
    if picture < 0:
        return
    scale = FOCAL / ahead
    side = (sprite_x[i] - player_x) * sin_angle - (sprite_y[i] - player_y) * cos_angle
    tall = sprite_height[i] * scale
    wide = tall * costume_widths[picture] / costume_heights[picture]
    x = side * scale
    y = horizon + (sector_floor[s] + sprite_z[i] - eye) * scale + tall / 2
    # Scratch won't shrink a sprite under 5 steps or grow it past one and a half stages.
    if tall < 5 or wide < 5:
        return
    tall = min(tall, 530)
    # It also keeps up to 15 steps of every sprite on the stage, so one that shows less than that
    # would jump inwards.
    margin = min(15, tall / 2, wide / 2)
    if abs(x) - wide / 2 > 240 - margin or abs(y) - tall / 2 > 180 - margin:
        return
    band = min(sector_light[s] + darkness + ahead // BAND_DISTANCE, 5)
    if sprite_glow[i]:
        band = 0
    picture_x.append(x)
    picture_y.append(y)
    picture_size.append(tall / costume_heights[picture] * 100)
    picture_costume.append(sprite_costume[i])
    picture_light.append(BRIGHTNESS[band])
