# pyrite: sprite=World
# Builds each level, draws it every frame with the score on top, and decides when the game ends.
import game
import levels
import settings
import text
import tilemap
import ui

TILE_SIZE = 32

# How many levels this game has: the number chosen in settings.py, if levels.py has that many.
@no_refresh
def level_count():
    return min(settings.LEVELS, len(levels.LEVELS) // levels.ROWS_PER_LEVEL)

@no_refresh
def build_level():
    game.new_level()
    tilemap.begin(TILE_SIZE)
    first = (game.level - 1) * levels.ROWS_PER_LEVEL
    for i in range(levels.ROWS_PER_LEVEL):
        tilemap.add_row(levels.LEVELS[first + i])
    tilemap.set_solid("gdb")
    for i in range(len(tilemap.tiles)):
        tile = tilemap.tiles[i]
        x = (i % tilemap.columns + 0.5) * TILE_SIZE
        y = (tilemap.rows - i // tilemap.columns - 0.5) * TILE_SIZE
        if tile == "h":
            game.start_x = x
            game.start_y = y
            tilemap.tiles[i] = " "
        elif tile == "s":
            if settings.ENEMIES:
                game.slime_x.append(x)
                game.slime_y.append(y)
            tilemap.tiles[i] = " "
        elif tile == "c" and settings.DIFFICULTY == "hard":
            tilemap.tiles[i] = " "
        elif tile == "o" and not settings.COINS:
            tilemap.tiles[i] = " "

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    if settings.COINS:
        text.draw(f"COINS {game.coins}", -230, 165)
    text.draw_centered(f"LEVEL {min(game.level, level_count())}", 0, 165)
    text.draw_right(f"LIVES {game.lives}", 230, 165)

def play_level():
    build_level()
    game.hero_x = game.start_x
    game.hero_y = game.start_y
    game.set_playing(True)
    broadcast("start")
    while game.lives > 0 and not game.reached_flag:
        draw_world()
    game.set_playing(False)
    # A frame for the hero and the slimes to see the level is over.
    draw_world()

def end_screen():
    draw_world()
    ui.box(0, 0, 340, 90, "#1d1a22")
    if game.lives > 0:
        start_sound("win")
        if settings.COINS:
            text.draw_centered(f"YOU MADE IT! {game.coins} COINS", 0, 18)
        else:
            text.draw_centered("YOU MADE IT!", 0, 18)
    else:
        text.draw_centered("GAME OVER", 0, 18)
    text.draw_centered("PRESS ENTER TO PLAY AGAIN", 0, -18)
    wait_until(key_pressed("enter"))

@when_flag_clicked
def play():
    hide()
    while True:
        game.new_game()
        while game.lives > 0 and game.level <= level_count():
            play_level()
            if game.reached_flag and game.level < level_count():
                start_sound("win")
                ui.box(0, 0, 340, 60, "#1d1a22")
                text.draw_centered(f"LEVEL {game.level + 1}", 0, 0)
                wait(1)
            if game.reached_flag:
                game.level += 1
        end_screen()

@when_flag_clicked
def music():
    while settings.MUSIC:
        play_sound_until_done("music")
