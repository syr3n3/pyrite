# pyrite: sprite=Slime
# One clone for each slime on the map. They walk back and forth, and can be jumped on.
import game
import tilemap

# From the middle of a slime's body down to the ground it sits on, in steps.
FEET = 11

# Every clone has its own copy of these.
x: Local[int] = 0
y: Local[int] = 0
way: Local[int] = 1

@when_flag_clicked
def prepare():
    set_rotation_style("left-right")
    hide()

@when_i_receive("start")
def make_slimes():
    for i in range(len(game.slime_x)):
        create_clone_of("myself")

# Turns round at walls and at the edge of the ground.
@no_refresh
def patrol():
    global x, way
    ahead = x + way * game.slime_speed()
    if tilemap.is_blocked(ahead, y, 22, 18) or not tilemap.is_solid(ahead + way * 11, y - 20):
        way = -way
    else:
        x = ahead

@when_i_start_as_clone
def live():
    global x, y
    x = game.slime_x[game.slimes_made]
    y = game.slime_y[game.slimes_made] - 5
    game.slimes_made += 1
    play_animation("slime")
    while game.playing:
        patrol()
        if abs(game.hero_x - x) < 22 and abs(game.hero_y - y) < 24:
            if game.hero_y > y + 12:
                broadcast("bounce")
                start_sound("pickup")
                delete_this_clone()
            broadcast("bitten")
        if abs(x - tilemap.camera_x) < 235 and abs(y - tilemap.camera_y) < 175:
            tilemap.put_at(x, y - FEET)
            show()
        else:
            hide()
    delete_this_clone()
