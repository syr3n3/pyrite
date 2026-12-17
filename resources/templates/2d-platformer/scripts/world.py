# pyrite: sprite=World
# Loads each level, draws it every frame with the coins and score on top, and decides when the
# game ends. The levels are the maps level-1, level-2 and so on, drawn in the tilemap editor.
import game
import settings
import text
import tilemap
import ui

# How many levels this game has: the number chosen in settings.py, if there are that many maps.
@no_refresh
def level_count():
    count = 0
    while count < settings.LEVELS and f"level-{count + 1}" in tilemap.map_names:
        count += 1
    return count

# Takes every tile with this tag off a layer, such as the checkpoints on hard games.
@no_refresh
def remove_tiles(layer, tag):
    for row in range(tilemap.rows):
        for column in range(tilemap.columns):
            x = (column + 0.5) * tilemap.tile_size
            y = (row + 0.5) * tilemap.tile_size
            if tilemap.tag_at(x, y) == tag:
                tilemap.set_tile(layer, x, y, 0)

@no_refresh
def build_level():
    game.new_level()
    tilemap.load(f"level-{game.level}")
    game.start_x = tilemap.start_x()
    game.start_y = tilemap.start_y()
    if settings.ENEMIES:
        for i in range(tilemap.marker_count("enemy")):
            game.slime_x.append(tilemap.marker_x("enemy", i))
            game.slime_y.append(tilemap.marker_y("enemy", i))
    if settings.COINS:
        for i in range(tilemap.marker_count("item")):
            if tilemap.marker_name("item", i) == "coin":
                game.coin_x.append(tilemap.marker_x("item", i))
                game.coin_y.append(tilemap.marker_y("item", i))
    if settings.DIFFICULTY == "hard":
        remove_tiles("things", "checkpoint")

# Stamps the coins that show, all turning together.
@no_refresh
def draw_coins():
    costume = f"coin-{timer() * 8 // 1 % 4 + 1}"
    for i in range(len(game.coin_x)):
        x = tilemap.screen_x(game.coin_x[i])
        y = tilemap.screen_y(game.coin_y[i])
        if abs(x) < 250 and abs(y) < 190:
            # A costume as big as the stage can go anywhere, so coins at the edge show too.
            switch_costume_to("pyrite:big")
            go_to_xy(x, y)
            switch_costume_to(costume)
            stamp()

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    draw_coins()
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
    ui.box(0, 0, 340, 90, "#1a1423")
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
                ui.box(0, 0, 340, 60, "#1a1423")
                text.draw_centered(f"LEVEL {game.level + 1}", 0, 0)
                wait(1)
            if game.reached_flag:
                game.level += 1
        end_screen()

@when_flag_clicked
def music():
    while settings.MUSIC:
        play_sound_until_done("music")
