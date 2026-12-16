# pyrite: sprite=Rocket


@when_flag_clicked
def fly():
    go_to_xy(0, 0)
    point_in_direction(0)
    go_to_layer("front")
    speed = 0
    spin = 0
    while True:
        # W = thrust, S = brake (never goes backwards), otherwise drift slowly
        if key_pressed("w"):
            speed += 0.35
        elif key_pressed("s"):
            speed -= 0.5
        else:
            speed = speed * 0.985
        if speed > 9:
            speed = 9
        if speed < 0:
            speed = 0
        # A / D = small turning acceleration
        if key_pressed("a"):
            spin -= 0.45
        if key_pressed("d"):
            spin += 0.45
        spin = spin * 0.9
        if spin > 5:
            spin = 5
        if spin < -5:
            spin = -5
        turn_right(spin)
        move(speed)
        wrap()
        if touching("Rock"):
            broadcast("game over")


def wrap():
    if x_position() > 235:
        set_x_to(-235)
    elif x_position() < -235:
        set_x_to(235)
    if y_position() > 175:
        set_y_to(-175)
    elif y_position() < -175:
        set_y_to(175)


@when_i_receive("game over")
def over():
    stop("other scripts in sprite")
    say(f"Game over! Score: {score}")
