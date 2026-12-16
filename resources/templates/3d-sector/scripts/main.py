# pyrite: sprite=Game
# The game loop. W and S walk, A and D turn, Q and E step sideways, Space fires, F opens doors.
# Levels are in the levels folder: double-click one to change it in the map editor.
import enemies
import hud
import player
import sector3d
import text
import ui

@no_refresh
def show_message_box(title, words):
    ui.box(0, 30, 400, 100, "#24222b")
    text.draw_centered(title, 0, 50)
    text.draw_centered(words, 0, 10)

# Runs until the player gets out or runs out of health.
def play_level():
    while player.health > 0 and not sector3d.at_exit():
        player.update()
        enemies.update()
        sector3d.update_level()
        if key_pressed("space") and player.reload == 0:
            player.reload = 12
            enemies.shoot()
        sector3d.render()
        hud.draw()

@when_flag_clicked
def start():
    hide()
    number = 1
    while True:
        sector3d.load_level(number)
        player.reset()
        enemies.begin()
        player.tell("FIND THE WAY OUT")
        play_level()
        if player.health == 0:
            show_message_box("THE IMPS GOT YOU", "PRESS ENTER TO TRY AGAIN")
        else:
            start_sound("win")
            if sector3d.level == sector3d.level_count():
                number = 1
                show_message_box("YOU ESCAPED!", "PRESS ENTER TO PLAY AGAIN")
            else:
                number = sector3d.level + 1
                show_message_box("LEVEL COMPLETE", "PRESS ENTER TO GO ON")
        wait_until(key_pressed("enter"))
