# pyrite: sprite=Rock
# Three rocks are always in the air. Each one that's hit sends in the next.
import math
import random
import game

SIDES = [-1, 1]

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def send_rocks():
    for i in range(3):
        create_clone_of("myself")

@when_i_start_as_clone
def drift():
    switch_costume_to("rock-1" if random.randint(1, 2) == 1 else "rock-2")
    set_size_to(random.randint(70, 110))
    go_to_an_edge()
    show()
    while game.playing:
        move(game.rock_speed)
        wrap()
        if touching("Bullet"):
            game.hit_rock()
            start_sound("boom")
            create_clone_of("myself")
            burst()
            delete_this_clone()
    delete_this_clone()

# Start anywhere on the edge of the stage, flying roughly towards the middle.
@no_refresh
def go_to_an_edge():
    if random.randint(1, 2) == 1:
        go_to_xy(random.randint(-230, 230), 170 * random.choice(SIDES))
    else:
        go_to_xy(230 * random.choice(SIDES), random.randint(-170, 170))
    point_in_direction(math.atan2(-x_position(), -y_position()) + random.randint(-35, 35))

def burst():
    switch_costume_to("burst")
    for i in range(6):
        change_size_by(8)
        change_effect_by("ghost", 16)

@no_refresh
def wrap():
    if abs(x_position()) > 240:
        set_x_to(-240 if x_position() > 0 else 240)
    if abs(y_position()) > 180:
        set_y_to(-180 if y_position() > 0 else 180)
