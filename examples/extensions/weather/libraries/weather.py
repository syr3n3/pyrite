# Rain and snow, drawn with the pen. Start it once, then draw it every frame after erase_all():
#
#     import weather
#
#     weather.start_rain(80)
#     while True:
#         erase_all()
#         weather.draw()

drop_x = []
drop_y = []
drop_speed = []
kind = "none"

def set_up(new_kind, amount):
    global kind
    kind = new_kind
    drop_x.clear()
    drop_y.clear()
    drop_speed.clear()
    for i in range(amount):
        drop_x.append(pick_random(-240, 240))
        drop_y.append(pick_random(-180, 180))
        if kind == "rain":
            drop_speed.append(pick_random(8, 14))
        else:
            drop_speed.append(pick_random(1, 3))

# Starts rain, with this many drops on the stage at once.
def start_rain(drops):
    set_up("rain", drops)

# Starts snow, with this many flakes on the stage at once.
def start_snow(flakes):
    set_up("snow", flakes)

def clear_sky():
    set_up("none", 0)

def is_raining():
    return kind == "rain"

# Draws every drop and moves it down, back to the top once it falls off the stage. The sprite
# that calls it is put back where it was.
@no_refresh
def draw():
    x = x_position()
    y = y_position()
    pen_up()
    if kind == "rain":
        set_pen_color_to("#7fb2e5")
        set_pen_size_to(2)
    else:
        set_pen_color_to("#ffffff")
        set_pen_size_to(4)
    for i in range(len(drop_x)):
        drop_y[i] -= drop_speed[i]
        if drop_y[i] < -185:
            drop_y[i] = 185
            drop_x[i] = pick_random(-240, 240)
        go_to_xy(drop_x[i], drop_y[i])
        pen_down()
        if kind == "rain":
            go_to_xy(drop_x[i] - 2, drop_y[i] + 8)
        pen_up()
    go_to_xy(x, y)
