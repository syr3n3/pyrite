# Health and lives. Other scripts use it with "import health":
#
#     if touching("Slime") and health.hurt(1):
#         start_sound("ouch")
#     if health.game_over():
#         broadcast("game over")
#
# After a hit there is a moment when nothing else hurts, so one touch costs one point.

MAX_HEALTH = 3      # points of health in each life
START_LIVES = 3     # lives at the start of a game
SAFE_FRAMES = 45    # frames after a hit when nothing hurts, at 30 frames a second

health = MAX_HEALTH
lives = START_LIVES
hit_frame = -1000
frame = 0

def reset():
    global health, lives, hit_frame
    health = MAX_HEALTH
    lives = START_LIVES
    hit_frame = -1000

# Call once a frame, from the player's loop.
def tick():
    global frame
    frame += 1

def is_safe():
    return frame - hit_frame < SAFE_FRAMES

# Takes away health, and a life when it runs out. Gives whether the hit counted.
def hurt(amount):
    global health, lives, hit_frame
    if is_safe() or lives <= 0:
        return False
    hit_frame = frame
    health -= amount
    if health <= 0:
        lives -= 1
        if lives > 0:
            health = MAX_HEALTH
        else:
            health = 0
    return True

def heal(amount):
    global health
    health = min(MAX_HEALTH, health + amount)

def extra_life():
    global lives
    lives += 1

def game_over():
    return lives <= 0

# Blinks while it's safe after a hit. Call from the player's loop.
def blink():
    if is_safe() and frame // 3 % 2 == 0:
        set_effect_to("ghost", 70)
    else:
        set_effect_to("ghost", 0)
