# What every sprite needs to know. Other scripts use it with "import game".
import settings

coins = 0
lives = 3
level = 1
playing = False
# Set when the hero touches the flag at the end of the level.
reached_flag = False

# Where the hero comes back after losing a life, and where they are now, on the map.
start_x = 0
start_y = 0
hero_x = 0
hero_y = 0

slime_x = []
slime_y = []
slimes_made = 0

# The coins still on the map, by where they are.
coin_x = []
coin_y = []

def new_game():
    global coins, lives, level
    coins = 0
    lives = settings.LIVES
    level = 1

def new_level():
    global reached_flag, slimes_made
    reached_flag = False
    slimes_made = 0
    slime_x.clear()
    slime_y.clear()
    coin_x.clear()
    coin_y.clear()

def set_playing(now):
    global playing
    playing = now

# How fast slimes walk, in steps per frame.
def slime_speed():
    if settings.DIFFICULTY == "easy":
        return 0.8
    if settings.DIFFICULTY == "hard":
        return 1.8
    return 1.2
