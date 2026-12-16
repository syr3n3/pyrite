# pyrite: sprite=Game
# The guide that can be opened during the game.

def guide_screen():
    global gpage, gopen, gk, gm, gstep
    wait_until(not mouse_down() and not key_pressed("g"))
    gpage = 0
    gopen = 1
    gk = 1
    gm = 1
    while gopen == 1:
        draw_guide()
        gstep = 0
        if key_pressed("d") or key_pressed("right arrow"):
            gstep = 1
        elif key_pressed("a") or key_pressed("left arrow"):
            gstep = -1
        elif key_pressed("q") or key_pressed("g") or key_pressed("space"):
            gstep = 9
        if gstep == 0:
            gk = 0
        elif gk == 0:
            gk = 1
            gnav(gstep)
        if mouse_down():
            if gm == 0:
                gm = 1
                if abs(mouse_y() + 166) < 12 and abs(mouse_x()) < 110:
                    gnav(9)
                elif mouse_x() > 60 and mouse_y() < -120:
                    gnav(1)
                elif mouse_x() < -60 and mouse_y() < -120:
                    gnav(-1)
        else:
            gm = 0
    wait_until(not mouse_down() and not key_pressed("space"))

@no_refresh
def gnav(gs):
    global gopen, gpage
    if gs == 9:
        gopen = 0
    else:
        gpage += gs
        if gpage < 0:
            gpage = 0
        if gpage > 7:
            gpage = 7
        start_sound("fight_tick")

@no_refresh
def draw_guide():
    global gt, gl
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, 0)
    switch_costume_to("menu_bg")
    stamp()
    gt = guide_title[gpage]
    draw_text(gt, 0 - len(gt) * 6 + 6, 110)
    gl = 0
    for _ in range(12):
        draw_text(guide_lines[gpage * 12 + gl], -146, 84 - gl * 18)
        gl += 1
    if gpage > 0:
        draw_text("< A", -146, -136)
    if gpage < 7:
        draw_text("D >", 114, -136)
    draw_text(join(gpage + 1, "/8"), -18, -136)
    menu_button("BACK", 0, -166, 0)
    draw_cursor()
