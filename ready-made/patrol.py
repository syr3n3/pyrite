# Enemy patrol: walks back and forth between two places, resting a moment at each end, and tells
# the game when it touches the player.
#
# The game hears about it with @when_i_receive("player hit").

LEFT_X: Local[int] = -150           # the two ends of the walk
RIGHT_X: Local[int] = 150
SPEED: Local[float] = 2             # steps per frame
PLAYER: Local[str] = "Player"       # the name of the sprite it hurts
REST_FRAMES: Local[int] = 15        # frames it rests at each end, at 30 frames a second
HIT_FRAMES: Local[int] = 30         # frames after touching the player before it can again

resting: Local[int] = 0
calm: Local[int] = 0

@no_refresh
def step():
    global resting, calm
    if resting > 0:
        resting -= 1
    else:
        move(SPEED)
        if x_position() >= RIGHT_X:
            set_x_to(RIGHT_X)
            point_in_direction(-90)
            resting = REST_FRAMES
        elif x_position() <= LEFT_X:
            set_x_to(LEFT_X)
            point_in_direction(90)
            resting = REST_FRAMES
    if calm > 0:
        calm -= 1
    elif touching(PLAYER):
        broadcast("player hit")
        calm = HIT_FRAMES

@when_flag_clicked
def walk():
    set_rotation_style("left-right")
    point_in_direction(90)
    set_x_to(LEFT_X)
    while True:
        step()
