# What every sprite needs to know. Other scripts use it with "import game".

coins = 0
lives = 3
playing = False
won = False

# Where the hero starts and is now, on the map.
start_x = 0
start_y = 0
hero_x = 0
hero_y = 0

slime_x = []
slime_y = []
slimes_made = 0

def new_game():
    global coins, lives, won, slimes_made
    coins = 0
    lives = 3
    won = False
    slimes_made = 0
    slime_x.clear()
    slime_y.clear()

def set_playing(now):
    global playing
    playing = now
