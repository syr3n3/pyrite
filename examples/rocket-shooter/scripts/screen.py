# pyrite: sprite=Screen
# Writes the score and the messages, and decides when a game starts.
import game
import text

@when_flag_clicked
def play():
    hide()
    message("ROCKET SHOOTER", "PRESS SPACE TO START")
    while True:
        game.new_game()
        game.set_playing(True)
        broadcast("start")
        while game.playing:
            draw_score()
        # A moment to let go of the space bar.
        wait(0.7)
        message("GAME OVER", "PRESS SPACE TO PLAY AGAIN")

@no_refresh
def draw_score():
    erase_all()
    text.draw(f"SCORE {game.score}", -230, 165)
    text.draw_right(f"BEST {game.best}", 230, 165)

def message(title, hint):
    draw_score()
    text.draw_centered(title, 0, 20)
    text.draw_centered(hint, 0, -12)
    text.draw_centered("W: GO   S: BRAKE", 0, -125)
    text.draw_centered("A, D: TURN   SPACE: FIRE", 0, -150)
    wait_until(key_pressed("space"))
