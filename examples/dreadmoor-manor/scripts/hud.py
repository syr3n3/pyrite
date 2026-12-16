# pyrite: sprite=Game
# The bars, the bag and the writing on the screen.
import math

@no_refresh
def draw_hud():
    global hh, mm, ampm, h12, mm2, skshow, hb, selname
    hh = math.floor(clock_m / 60) % 24
    mm = math.floor(clock_m / 1) % 60
    ampm = "AM"
    if hh >= 12:
        ampm = "PM"
    h12 = hh % 12
    if h12 == 0:
        h12 = 12
    mm2 = mm
    if mm < 10:
        mm2 = join(0, mm)
    go_to_xy(-224, 158)
    if night_now == 1:
        switch_costume_to("moon")
    else:
        switch_costume_to("sun")
    stamp()
    if act == 1:
        draw_text(join("DAY ", day), -200, 166)
        draw_text(join(join(join(join(h12, ":"), mm2), " "), ampm), -200, 150)
    elif act == 2:
        draw_text("THE COURTYARD", -200, 166)
    else:
        draw_text("TUTORIAL", -200, 166)
    if tut_on == 1:
        set_pen_size_to(40)
        set_pen_color_to("#0a0406")
        go_to_xy(-236, 111)
        pen_down()
        go_to_xy(236, 111)
        pen_up()
        draw_text(tut1, 0 - len(tut1) * 6 + 6, 120)
        draw_text(tut2, 0 - len(tut2) * 6 + 6, 102)
        draw_text(join(join("STEP ", tstep + 1), "/13"), 110, 166)
    if act == 1:
        draw_text(join("ACT I  NIGHT ", nightn), 46, 166)
        skshow = 0
        if sk_need == 1:
            skshow = 1
        if cur_room >= 0:
            if rlab[cur_room] == 0:
                skshow = 1
        if skshow == 1:
            draw_text("MAP", 102, 112)
            set_pen_size_to(8)
            set_pen_color_to("#3a2616")
            go_to_xy(146, 112)
            pen_down()
            go_to_xy(226, 112)
            pen_up()
            set_pen_size_to(6)
            set_pen_color_to("#d8c08a")
            go_to_xy(146, 112)
            pen_down()
            go_to_xy(146 + sketch / 240 * 80, 112)
            pen_up()
            set_pen_size_to(2)
            set_pen_color_to("#a01818")
            go_to_xy(176, 108)
            pen_down()
            go_to_xy(176, 116)
            pen_up()
    else:
        if act == 2:
            draw_text("ACT II", 154, 166)
        if wdead == 0 and ws == 1 and abs(wx - px) + abs(wy - py) < 300:
            go_to_xy(-70, 100)
            switch_costume_to("ear")
            stamp()
            set_pen_size_to(8)
            set_pen_color_to("#1a120c")
            go_to_xy(-54, 100)
            pen_down()
            go_to_xy(46, 100)
            pen_up()
            set_pen_color_to("#59c059")
            if noise > 60:
                set_pen_color_to("#e0303a")
            go_to_xy(-54, 100)
            pen_down()
            go_to_xy(-54 + noise, 100)
            pen_up()
            draw_text("HOLD Z TO SNEAK", -84, 82)
    go_to_xy(-224, -132)
    switch_costume_to("heart")
    stamp()
    go_to_xy(-224, -150)
    switch_costume_to("foodicon")
    stamp()
    go_to_xy(-224, -168)
    switch_costume_to("bolt")
    stamp()
    bar(-132, hp, "#e0303a")
    if maxhp < 100:
        set_pen_size_to(7)
        set_pen_color_to("#4a0a10")
        go_to_xy(-212 + maxhp * 0.72 + 1, -132)
        pen_down()
        go_to_xy(-140, -132)
        pen_up()
    bar(-150, hunger, "#d9913a")
    bar(-168, charge, "#ffe04a")
    go_to_xy(-108, -160)
    switch_costume_to("backpack")
    stamp()
    hb = 0
    for _ in range(8):
        go_to_xy(-80 + hb * 30, -160)
        if hb == sel:
            switch_costume_to("slotsel")
        else:
            switch_costume_to("slot")
        stamp()
        if bag[hb] > 0:
            switch_costume_to(79 + bag[hb])
            set_size_to(80)
            stamp()
            set_size_to(100)
        hb += 1
    if msgt > 0:
        draw_text(msg, 0 - len(msg) * 6 + 6, -112)
    elif bag[sel] > 0:
        selname = iname[bag[sel]]
        if bag[sel] == 8:
            selname = join("NOTE: ", code)
        draw_text(selname, 0 - len(selname) * 6 + 6 + 24, -126)
    if light == 1:
        draw_text("LIGHT ON", 130, 140)
    if bt == 1:
        draw_text("BLOODTHIRST HOUR", -90, 166)
    if garlic > 0:
        draw_text("GARLIC", 154, 122)
    if cheated == 1:
        draw_text("CHEATS ON", 118, 104)
    if panel == 1:
        draw_panel()
    if mobile == 1:
        draw_mobile()

@no_refresh
def bar(by_2, val, col):
    set_pen_size_to(7)
    set_pen_color_to("#1a120c")
    go_to_xy(-212, by_2)
    pen_down()
    go_to_xy(-140, by_2)
    pen_up()
    if val > 0:
        set_pen_color_to(col)
        go_to_xy(-212, by_2)
        pen_down()
        go_to_xy(-212 + val * 0.72, by_2)
        pen_up()

@no_refresh
def draw_panel():
    global pb, prow, pcol, pxx, pyy
    go_to_xy(0, 20)
    switch_costume_to("panel")
    stamp()
    draw_text("BACKPACK", -42, 112)
    pb = 0
    for _ in range(8):
        prow = pb % 4
        pcol = math.floor(pb / 4)
        pxx = -180 + pcol * 190
        pyy = 76 - prow * 34
        go_to_xy(pxx, pyy)
        if pb == sel:
            switch_costume_to("slotsel")
        else:
            switch_costume_to("slot")
        stamp()
        if bag[pb] > 0:
            switch_costume_to(79 + bag[pb])
            set_size_to(80)
            stamp()
            set_size_to(100)
        draw_text(join(join(pb + 1, " "), iname[bag[pb]]), pxx + 24, pyy)
        pb += 1
    draw_text(idesc[bag[sel]], -174, -48)
    draw_text("DRAG ITEMS TO REARRANGE", -138, -70)

@no_refresh
def draw_text(t, x, y):
    global ci, ch
    set_size_to(100)
    ci = 0
    for _ in range(len(t)):
        ch = letter_of(ci + 1, t)
        if ch != " ":
            switch_costume_to(join("c", ch))
            go_to_xy(x + ci * 12, y)
            stamp()
        ci += 1

@no_refresh
def draw_big(t, x, y):
    global cj, chb
    cj = 0
    for _ in range(len(t)):
        chb = letter_of(cj + 1, t)
        if chb != " ":
            switch_costume_to(join("c", chb))
            set_size_to(250)
            go_to_xy(x + cj * 30, y)
            stamp()
        cj += 1
    set_size_to(100)
