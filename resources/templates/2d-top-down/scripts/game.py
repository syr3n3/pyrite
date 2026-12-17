# What every sprite needs to know. Other scripts use it with "import game".
import settings

coins = 0
coins_needed = 0
keys = 0
hearts = 3
room = 1
playing = False
# Set when the hero walks onto the way out, with every coin found.
left_room = False

# Where the hero is on the map. The slimes chase this.
hero_x = 0
hero_y = 0

# Where the map says slimes start.
slime_x = []
slime_y = []
slimes_made = 0

# The coins and keys still on the map, by where they are.
coin_x = []
coin_y = []
key_x = []
key_y = []

def new_game():
    global hearts, room
    hearts = settings.HEARTS
    room = 1

def new_room():
    global coins, coins_needed, keys, left_room, slimes_made
    coins = 0
    coins_needed = 0
    keys = 0
    left_room = False
    slimes_made = 0
    slime_x.clear()
    slime_y.clear()
    coin_x.clear()
    coin_y.clear()
    key_x.clear()
    key_y.clear()

def pick_up_coin():
    global coins
    coins += 1

def lose_heart():
    global hearts
    hearts -= 1

def set_playing(now):
    global playing
    playing = now

# How fast slimes move, in steps per frame, and how far away they notice the hero.
def slime_speed():
    if settings.DIFFICULTY == "easy":
        return 1.2
    if settings.DIFFICULTY == "hard":
        return 2.6
    return 1.8

def slime_sight():
    if settings.DIFFICULTY == "easy":
        return 130
    if settings.DIFFICULTY == "hard":
        return 240
    return 180
