# pyrite: sprite=Game
# The scenes outside and inside the manor that open the story.
import math

@no_refresh
def cs_render(line):
    global skip
    if key_pressed("space"):
        skip = 1
    render()
    if cs_eyes > 0:
        switch_costume_to("big")
        go_to_xy(bx - px, py - by + 8)
        switch_costume_to("eyes")
        set_size_to(cs_eyes)
        stamp()
        set_size_to(100)
    if cs_seal > 0:
        switch_costume_to("big")
        go_to_xy(exit_idx % W * 32 + 16 - px, py - (math.floor(exit_idx / W) * 32 + 16))
        switch_costume_to("seal")
        set_size_to(cs_seal)
        set_effect_to("ghost", 20 + math.sin(csf * 18) * 15)
        stamp()
        clear_graphic_effects()
        set_size_to(100)
    if cs_over == 1:
        switch_costume_to("big")
        go_to_xy(22 * 32 + 16 - px, py - 16)
        switch_costume_to("fdoor_over")
        stamp()
    if line != "":
        draw_text(line, 0 - len(line) * 6 + 6, 150)
    if cs_title != "":
        draw_big(cs_title, 0 - len(cs_title) * 15 + 15, 40)
        draw_text(cs_sub, 0 - len(cs_sub) * 6 + 6, -4)
    draw_text("SPACE TO SKIP", 66, -166)

def cs_hold(line, frames):
    global h1, csf
    h1 = 0
    for _ in range(frames):
        if skip == 0:
            csf += 1
            cs_render(line)
        h1 += 1

def cs_walk(tx, ty, spd_2, line):
    global wtx2, wty2, wgo, csf, wdx, wdy, wdd, px, py, pdir, ldir, anim
    wtx2 = tx * 32 + 16
    wty2 = ty * 32 + 10
    wgo = 1
    while wgo == 1 and skip == 0:
        csf += 1
        wdx = wtx2 - px
        wdy = wty2 - py
        wdd = math.sqrt(wdx * wdx + wdy * wdy)
        if wdd <= spd_2:
            px = wtx2
            py = wty2
            wgo = 0
        else:
            px += wdx / wdd * spd_2
            py += wdy / wdd * spd_2
            if abs(wdx) > abs(wdy):
                if wdx > 0:
                    pdir = 1
                else:
                    pdir = 3
            elif wdy > 0:
                pdir = 2
            else:
                pdir = 0
            ldir = pdir * 2
            anim += 1
            if anim % 16 == 1:
                start_sound("footstep")
        cs_render(line)
    anim = 0

def intro_outside():
    global cutscene, skip, csf, cs_eyes, cs_seal, cs_over, cs_title, cs_sub, camshake, pghost, light, wdead, px, py, pdir, h2, anim
    switch_backdrop_to("black")
    cutscene = 1
    skip = 0
    csf = 0
    cs_eyes = 0
    cs_seal = 0
    cs_over = 0
    cs_title = ""
    cs_sub = ""
    camshake = 0
    pghost = 0
    light = 0
    build_courtyard()
    wdead = 1
    tiles[exit_idx] = 32
    px = 22 * 32 + 16
    py = 32 * 32 + 10
    pdir = 0
    wait_until(not key_pressed("space"))
    start_sound("wolf_howl")
    cs_walk(22, 28, 2.6, "")
    cs_walk(22, 14, 2.6, "THE PHONE IS DEAD. THE CAR IS DEAD.")
    cs_walk(21, 14, 2.6, "")
    cs_walk(21, 2, 2.6, "THE ONLY LIGHT FOR MILES...")
    cs_walk(22, 2, 2.6, "")
    cs_walk(22, 1, 2.6, "")
    pdir = 0
    cs_hold("HEY, MY CAR BROKE DOWN...", 55)
    cs_hold("CAN I USE YOUR PHONE?", 55)
    if skip == 0:
        start_sound("knock")
    cs_hold("*KNOCK KNOCK KNOCK*", 45)
    cs_hold("...", 30)
    if skip == 0:
        start_sound("door_creak")
    tiles[22] = 34
    cs_hold("THE DOOR SWINGS OPEN ON ITS OWN...", 22)
    tiles[22] = 35
    cs_hold("THE DOOR SWINGS OPEN ON ITS OWN...", 40)
    cs_hold("COLD AIR SPILLS OUT.", 35)
    cs_over = 1
    h2 = 0
    for _ in range(40):
        if skip == 0:
            csf += 1
            py -= 0.9
            pghost = h2 * 2.4
            anim += 1
            if anim % 16 == 1:
                start_sound("footstep")
            cs_render("")
        h2 += 1
    cs_over = 0
    pghost = 0
    anim = 0

def intro_inside():
    global cutscene, light, bmode, night_now, dk, was_night, camshake, h3, csf, cs_eyes, cs_seal, skip, cs_title, cs_sub, bstun, msg, msgt
    cutscene = 1
    light = 0
    bmode = 7
    night_now = 1
    dk = 1
    was_night = 1
    tiles[exit_idx] = 35
    cs_hold("", 25)
    tiles[exit_idx] = 34
    cs_hold("", 6)
    tiles[exit_idx] = 26
    if skip == 0:
        start_sound("door_slam")
    camshake = 6
    cs_hold("SLAM!", 18)
    camshake = 0
    if skip == 0:
        start_sound("lock_click")
    cs_hold("*CLICK*", 35)
    h3 = 0
    for _ in range(60):
        if skip == 0:
            csf += 1
            cs_eyes = 100 + (h3 > 35) * (h3 - 35) * 6
            cs_render("")
        h3 += 1
    cs_eyes = 0
    if skip == 0:
        start_sound("seal_hum")
    cs_seal = 160
    cs_hold("SOMETHING WON'T LET YOU LEAVE...", 80)
    cs_seal = 0
    skip = 0
    cs_title = "ACT I"
    cs_sub = "THE MANOR"
    cs_hold("", 45)
    cs_title = ""
    bmode = 0
    bstun = 40
    cutscene = 0
    msg = "RUN! SURVIVE UNTIL DAWN!"
    msgt = 150
