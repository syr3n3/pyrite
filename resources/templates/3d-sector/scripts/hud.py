# Everything drawn on top of the 3D view.
import enemies
import player
import sector3d
import text
import ui

BACKGROUND = "#24222b"

@no_refresh
def draw_blaster():
    kick = 0
    if player.reload > 8:
        kick = -10
        # The flash sits just above the end of the barrel.
        switch_costume_to("flash")
        go_to_xy(0, -12)
        stamp()
    switch_costume_to("blaster")
    go_to_xy(0, -78 + kick)
    stamp()

@no_refresh
def draw():
    draw_blaster()
    # A cross-hair, so it's clear where shots go.
    ui.box(0, sector3d.horizon, 4, 4, "#f4efe4")
    ui.box(0, -150, 480, 60, BACKGROUND)
    color = "#d2453d" if player.health < 35 or player.hurt_time > 0 else "#57a64a"
    text.draw("HEALTH", -228, -138)
    ui.bar(-160, -160, 136, 14, player.health / 100, color)
    text.draw_centered(sector3d.level_name(), 0, -150)
    text.draw_right(f"IMPS {enemies.alive}", 228, -138)
    if sector3d.has_key:
        text.draw_right("KEY", 228, -160)
    if player.message_time > 0:
        text.draw_centered(player.message, 0, 150)
