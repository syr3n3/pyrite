# A title screen with a menu: Play, Difficulty and How to play. Choosing Play hides the menu and
# sends "start", so the game's scripts can begin with @when_i_receive("start").
import text
import ui

TITLE = "MY GAME"
DIFFICULTIES = ["Easy", "Normal", "Hard"]

difficulty = 1

def show_menu():
    global difficulty
    while True:
        erase_all()
        text.set_scale(3)
        text.draw_centered(TITLE, 0, 110)
        text.set_scale(1)
        ui.clear_menu()
        ui.add_item("Play")
        ui.add_item(join("Difficulty: ", DIFFICULTIES[difficulty]))
        ui.add_item("How to play")
        choice = ui.choose(0, 20)
        if choice == 0:
            erase_all()
            broadcast("start")
            return
        if choice == 1:
            difficulty = (difficulty + 1) % len(DIFFICULTIES)
        if choice == 2:
            erase_all()
            text.draw_wrapped("Arrow keys to move. Space to jump. Click or press Space to go back.", -200, 60, 400)
            wait_until(not key_pressed("space"))
            wait_until(key_pressed("space") or mouse_down())
            wait_until(not key_pressed("space") and not mouse_down())

@when_flag_clicked
def title():
    hide()
    show_menu()
