# pyrite: sprite=World
# Builds the map, draws it every frame with the score on top, and decides when the game ends.
import game
import text
import tilemap
import ui

# Each letter is a tile with a costume of the same name, like "tile g".
#   g grass   d dirt   b brick   ^ spikes   o coin   f the flag
#   s a slime starts here   h the hero starts here
MAP = [
    "                                                            ",
    "                                                            ",
    "                         o o                                ",
    "                        bbbbb              o  o  o          ",
    "                   o                      bbbbbbbbb         ",
    "                 bbb                                        ",
    "          o o                   o                         f ",
    "         bbbbb         s       bbb      s          o     ggg",
    "                   gggggggg         gggggggg      bbb   gddd",
    " h    o       gg   dddddddd    s    dddddddd           gdddd",
    "ggggggggggg   dd^^^dddddddd  ggggg  dddddddd  gggg^^^ggddddd",
    "ddddddddddd   dddddddddddddd ddddd  dddddddd  dddddddddddddd",
]

@no_refresh
def build_map():
    tilemap.begin(32)
    for i in range(len(MAP)):
        tilemap.add_row(MAP[i])
    tilemap.set_solid("gdb")
    for i in range(len(tilemap.tiles)):
        tile = tilemap.tiles[i]
        x = (i % tilemap.columns + 0.5) * 32
        y = (tilemap.rows - i // tilemap.columns - 0.5) * 32
        if tile == "h":
            game.start_x = x
            game.start_y = y
            tilemap.tiles[i] = " "
        elif tile == "s":
            game.slime_x.append(x)
            game.slime_y.append(y)
            tilemap.tiles[i] = " "

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    text.draw(f"COINS {game.coins}", -230, 165)
    text.draw_right(f"LIVES {game.lives}", 230, 165)

@when_flag_clicked
def play():
    hide()
    while True:
        game.new_game()
        build_map()
        game.hero_x = game.start_x
        game.hero_y = game.start_y
        game.set_playing(True)
        broadcast("start")
        while game.lives > 0 and not game.won:
            draw_world()
        game.set_playing(False)
        draw_world()
        ui.box(0, 0, 340, 90, "#1d1a22")
        if game.won:
            start_sound("win")
            text.draw_centered(f"YOU MADE IT! {game.coins} COINS", 0, 18)
        else:
            text.draw_centered("GAME OVER", 0, 18)
        text.draw_centered("PRESS ENTER TO PLAY AGAIN", 0, -18)
        wait_until(key_pressed("enter"))
