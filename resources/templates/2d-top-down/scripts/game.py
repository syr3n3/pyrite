# What every sprite needs to know. Other scripts use it with "import game".

coins = 0
coins_needed = 0
hearts = 3
playing = False

# Where the hero is on the map. The slimes chase this.
hero_x = 0
hero_y = 0

# Where the map says slimes start.
slime_x = []
slime_y = []
slimes_made = 0

def new_game():
    global coins, coins_needed, hearts, slimes_made
    coins = 0
    coins_needed = 0
    hearts = 3
    slimes_made = 0
    slime_x.clear()
    slime_y.clear()

def pick_up_coin():
    global coins
    coins += 1

def lose_heart():
    global hearts
    hearts -= 1

def set_playing(now):
    global playing
    playing = now
