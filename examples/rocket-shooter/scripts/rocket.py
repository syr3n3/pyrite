# pyrite: sprite=Rocket
# W speeds up, S brakes, A and D turn. Space belongs to the Bullet sprite.
import game

TOP_SPEED = 9

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def fly():
    speed = 0
    spin = 0
    go_to_xy(0, 0)
    point_in_direction(0)
    go_to_layer("front")
    show()
    while game.playing:
        if key_pressed("w") or key_pressed("up arrow"):
            speed += 0.35
            switch_costume_to("rocket-burning")
        else:
            # Without the engine the rocket slowly drifts to a stop.
            speed *= 0.985
            switch_costume_to("rocket")
        if key_pressed("s") or key_pressed("down arrow"):
            speed -= 0.5
        speed = min(max(speed, 0), TOP_SPEED)

        if key_pressed("a") or key_pressed("left arrow"):
            spin -= 0.45
        if key_pressed("d") or key_pressed("right arrow"):
            spin += 0.45
        spin = min(max(spin * 0.9, -5), 5)

        turn_right(spin)
        move(speed)
        wrap()
        if touching("Rock"):
            game.set_playing(False)
            start_sound("crash")
    hide()

# Leaving on one side brings the rocket back on the other.
@no_refresh
def wrap():
    if abs(x_position()) > 235:
        set_x_to(-235 if x_position() > 0 else 235)
    if abs(y_position()) > 175:
        set_y_to(-175 if y_position() > 0 else 175)
