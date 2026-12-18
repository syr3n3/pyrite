# The bats, ghouls and knights. They wait until they see the player, chase them, and attack up
# close. Their pictures are named after their kind: "ghoul-walk-1", "ghoul-hurt" and so on.
import player
import sector3d

# One value for each sprite in the level. Only the enemies' are used.
hp = []
hurt_time = []
attack_time = []
# Frames since it fell, or -1 while it's alive.
dead_time = []
awake = []
alive = 0
ticks = 0

@no_refresh
def is_enemy(kind):
    return kind == "bat" or kind == "ghoul" or kind == "knight"

# What each kind is like. Bats are quick and weak, knights slow and tough.
@no_refresh
def toughness(kind):
    if kind == "bat":
        return 1
    if kind == "ghoul":
        return 3
    return 6

@no_refresh
def speed(kind):
    if kind == "bat":
        return 3.6
    if kind == "ghoul":
        return 2.2
    return 1.6

# How much health one hit takes.
@no_refresh
def damage(kind):
    if kind == "bat":
        return 4
    if kind == "ghoul":
        return 10
    return 16

# How tall it is, in world units. The player is about 50.
@no_refresh
def height(kind):
    if kind == "bat":
        return 26
    if kind == "ghoul":
        return 60
    return 68

@no_refresh
def moving_frames(kind):
    if kind == "bat":
        return 3
    if kind == "ghoul":
        return 4
    return 2

@no_refresh
def cry(kind):
    if kind == "bat":
        return "screech"
    if kind == "ghoul":
        return "growl"
    return "knight"

@no_refresh
def begin():
    global alive
    alive = 0
    hp.clear()
    hurt_time.clear()
    attack_time.clear()
    dead_time.clear()
    awake.clear()
    for i in range(len(sector3d.sprite_kind)):
        kind = sector3d.sprite_kind[i]
        hp.append(toughness(kind))
        hurt_time.append(0)
        attack_time.append(0)
        dead_time.append(-1)
        awake.append(False)
        if is_enemy(kind):
            alive += 1
            sector3d.sprite_height[i] = height(kind)
            sector3d.sprite_target[i] = True
            sector3d.sprite_costume[i] = f"{kind}-{'fly' if kind == 'bat' else 'walk'}-1"
            if kind == "bat":
                sector3d.sprite_z[i] = 22
        elif kind == "candle":
            sector3d.sprite_glow[i] = True
            sector3d.sprite_costume[i] = "candle-1"

@no_refresh
def die(i):
    global alive
    alive -= 1
    dead_time[i] = 0
    # It stays on the floor, but no longer stops shots.
    sector3d.sprite_target[i] = False
    sector3d.sprite_z[i] = 0
    start_sound("kill")
    player.grin()

# Shoots whatever is in the middle of the view.
@no_refresh
def shoot():
    i = sector3d.aim()
    if i < 0:
        return
    kind = sector3d.sprite_kind[i]
    hp[i] -= 1
    hurt_time[i] = 8
    awake[i] = True
    sector3d.sprite_costume[i] = f"{kind}-hurt"
    if hp[i] == 0:
        die(i)

@no_refresh
def fall(i):
    kind = sector3d.sprite_kind[i]
    dead_time[i] += 1
    if kind == "bat":
        sector3d.sprite_costume[i] = "bat-dead"
    else:
        sector3d.sprite_costume[i] = f"{kind}-dead-{min(dead_time[i] // 4 + 1, 4)}"

@no_refresh
def update_enemy(i):
    kind = sector3d.sprite_kind[i]
    distance = sector3d.player_distance(i)
    if dead_time[i] >= 0:
        fall(i)
        return
    if not awake[i]:
        awake[i] = distance < 600 and sector3d.can_see(i)
        if awake[i]:
            start_sound(cry(kind))
        return
    if hurt_time[i] > 0:
        hurt_time[i] -= 1
        return
    if attack_time[i] > 0:
        attack_time[i] -= 1
        sector3d.sprite_costume[i] = f"{kind}-attack-{1 if attack_time[i] > 10 else 2}"
        if kind == "bat":
            sector3d.sprite_costume[i] = "bat-fly-3"
        # The blow lands part-way through, so there is a moment to step back.
        if attack_time[i] == 10 and distance < 64:
            player.hurt(damage(kind))
        return
    if distance < 48:
        attack_time[i] = 20
        return
    sector3d.chase_player(i, speed(kind))
    frame = (ticks + i * 5) // 5 % moving_frames(kind) + 1
    sector3d.sprite_costume[i] = f"{kind}-{'fly' if kind == 'bat' else 'walk'}-{frame}"

@no_refresh
def update():
    global ticks
    ticks += 1
    for i in range(len(sector3d.sprite_kind)):
        kind = sector3d.sprite_kind[i]
        if is_enemy(kind):
            update_enemy(i)
        elif kind == "candle":
            sector3d.sprite_costume[i] = f"candle-{(ticks + i * 3) // 6 % 3 + 1}"
