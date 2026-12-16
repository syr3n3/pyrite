# pyrite: sprite=Game
# The weapon, the bars and the writing on the screen.
import math

@no_refresh
def draw_overlay():
    global wbx, wby, fcs
    set_size_to(100)
    clear_graphic_effects()
    wbx = math.sin(bob * 8) * 6
    wby = abs(math.cos(bob * 8)) * 4
    switch_costume_to("big")
    go_to_xy(-196 + wbx * 0.6, -92 - wby)
    if lant == 1:
        switch_costume_to("lant_on")
    else:
        switch_costume_to("lant_off")
    set_size_to(55)
    stamp()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(wbx, -40 - wby)
    if weapon == 1:
        if wrel > 30:
            switch_costume_to("rv_r0")
        elif wrel > 14:
            switch_costume_to("rv_r1")
        elif wrel > 0:
            switch_costume_to("rv_r2")
        elif wfire >= 9:
            switch_costume_to("rv_fire")
        elif wfire >= 6:
            switch_costume_to("rv_recoil1")
        elif wfire >= 3:
            switch_costume_to("rv_recoil2")
        else:
            switch_costume_to("rv_idle")
    elif weapon == 2:
        if wfire >= 15:
            switch_costume_to("st_thrust")
        elif wfire >= 8:
            switch_costume_to("st_back")
        elif wfire >= 3:
            switch_costume_to("st_wind")
        else:
            switch_costume_to("st_idle")
    elif wrel > 40:
        switch_costume_to("sg_r0")
    elif wrel > 18:
        switch_costume_to("sg_r1")
    elif wrel > 0:
        switch_costume_to("sg_r2")
    elif wfire >= 28:
        switch_costume_to("sg_fire")
    elif wfire >= 22:
        switch_costume_to("sg_recoil1")
    elif wfire >= 16:
        switch_costume_to("sg_recoil2")
    elif wfire >= 6:
        switch_costume_to("sg_cock")
    else:
        switch_costume_to("sg_idle")
    set_size_to(70)
    stamp()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, HORIZ)
    switch_costume_to("xhair")
    stamp()
    if hurt > 0:
        switch_costume_to("big")
        go_to_xy(0, 0)
        switch_costume_to("flash")
        set_size_to(3200)
        set_effect_to("ghost", 100 - hurt * 5)
        stamp()
        clear_graphic_effects()
        set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, -150)
    switch_costume_to("hud")
    stamp()
    draw_bigc(math.floor(hp / 1), -195, -141)
    draw_bigc(math.floor(armor / 1), -112, -141)
    fcs = 25
    if math.floor(tick / 50) % 6 == 4:
        fcs = 26
    if math.floor(tick / 50) % 6 == 5:
        fcs = 27
    if hp < 70:
        fcs = 28
    if hp < 45:
        fcs = 29
    if hp < 20:
        fcs = 30
    if face_t > 0:
        if face_k == 1:
            fcs = 31
        else:
            fcs = 32
    switch_costume_to("big")
    go_to_xy(-44, -150)
    switch_costume_to(fcs)
    set_size_to(90)
    stamp()
    set_size_to(100)
    if weapon == 1:
        draw_textc("REVOLVER", 41, -143)
        draw_ammo(rmag, ammo)
    elif weapon == 2:
        draw_textc("STAKE", 41, -143)
        draw_textc("--", 142, -143)
    else:
        draw_textc("SHOTGUN", 41, -143)
        draw_ammo(smag, shells)
    set_pen_size_to(12)
    if lant == 1:
        set_pen_color_to("#ffae26")
    else:
        set_pen_color_to("#6b4226")
    go_to_xy(200, -160)
    pen_down()
    go_to_xy(200, -160 + 30 * oil / 100)
    pen_up()
    if has_red == 1:
        switch_costume_to("big")
        go_to_xy(226, -143)
        switch_costume_to("hudkey")
        set_size_to(50)
        stamp()
        set_size_to(100)
    draw_text(join(join(kills, "/"), nkill), 228 - len(join(join(kills, "/"), nkill)) * 12, 166)
    if msgt > 0:
        draw_text(msg, 0 - len(msg) * 6 + 6, 140)
    if fade > 0:
        dim_screen(100 - fade * 3.3)

@no_refresh
def draw_bigc(bt, bcx, bcy):
    draw_big(bt, bcx - len(bt) * 12 + 12, bcy)

@no_refresh
def draw_textc(ct, ccx, ccy):
    draw_text(ct, ccx - len(ct) * 6 + 6, ccy)

# Loaded rounds big, the reserve small after a slash
@no_refresh
def draw_ammo(am_l, am_r):
    global am_a, am_b, am_w, am_x
    am_a = am_l
    am_b = join("/", am_r)
    am_w = len(am_a) * 24 + len(am_b) * 12
    am_x = 142 - am_w / 2
    draw_big(am_a, am_x + 12, -141)
    draw_text(am_b, am_x + len(am_a) * 24 + 6, -149)

@no_refresh
def draw_text(t, x, y):
    global ci_2, ch
    set_size_to(100)
    ci_2 = 0
    for _ in range(len(t)):
        ch = letter_of(ci_2 + 1, t)
        if ch != " ":
            switch_costume_to(join("c", ch))
            go_to_xy(x + ci_2 * 12, y)
            stamp()
        ci_2 += 1

@no_refresh
def draw_big(t, x, y):
    global cj, chb
    cj = 0
    for _ in range(len(t)):
        chb = letter_of(cj + 1, t)
        if chb != " ":
            switch_costume_to(join("c", chb))
            set_size_to(200)
            go_to_xy(x + cj * 24, y)
            stamp()
        cj += 1
    set_size_to(100)
