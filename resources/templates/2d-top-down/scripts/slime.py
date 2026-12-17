# pyrite: sprite=Slime
# One clone for each slime on the map. They chase the hero when they can see them.
import game
import tilemap

# From the middle of a slime's body down to its feet, in steps.
FEET = 9

# Every clone has its own copy of these.
x: Local[int] = 0
y: Local[int] = 0

def hop(dx, dy):
    global x, y
    if not tilemap.is_blocked(x + dx, y, 22, 18):
        x += dx
    if not tilemap.is_blocked(x, y + dy, 22, 18):
        y += dy

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def make_slimes():
    for i in range(len(game.slime_x)):
        create_clone_of("myself")

@when_i_start_as_clone
def live():
    global x, y
    x = game.slime_x[game.slimes_made]
    y = game.slime_y[game.slimes_made]
    game.slimes_made += 1
    play_animation("slime")
    while game.playing:
        dx = game.hero_x - x
        dy = game.hero_y - y
        away = math.sqrt(dx * dx + dy * dy)
        if away < 24:
            game.lose_heart()
            start_sound("hurt")
            # Time to get away before it bites again.
            for blink in range(10):
                set_effect_to("ghost", 60)
                draw_here()
                wait(0.05)
                clear_graphic_effects()
                draw_here()
                wait(0.05)
        elif away < game.slime_sight():
            if tilemap.can_see(x, y, game.hero_x, game.hero_y):
                hop(dx / away * game.slime_speed(), dy / away * game.slime_speed())
        draw_here()
    delete_this_clone()

# Slimes off the screen are hidden, or Scratch would hold them at its edge.
@no_refresh
def draw_here():
    if abs(x - tilemap.camera_x) < 235 and abs(y - tilemap.camera_y) < 160:
        tilemap.put_at(x, y - FEET)
        show()
    else:
        hide()
