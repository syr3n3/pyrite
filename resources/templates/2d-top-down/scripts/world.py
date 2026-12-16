# pyrite: sprite=World
# Builds the map, draws it every frame with the score on top, and decides when the game ends.
import game
import text
import tilemap
import ui

# Each letter is a tile with a costume of the same name, like "tile #".
#   # wall   T tree   ~ water   . grass   o coin   s a slime starts here   h the hero starts here
MAP = [
    "##############################",
    "#h....T.....#.....o....T....o#",
    "#.....T.....#...............T#",
    "#..o........#.....s..........#",
    "#.....T.....##..####.........#",
    "#.....TTT............~~~~....#",
    "#..................~~~~~~~...#",
    "###..####....s.....~~~~~~~...#",
    "#.......#............~~~~...o#",
    "#...o...#....................#",
    "#.......#..T..........##..####",
    "#.......#.....o.......#......#",
    "#..s..................#..s...#",
    "#.......#....T........#.....o#",
    "#o......#...TTT..o....#......#",
    "##############################",
]

@no_refresh
def build_map():
    tilemap.begin(32)
    for i in range(len(MAP)):
        tilemap.add_row(MAP[i])
    tilemap.set_solid("#T~")
    for i in range(len(tilemap.tiles)):
        tile = tilemap.tiles[i]
        x = (i % tilemap.columns + 0.5) * 32
        y = (tilemap.rows - i // tilemap.columns - 0.5) * 32
        if tile == "o":
            game.coins_needed += 1
        elif tile == "h":
            game.hero_x = x
            game.hero_y = y
            tilemap.tiles[i] = "."
        elif tile == "s":
            game.slime_x.append(x)
            game.slime_y.append(y)
            tilemap.tiles[i] = "."

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    ui.box(0, 165, 480, 30, "#1d1a22")
    text.draw(f"COINS {game.coins}/{game.coins_needed}", -230, 165)
    text.draw_right(f"HEARTS {game.hearts}", 230, 165)

@when_flag_clicked
def play():
    hide()
    while True:
        game.new_game()
        build_map()
        game.set_playing(True)
        broadcast("start")
        while game.hearts > 0 and game.coins < game.coins_needed:
            draw_world()
        game.set_playing(False)
        draw_world()
        ui.box(0, 0, 340, 90, "#1d1a22")
        if game.hearts > 0:
            start_sound("win")
            text.draw_centered("YOU FOUND EVERY COIN!", 0, 18)
        else:
            text.draw_centered("OUCH! GAME OVER", 0, 18)
        text.draw_centered("PRESS SPACE TO PLAY AGAIN", 0, -18)
        wait_until(key_pressed("space"))
