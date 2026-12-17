# pyrite: sprite=World
# Loads each room, draws it every frame with the score on top, and decides when the game ends.
# The rooms are the maps room-1, room-2 and so on, drawn in the tilemap editor.
import game
import settings
import text
import tilemap
import ui

# How many rooms this game has: the number chosen in settings.py, if there are that many maps.
@no_refresh
def room_count():
    count = 0
    while count < settings.ROOMS and f"room-{count + 1}" in tilemap.map_names:
        count += 1
    return count

# Takes every tile with this tag off a layer, such as the doors when there are no keys.
@no_refresh
def remove_tiles(layer, tag):
    for row in range(tilemap.rows):
        for column in range(tilemap.columns):
            x = (column + 0.5) * tilemap.tile_size
            y = (row + 0.5) * tilemap.tile_size
            if tilemap.tag_at(x, y) == tag:
                tilemap.set_tile(layer, x, y, 0)

@no_refresh
def build_room():
    game.new_room()
    tilemap.load(f"room-{game.room}")
    game.hero_x = tilemap.start_x()
    game.hero_y = tilemap.start_y()
    if settings.ENEMIES:
        for i in range(tilemap.marker_count("enemy")):
            game.slime_x.append(tilemap.marker_x("enemy", i))
            game.slime_y.append(tilemap.marker_y("enemy", i))
    for i in range(tilemap.marker_count("item")):
        name = tilemap.marker_name("item", i)
        if name == "coin" and settings.COINS:
            game.coin_x.append(tilemap.marker_x("item", i))
            game.coin_y.append(tilemap.marker_y("item", i))
        elif name == "key" and settings.KEYS:
            game.key_x.append(tilemap.marker_x("item", i))
            game.key_y.append(tilemap.marker_y("item", i))
    game.coins_needed = len(game.coin_x)
    if not settings.KEYS:
        remove_tiles("walls", "door")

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
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    coin = f"coin-{timer() * 8 // 1 % 4 + 1}"
    for i in range(len(game.coin_x)):
        stamp_at(coin, game.coin_x[i], game.coin_y[i])
    for i in range(len(game.key_x)):
        stamp_at("key", game.key_x[i], game.key_y[i])
    ui.box(0, 165, 480, 30, "#1a1423")
    if settings.COINS:
        text.draw(f"COINS {game.coins}/{game.coins_needed}", -230, 165)
    if settings.KEYS:
        text.draw(f"KEYS {game.keys}", -60, 165)
    text.draw_centered(f"ROOM {min(game.room, room_count())}", 60, 165)
    text.draw_right(f"HEARTS {game.hearts}", 230, 165)

def play_room():
    build_room()
    game.set_playing(True)
    broadcast("start")
    while game.hearts > 0 and not game.left_room:
        draw_world()
    game.set_playing(False)
    # A frame for the hero and the slimes to see the room is over.
    draw_world()

def end_screen():
    draw_world()
    ui.box(0, 0, 340, 90, "#1a1423")
    if game.hearts > 0:
        start_sound("win")
        text.draw_centered("YOU FOUND THE WAY OUT!", 0, 18)
    else:
        text.draw_centered("OUCH! GAME OVER", 0, 18)
    text.draw_centered("PRESS SPACE TO PLAY AGAIN", 0, -18)
    wait_until(key_pressed("space"))

@when_flag_clicked
def play():
    hide()
    while True:
        game.new_game()
        while game.hearts > 0 and game.room <= room_count():
            play_room()
            if game.left_room and game.room < room_count():
                start_sound("win")
                ui.box(0, 0, 340, 60, "#1a1423")
                text.draw_centered(f"ROOM {game.room + 1}", 0, 0)
                wait(1)
            if game.left_room:
                game.room += 1
        end_screen()

@when_flag_clicked
def music():
    while settings.MUSIC:
        play_sound_until_done("music")
