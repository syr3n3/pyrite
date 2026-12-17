# The imps: they wait until they see the player, chase them, and bite up close.
import player
import sector3d
import settings

# One value for each sprite in the level. Only the imps' are used.
hp = []
# Frames left of hurting or biting. Imps stand still for both.
hurt_time = []
bite_time = []
awake = []
alive = 0
ticks = 0

@no_refresh
def begin():
    global alive
    alive = 0
    hp.clear()
    hurt_time.clear()
    bite_time.clear()
    awake.clear()
    for i in range(len(sector3d.sprite_kind)):
        hp.append(3)
        hurt_time.append(0)
        bite_time.append(0)
        awake.append(False)
        if sector3d.sprite_kind[i] == "imp" and not settings.ENEMIES:
            sector3d.remove_sprite(i)
        elif sector3d.sprite_kind[i] == "imp":
            alive += 1
            sector3d.sprite_costume[i] = "imp-1"
            sector3d.sprite_height[i] = 66
            sector3d.sprite_target[i] = True
        elif sector3d.sprite_kind[i] == "candle":
            sector3d.sprite_glow[i] = True

# Shoots whatever is in the middle of the view.
@no_refresh
def shoot():
    global alive
    start_sound("shoot")
    i = sector3d.aim()
    if i < 0:
        return
    hp[i] -= 1
    hurt_time[i] = 6
    awake[i] = True
    sector3d.sprite_costume[i] = "imp-hurt"
    if hp[i] == 0:
        alive -= 1
        # It stays on the floor, but no longer moves or stops shots.
        sector3d.sprite_kind[i] = "dead imp"
        sector3d.sprite_target[i] = False
        sector3d.sprite_costume[i] = "imp-dead"
        sector3d.sprite_height[i] = 22

# How fast imps walk, in steps per frame.
@no_refresh
def speed():
    if settings.DIFFICULTY == "easy":
        return 1.8
    if settings.DIFFICULTY == "hard":
        return 3.4
    return 2.6

# How much health a bite takes.
@no_refresh
def bite():
    if settings.DIFFICULTY == "easy":
        return 8
    if settings.DIFFICULTY == "hard":
        return 18
    return 12

@no_refresh
def update_imp(i):
    if not awake[i]:
        awake[i] = sector3d.player_distance(i) < 500 and sector3d.can_see(i)
        return
    if hurt_time[i] > 0:
        hurt_time[i] -= 1
        return
    if bite_time[i] > 0:
        bite_time[i] -= 1
        # The bite lands part-way through, so there is a moment to step back.
        if bite_time[i] == 12 and sector3d.player_distance(i) < 60:
            player.hurt(bite())
        return
    if sector3d.player_distance(i) < 46:
        bite_time[i] = 22
        sector3d.sprite_costume[i] = "imp-attack"
        return
    sector3d.chase_player(i, speed())
    sector3d.sprite_costume[i] = "imp-1" if (ticks + i * 5) // 6 % 2 == 0 else "imp-2"

@no_refresh
def update():
    global ticks
    ticks += 1
    for i in range(len(sector3d.sprite_kind)):
        if sector3d.sprite_kind[i] == "imp":
            update_imp(i)
