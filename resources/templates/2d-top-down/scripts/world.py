# pyrite: sprite=World
# Builds each room, draws it every frame with the score on top, and decides when the game ends.
import game
import rooms
import settings
import text
import tilemap
import ui

TILE_SIZE = 32

# How many rooms this game has: the number chosen in settings.py, if rooms.py has that many.
@no_refresh
def room_count():
    return min(settings.ROOMS, len(rooms.ROOMS) // rooms.ROWS_PER_ROOM)

@no_refresh
def build_room():
    game.new_room()
    tilemap.begin(TILE_SIZE)
    first = (game.room - 1) * rooms.ROWS_PER_ROOM
    for i in range(rooms.ROWS_PER_ROOM):
        tilemap.add_row(rooms.ROOMS[first + i])
    tilemap.set_solid("#T~D")
    for i in range(len(tilemap.tiles)):
        tile = tilemap.tiles[i]
        x = (i % tilemap.columns + 0.5) * TILE_SIZE
        y = (tilemap.rows - i // tilemap.columns - 0.5) * TILE_SIZE
        if tile == "o":
            if settings.COINS:
                game.coins_needed += 1
            else:
                tilemap.tiles[i] = "."
        elif (tile == "k" or tile == "D") and not settings.KEYS:
            tilemap.tiles[i] = "."
        elif tile == "h":
            game.hero_x = x
            game.hero_y = y
            tilemap.tiles[i] = "."
        elif tile == "s":
            if settings.ENEMIES:
                game.slime_x.append(x)
                game.slime_y.append(y)
            tilemap.tiles[i] = "."

@no_refresh
def draw_world():
    erase_all()
    tilemap.look_at(game.hero_x, game.hero_y)
    tilemap.draw()
    ui.box(0, 165, 480, 30, "#1d1a22")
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
    ui.box(0, 0, 340, 90, "#1d1a22")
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
                ui.box(0, 0, 340, 60, "#1d1a22")
                text.draw_centered(f"ROOM {game.room + 1}", 0, 0)
                wait(1)
            if game.left_room:
                game.room += 1
        end_screen()

@when_flag_clicked
def music():
    while settings.MUSIC:
        play_sound_until_done("music")
