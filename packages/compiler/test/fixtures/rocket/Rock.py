# pyrite: sprite=Rock
import random


@when_flag_clicked
def setup():
    global score, rock_speed
    hide()
    score = 0
    rock_speed = 1.5
    show_variable("score")
    for _ in range(3):
        create_clone_of("myself")


@when_i_start_as_clone
def rock():
    global score, rock_speed
    spawn()
    show()
    while True:
        move(rock_speed)
        wrap()
        if touching("Bullet"):
            score += 1
            rock_speed += 0.2
            create_clone_of("myself")
            delete_this_clone()


# Pick a random edge, then aim roughly at the middle
def spawn():
    side = random.randint(1, 4)
    if side == 1:
        go_to_xy(random.randint(-230, 230), 170)
    elif side == 2:
        go_to_xy(random.randint(-230, 230), -170)
    elif side == 3:
        go_to_xy(230, random.randint(-170, 170))
    else:
        go_to_xy(-230, random.randint(-170, 170))
    point_towards("Middle")
    turn_right(random.randint(-35, 35))


def wrap():
    if x_position() > 240:
        set_x_to(-240)
    elif x_position() < -240:
        set_x_to(240)
    if y_position() > 180:
        set_y_to(-180)
    elif y_position() < -180:
        set_y_to(180)


@when_i_receive("game over")
def stop_rocks():
    stop("other scripts in sprite")
