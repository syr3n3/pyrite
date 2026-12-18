# Everything drawn on top of the 3D view: the revolver, the bar along the bottom, and the face
# that shows how the player is doing.
import enemies
import player
import revolver
import sector3d
import text
import ui

BACKGROUND = "#1d1a1f"
LIGHT = "#f4efe4"

@no_refresh
def face():
    if player.hurt_time > 0:
        return "face-ouch"
    if player.grin_time > 0:
        return "face-grin"
    if player.health < 25:
        return "face-hurt-3"
    if player.health < 50:
        return "face-hurt-2"
    if player.health < 75:
        return "face-hurt-1"
    # Now and then it looks round.
    glance = player.ticks // 45 % 6
    if glance == 2:
        return "face-left"
    if glance == 4:
        return "face-right"
    return "face"

@no_refresh
def draw(sway):
    revolver.draw(sway)
    # A cross-hair, so it's clear where shots go.
    ui.box(0, sector3d.horizon, 4, 4, LIGHT)
    ui.box(0, -150, 480, 60, BACKGROUND)
    color = "#d2453d" if player.health < 35 or player.hurt_time > 0 else "#57a64a"
    text.draw("HEALTH", -228, -138)
    ui.bar(-160, -160, 136, 14, player.health / player.MOST_HEALTH, color)
    switch_costume_to(face())
    go_to_xy(0, -150)
    stamp()
    text.draw(f"AMMO {revolver.loaded}/{revolver.pocket}", 40, -138)
    text.draw(f"FOES {enemies.alive}", 40, -162)
    if sector3d.has_key:
        switch_costume_to("key-icon")
        go_to_xy(212, -150)
        stamp()
    text.draw_centered(sector3d.level_name(), 0, 165)
    if player.message_time > 0:
        text.draw_centered(player.message, 0, 140)
