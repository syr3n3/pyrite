# pyrite: sprite=Game
# Dying and escaping.
import math

def death_scene():
    global cutscene, death_on, dfr
    clear_graphic_effects()
    set_size_to(100)
    cutscene = 0
    go_to_xy(0, 0)
    switch_costume_to("redflash")
    stamp()
    wait(0.2)
    death_on = 1
    broadcast("death music")
    dfr = 0
    wait_until(not key_pressed("space") and not mouse_down())
    while not (key_pressed("space") or mouse_down()):
        dfr += 1
        draw_death()
    death_on = 0
    stop_all_sounds()

@no_refresh
def draw_death():
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    go_to_xy(0, 0)
    if act == 2:
        switch_costume_to("wdeath_bg")
    else:
        switch_costume_to("death2_bg")
    stamp()
    switch_costume_to("death2_glow")
    set_effect_to("ghost", pick_random(15, 55))
    stamp()
    clear_graphic_effects()
    go_to_xy(0, math.sin(dfr * 4) * 3)
    if act == 2:
        if math.floor(dfr / 45) % 2 == 0:
            switch_costume_to("wdeath_wolf0")
        else:
            switch_costume_to("wdeath_wolf1")
    elif math.floor(dfr / 45) % 2 == 0:
        switch_costume_to("death2_vamp0")
    else:
        switch_costume_to("death2_vamp1")
    stamp()
    set_size_to(100)
    go_to_xy(0, 0)
    switch_costume_to("death2_band")
    stamp()
    go_to_xy(0, math.sin(dfr * 6) * 2)
    switch_costume_to("death2_title")
    if dfr < 30:
        set_effect_to("ghost", 100 - dfr * 3.3)
    stamp()
    clear_graphic_effects()
    draw_text(join(join("YOU SURVIVED ", nightn - 1), " NIGHTS"), -114, -112)
    if dcause != "":
        draw_text(dcause, 0 - len(dcause) * 6 + 6, -92)
    draw_text(join(join(join("ACT ", act), "   "), dname[diff]), 0 - (len(dname[diff]) + 7) * 6 + 6, -132)
    if dfr > 50 and math.floor(dfr / 20) % 2 == 0:
        draw_text("PRESS SPACE", -60, -160)

def escape_scene():
    global cutscene, skip, light, score, stext, efr
    clear_graphic_effects()
    set_size_to(100)
    cutscene = 1
    skip = 0
    light = 0
    tiles[exit_idx] = 32
    start_sound("door_creak")
    cs_hold("THE GATE CREAKS OPEN...", 40)
    start_sound("escape")
    cs_walk(22, 29, 2.4, "")
    cs_walk(22, 34, 2.4, "THE SUN IS RISING...")
    score = math.floor((diff + 1) * 1000 + 999 - math.floor(total_m / 15))
    if score < (diff + 1) * 1000:
        score = (diff + 1) * 1000
    submit_score()
    if submit_state == 1:
        stext = join(join("NEW HIGH SCORE! RANK ", rank), " OF 5")
    elif submit_state == 2:
        stext = "SIGN IN TO SAVE YOUR SCORE"
    elif submit_state == 3:
        stext = "NOT BETTER THAN YOUR BEST"
    elif submit_state == 4:
        stext = "CHEATS USED - SCORE NOT SAVED"
    else:
        stext = "NOT IN THE TOP 5. TRY AGAIN!"
    wait_until(not key_pressed("space") and not mouse_down())
    efr = 0
    while not (key_pressed("space") or mouse_down()):
        efr += 1
        draw_escape()
    cutscene = 0

@no_refresh
def draw_escape():
    global dawn
    dawn = efr * 2
    if dawn > 100:
        dawn = 100
    render()
    go_to_xy(0, 0)
    switch_costume_to("redflash")
    set_effect_to("color", 15)
    set_effect_to("brightness", 25)
    set_effect_to("ghost", 100 - dawn * 0.22)
    stamp()
    clear_graphic_effects()
    go_to_xy(0, 100)
    switch_costume_to("panel")
    set_size_to(110)
    set_effect_to("ghost", 15)
    stamp()
    clear_graphic_effects()
    set_size_to(100)
    draw_big("ESCAPED!", -105, 128)
    draw_text("YOU ESCAPED DREADMOOR MANOR", -156, 84)
    draw_text(join(join(join("AFTER ", nightn), " NIGHTS ON "), dname[diff]), 0 - (len(dname[diff]) + 13) * 6 + 6, 64)
    draw_text(join("SCORE: ", score), 0 - (len(score) + 7) * 6 + 6, 40)
    draw_text(stext, 0 - len(stext) * 6 + 6, 20)
    if efr > 40:
        draw_text("PRESS SPACE", -60, -150)
