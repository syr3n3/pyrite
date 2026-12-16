# What the player has, and what the keys do. The other scripts use it with "import player".
import sector3d

WALK = 5
TURN = 5

health = 100
message = ""
message_time = 0
# Frames until the blaster can fire again.
reload = 0
hurt_time = 0
ticks = 0

@no_refresh
def reset():
    global health, reload, hurt_time
    health = 100
    reload = 0
    hurt_time = 0

@no_refresh
def tell(words):
    global message, message_time
    message = words
    message_time = 75

@no_refresh
def hurt(amount):
    global health, hurt_time
    health = max(health - amount, 0)
    hurt_time = 8
    start_sound("hurt")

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
            tell("YOU NEED THE KEY")

@no_refresh
def pick_up():
    global health
    for i in range(len(sector3d.sprite_kind)):
        kind = sector3d.sprite_kind[i]
        if kind == "medkit" or kind == "key":
            if sector3d.player_distance(i) < 36:
                if kind == "key":
                    sector3d.has_key = True
                    tell("YOU FOUND THE KEY")
                    sector3d.remove_sprite(i)
                    start_sound("pickup")
                elif health < 100:
                    health = min(health + 40, 100)
                    tell("THAT FEELS BETTER")
                    sector3d.remove_sprite(i)
                    start_sound("pickup")

# Traps hurt a few times a second, not every frame.
@no_refresh
def feel_traps():
    global ticks
    ticks += 1
    if sector3d.danger != "" and ticks % 12 == 0:
        hurt(8)

@no_refresh
def count_down():
    global reload, hurt_time, message_time
    reload = max(reload - 1, 0)
    hurt_time = max(hurt_time - 1, 0)
    message_time = max(message_time - 1, 0)

@no_refresh
def update():
    count_down()
    walk()
    use_doors()
    pick_up()
    feel_traps()
