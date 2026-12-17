# Coins and score. Other scripts use it with "import score":
#
#     if touching("Coin"):
#         score.collect_coin()
#
# Every COINS_FOR_LIFE coins gives an extra life, if the game uses health.py.

COIN_POINTS = 10        # points for each coin
COINS_FOR_LIFE = 100    # coins for an extra life; 0 for none

points = 0
coins = 0
best = 0
# Set when a coin earns an extra life, until the game takes it with earned_life().
life_waiting = False

def reset():
    global points, coins, life_waiting
    points = 0
    coins = 0
    life_waiting = False

def add(amount):
    global points, best
    points += amount
    best = max(best, points)

def collect_coin():
    global coins, life_waiting
    coins += 1
    add(COIN_POINTS)
    if COINS_FOR_LIFE > 0 and coins % COINS_FOR_LIFE == 0:
        life_waiting = True

# Whether a coin has earned a life since the last time this was asked.
def earned_life():
    global life_waiting
    if life_waiting:
        life_waiting = False
        return True
    return False

# The score with zeros in front, like an arcade game: 000120.
def padded(digits):
    words = str(points)
    while len(words) < digits:
        words = join("0", words)
    return words
