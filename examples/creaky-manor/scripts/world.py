# pyrite: sprite=World
# Draws the manor every frame, with the key and what the butler can hear on top, and goes from
# floor to floor until the hero gets out or is caught three times.
import game
import text
import tilemap
import ui

BAR = "#1b1420"
# The noise bar is full at this many steps.
LOUDEST = 300

# Stamps a costume at a place on the map, if it shows on the stage.
@no_refresh
def stamp_at(costume, map_x, map_y):
    x = tilemap.screen_x(map_x)
    y = tilemap.screen_y(map_y)
    if abs(x) < 250 and abs(y) < 190:
        # A costume as big as the stage can go anywhere, so things at the edge show too.
        switch_costume_to("pyrite:big")
        go_to_xy(x, y)
        switch_costume_to(costume)
        stamp()

@no_refresh
def draw_bar():
    ui.box(0, 166, 480, 28, BAR)
    text.draw(game.floor_name(), -230, 166)
    if game.has_key:
        text.draw_centered("RUN FOR THE DOOR", -10, 166)
    else:
        text.draw_centered("FIND THE KEY", -10, 166)
    for i in range(game.lives):
        stamp_at_stage("heart", 220 - i * 22, 166)
    # What the butler can hear.
    stamp_at_stage("ear", -200, -160)
    color = "#d2453d" if game.noise > 200 else "#e0b13c"
    ui.bar(-120, -160, 120, 10, game.noise / LOUDEST, color)
    if game.hiding:
        ui.box(60, -160, 230, 22, BAR)
        text.draw_centered("HIDING. SPACE TO GET OUT", 60, -160)

@no_refresh
def stamp_at_stage(costume, x, y):
    switch_costume_to(costume)
    go_to_xy(x, y)
    stamp()

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    if not game.has_key:
        stamp_at("key", game.key_x, game.key_y)
    draw_bar()

@no_refresh
def message(words, more):
    ui.box(0, 0, 360, 80, BAR)
    text.draw_centered(words, 0, 14)
    text.draw_centered(more, 0, -14)

def play_floor():
    game.new_floor()
    game.playing = True
    broadcast("start")
    while not game.escaped and not game.caught:
        draw_world()
    game.playing = False
    # A frame for the hero and the butler to see the floor is over.
    draw_world()

@when_flag_clicked
def play():
    hide()
    while True:
        game.new_game()
        while game.lives > 0 and game.floor <= game.FLOORS:
            play_floor()
            if game.caught:
                game.lives -= 1
                start_sound("shriek")
                message("THE BUTLER CAUGHT YOU", "PRESS SPACE TO TRY AGAIN")
                wait_until(key_pressed("space"))
            else:
                start_sound("unlock")
                game.floor += 1
                if game.floor <= game.FLOORS:
                    message("DOWN THE STAIRS", game.floor_name())
                    wait(1.5)
        if game.lives > 0:
            start_sound("escape")
            message("YOU GOT OUT OF CREAKY MANOR!", "PRESS SPACE TO PLAY AGAIN")
        else:
            message("CAUGHT FOR GOOD", "PRESS SPACE TO PLAY AGAIN")
        wait(0.5)
        wait_until(key_pressed("space"))

@when_flag_clicked
def music():
    while True:
        play_sound_until_done("ambience")
