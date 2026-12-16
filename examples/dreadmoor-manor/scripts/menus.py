# pyrite: sprite=Game
# The title screen, the menu and the difficulty.
import math

def title_screen():
    global on_title, blink
    switch_backdrop_to("title")
    on_title = 1
    broadcast("title music")
    wait_until(not key_pressed("space") and not mouse_down())
    blink = 0
    while not (key_pressed("space") or mouse_down()):
        erase_all()
        blink += 1
        if math.floor(blink / 15) % 2 == 0:
            draw_text("PRESS SPACE OR TAP TO ENTER", -156, -40)
        draw_text("SURVIVE THE NIGHT. END HIM BY DAY.", -198, -76)
        draw_text("WASD MOVE  E SEARCH  F LIGHT", -162, -112)
        draw_text("R USE  1-8 / MOUSE  Q BAG  X DROP", -192, -130)
        draw_cursor()
    pick_difficulty()
    on_title = 0
    stop_all_sounds()
    erase_all()

def pick_difficulty():
    global menu_pick, guide_req, mkey, chosen, mclick, mwas, hov, hov_prev, diff, mobile, mouse_aim, fo
    wait_until(not key_pressed("space"))
    wait_until(not mouse_down())
    menu_pick = 0
    guide_req = 0
    load_board()
    mkey = 0
    chosen = 0
    mclick = 0
    mwas = 0
    hov = -1
    hov_prev = -1
    while chosen == 0:
        mclick = 0
        if mouse_down():
            if mwas == 0:
                mclick = 1
            mwas = 1
        else:
            mwas = 0
        draw_menu()
        if hov != hov_prev and hov >= 0:
            start_sound("fight_tick")
        hov_prev = hov
        if key_pressed("w") or key_pressed("up arrow"):
            if mkey == 0:
                diff = (diff + 3) % 4
                start_sound("fight_tick")
            mkey = 1
        elif key_pressed("s") or key_pressed("down arrow"):
            if mkey == 0:
                diff = (diff + 1) % 4
                start_sound("fight_tick")
            mkey = 1
        elif key_pressed("m"):
            if mkey == 0:
                mobile = 1 - mobile
                mouse_aim = 1 - mobile
                start_sound("light_click")
            mkey = 1
        else:
            mkey = 0
        if key_pressed("space") or key_pressed("enter"):
            chosen = 1
        if key_pressed("t"):
            menu_pick = 1
            chosen = 1
        if key_pressed("g"):
            guide_req = 1
        if guide_req == 1:
            guide_req = 0
            guide_screen()
            mwas = 1
    start_sound("night_bell")
    fo = 0
    for _ in range(12):
        draw_menu()
        switch_costume_to("big")
        go_to_xy(0, 0)
        switch_costume_to("void")
        set_size_to(1600)
        set_effect_to("ghost", 100 - fo * 8)
        stamp()
        clear_graphic_effects()
        set_size_to(100)
        fo += 1

@no_refresh
def menu_button(bt_2, bxc, byc, state):
    switch_costume_to("big")
    go_to_xy(bxc, byc)
    if state == 2:
        switch_costume_to("btn_sel")
    elif state == 1:
        switch_costume_to("btn_hover")
    else:
        switch_costume_to("btn")
    stamp()
    draw_text(bt_2, bxc - len(bt_2) * 6 + 6, byc)

@no_refresh
def draw_menu():
    global hov, dv, dy, over, diff, chosen, ont2, over2, mobile, mouse_aim, sb, sbx, sbt, overs, menu_pick, guide_req
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, 0)
    switch_costume_to("menu_bg")
    stamp()
    draw_text("CHOOSE YOUR FATE", -90, 110)
    hov = -1
    dv = 0
    for _ in range(4):
        dy = 84 - dv * 26
        over = 0
        if abs(mouse_y() - dy) < 12 and abs(mouse_x()) < 110:
            over = 1
            hov = dv
            if mclick == 1:
                diff = dv
                chosen = 1
        if dv == diff:
            menu_button(dname[dv], 0, dy, 2)
        else:
            menu_button(dname[dv], 0, dy, over)
        dv += 1
    draw_text(dhint[diff], 0 - len(dhint[diff]) * 6 + 6, -18)
    draw_board(-40)
    ont2 = "CONTROLS: PC"
    if mobile == 1:
        ont2 = "CONTROLS: MOBILE"
    over2 = 0
    if abs(mouse_y() + 166) < 12 and abs(mouse_x()) < 110:
        over2 = 1
        hov = 9
        if mclick == 1:
            mobile = 1 - mobile
            mouse_aim = 1 - mobile
            start_sound("light_click")
    menu_button(ont2, 0, -166, over2)
    sb = 0
    for _ in range(2):
        sbx = -170
        sbt = "TUTORIAL"
        if sb == 1:
            sbx = 170
            sbt = "GUIDE"
        overs = 0
        if abs(mouse_y() + 166) < 12 and abs(mouse_x() - sbx) < 52:
            overs = 1
            hov = 10 + sb
            if mclick == 1:
                if sb == 0:
                    menu_pick = 1
                    chosen = 1
                else:
                    guide_req = 1
        switch_costume_to("big")
        go_to_xy(sbx, -166)
        if overs == 1:
            switch_costume_to("btns_hover")
        else:
            switch_costume_to("btns")
        stamp()
        draw_text(sbt, sbx - len(sbt) * 6 + 6, -166)
        sb += 1
    draw_cursor()

# One cloud variable holds the top 5: "1" + for each entry: score (5 digits),
# Name length (2 digits), then 2 digits per letter (10-47 = A-Z 0-9: _).
@no_refresh
def substr(ss, sp, sn):
    global sub_r, u1
    sub_r = ""
    u1 = 0
    for _ in range(sn):
        sub_r = join(sub_r, letter_of(sp + u1 + 1, ss))
        u1 += 1

@no_refresh
def pad(pv, pw):
    global padr, u2
    padr = pv
    u2 = 0
    for _ in range(pw):
        if len(padr) < pw:
            padr = join(0, padr)
        u2 += 1
