# pyrite: sprite=Game
# The game loop. W and S walk, A and D turn, Q and E step sideways, Space fires, R loads the
# revolver, and F opens doors. The levels are in the levels folder: double-click one to change
# it in the map editor.
import enemies
import hud
import player
import revolver
import sector3d
import text
import ui

BACKGROUND = "#1d1a1f"

# How far the walk has gone, for the revolver's sway.
sway = 0

@no_refresh
def message(title, words):
    ui.box(0, 30, 400, 100, BACKGROUND)
    text.draw_centered(title, 0, 50)
    text.draw_centered(words, 0, 10)

@no_refresh
def play_frame():
    global sway
    if key_pressed("w") or key_pressed("s") or key_pressed("up arrow") or key_pressed("down arrow"):
        sway += 0.04
    player.update()
    revolver.update()
    enemies.update()
    sector3d.update_level()
    sector3d.render()
    hud.draw(sway)

# Runs until the player gets out or runs out of health.
def play_level():
    while player.health > 0 and not sector3d.at_exit():
        play_frame()

@when_flag_clicked
def start():
    hide()
    sector3d.set_view(-120, 80)
    number = 1
    while True:
        sector3d.load_level(number)
        player.reset()
        revolver.reset()
        enemies.begin()
        player.tell("FIND THE RED KEY AND GET OUT")
        play_level()
        if player.health == 0:
            start_sound("die")
            message("YOU FELL IN THE CRYPT", "PRESS ENTER TO TRY AGAIN")
        elif sector3d.level >= sector3d.level_count():
            number = 1
            message("YOU RAN THE WHOLE CRYPT!", "PRESS ENTER TO PLAY AGAIN")
        else:
            number = sector3d.level + 1
            message("ON TO THE NEXT LEVEL", "PRESS ENTER TO GO ON")
        wait_until(key_pressed("enter"))

@when_flag_clicked
def music():
    while True:
        play_sound_until_done("ambience")
