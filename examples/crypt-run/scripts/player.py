# What the player has, and what the keys do. The other scripts use it with "import player".
import sector3d

# Steps and degrees per frame.
WALK = 5
TURN = 5
MOST_HEALTH = 100

health = MOST_HEALTH
message = ""
message_time = 0
# Frames left of looking hurt, and of grinning after a kill.
hurt_time = 0
grin_time = 0
ticks = 0

@no_refresh
def reset():
    global health, hurt_time, grin_time
    health = MOST_HEALTH
    hurt_time = 0
    grin_time = 0

@no_refresh
def tell(words):
    global message, message_time
    message = words
    message_time = 75

@no_refresh
def hurt(amount):
    global health, hurt_time
    health = max(health - amount, 0)
    hurt_time = 10
    start_sound("hurt")

@no_refresh
def grin():
    global grin_time
    grin_time = 30

@no_refresh
def walk():
    forward = 0
    left = 0
    if key_pressed("w") or key_pressed("up arrow"):
        forward = WALK
    if key_pressed("s") or key_pressed("down arrow"):
        forward = -WALK
    if key_pressed("q"):
        left = WALK
    if key_pressed("e"):
        left = -WALK
    if key_pressed("a") or key_pressed("left arrow"):
        sector3d.turn_player(TURN)
    if key_pressed("d") or key_pressed("right arrow"):
        sector3d.turn_player(-TURN)
    sector3d.move_player(forward, left)

@no_refresh
def use_doors():
    if key_pressed("f"):
        result = sector3d.open_door()
        if result == "opened":
            start_sound("door")
        elif result == "locked":
            tell("THIS DOOR NEEDS THE RED KEY")

# Flasks heal, boxes of bullets go in the pocket, and the key opens the red doors.
@no_refresh
def pick_up(bullets):
    global health
    took = 0
    for i in range(len(sector3d.sprite_kind)):
        kind = sector3d.sprite_kind[i]
        if sector3d.player_distance(i) < 36:
            if kind == "key":
                sector3d.has_key = True
                tell("YOU FOUND THE RED KEY")
                sector3d.remove_sprite(i)
                start_sound("key")
            elif kind == "flask" and health < MOST_HEALTH:
                health = min(health + 30, MOST_HEALTH)
                tell("A HEALING FLASK")
                sector3d.remove_sprite(i)
                start_sound("pickup")
            elif kind == "ammo":
                took += bullets
                tell(f"{bullets} BULLETS")
                sector3d.remove_sprite(i)
                start_sound("pickup")
    return took

# Spikes hurt a few times a second, not every frame.
@no_refresh
def feel_spikes():
    global ticks
    ticks += 1
    if sector3d.danger != "" and ticks % 12 == 0:
        hurt(8)
        start_sound("spike")

@no_refresh
def update():
    global hurt_time, grin_time, message_time
    hurt_time = max(hurt_time - 1, 0)
    grin_time = max(grin_time - 1, 0)
    message_time = max(message_time - 1, 0)
    walk()
    use_doors()
    feel_spikes()
