# pyrite: sprite=Umbrella
# Follows the mouse along the bottom of the stage, so the player can stay dry.

FOLLOW = 0.25    # how much of the way to the mouse it moves each frame

@when_flag_clicked
def follow():
    go_to_xy(0, -140)
    while True:
        set_x_to(x_position() + (mouse_x() - x_position()) * FOLLOW)
