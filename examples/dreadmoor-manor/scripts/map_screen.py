# pyrite: sprite=Game
# The hand-drawn map and the journal.
import math

# The journal: page 1 is your map, then a page for every creature you've met
def map_screen():
    global mopen, mredraw, mwas, jk, jpage, jkn
    return_held()
    wait_until(not key_pressed("m") and not mouse_down())
    start_sound("search")
    mopen = 1
    mredraw = 1
    mwas = 0
    jk = 1
    jpage = 0
    while mopen == 1:
        if mredraw == 1:
            if jpage == 0:
                draw_map()
            else:
                draw_entry(jpage - 1)
            draw_book_nav()
            mredraw = 0
        jkn = 0
        if key_pressed("m") or key_pressed("q"):
            jkn = 9
        elif key_pressed("d") or key_pressed("right arrow"):
            jkn = 1
        elif key_pressed("a") or key_pressed("left arrow"):
            jkn = -1
        if jkn != jk:
            jk = jkn
            if jkn == 9:
                mopen = 0
            elif jkn != 0:
                turn_page(jkn)
        if mouse_down():
            if mwas == 0:
                if mouse_y() > 146 and mouse_x() > 130:
                    mopen = 0
                elif mouse_y() < -146 and mouse_x() < -120:
                    turn_page(-1)
                elif mouse_y() < -146 and mouse_x() > 110:
                    turn_page(1)
                elif jpage == 0:
                    map_click()
            mwas = 1
        else:
            mwas = 0
    wait_until(not key_pressed("m") and not key_pressed("q") and not mouse_down())
    start_sound("search")

@no_refresh
def turn_page(tdir):
    global jpage, mredraw
    jpage += tdir
    if jpage < 0:
        jpage = 0
    if jpage > 7:
        jpage = 7
    mredraw = 1
    start_sound("search")

@no_refresh
def draw_book_nav():
    draw_hand("X CLOSE", 168, 156)
    if jpage > 0:
        draw_hand("< BACK", -218, -158)
    if jpage < 7:
        draw_hand("NEXT >", 158, -158)
    draw_hand(join(join("PAGE ", jpage + 1), " OF 8"), -50, -158)

@no_refresh
def draw_entry(je):
    global jl
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, 0)
    switch_costume_to("book_bg")
    stamp()
    if jr_seen[je] == 0:
        draw_hand("???", -150, 120)
        draw_hand("YOU HAVEN'T MET", 22, 60)
        draw_hand("THIS ONE YET.", 22, 40)
        draw_hand("PRAY YOU NEVER DO.", 22, 10)
    else:
        draw_hand(jr_title[je], -214, 140)
        if je == 4:
            switch_costume_to("big")
            go_to_xy(-118, 30)
            switch_costume_to("floor0")
            set_size_to(420)
            stamp()
        switch_costume_to("big")
        go_to_xy(-118, 30)
        switch_costume_to(jr_pic[je])
        set_size_to(jr_psz[je])
        stamp()
        set_size_to(100)
        draw_hand("NOTES:", 22, 140)
        jl = 0
        for _ in range(10):
            draw_hand(jr_lines[je * 10 + jl], 22, 116 - jl * 22)
            jl += 1

# The map zooms to fit what you've drawn so far, so a fresh map isn't a speck
@no_refresh
def map_geom():
    global bx0, by0, bx1, by1, ptx5, pty5, ms, mx0, my0
    bx0 = mbx0
    by0 = mby0
    bx1 = mbx1
    by1 = mby1
    ptx5 = math.floor(px / 32)
    pty5 = math.floor((py + 4) / 32)
    if ptx5 < bx0:
        bx0 = ptx5
    if ptx5 > bx1:
        bx1 = ptx5
    if pty5 < by0:
        by0 = pty5
    if pty5 > by1:
        by1 = pty5
    bx0 -= 3
    by0 -= 3
    bx1 += 4
    by1 += 4
    ms = 340 / (bx1 - bx0)
    if 250 / (by1 - by0) < ms:
        ms = 250 / (by1 - by0)
    if ms > 10:
        ms = 10
    if ms < 4:
        ms = 4
    mx0 = -62 - (bx0 + bx1) / 2 * ms
    my0 = 7 + (by0 + by1) / 2 * ms

@no_refresh
def map_click():
    global mcx, mcy, mc1, mk_sel, mredraw, mtx, mty, mnear, mc2
    mcx = mouse_x()
    mcy = mouse_y()
    if mcx > 116:
        mc1 = 0
        for _ in range(9):
            if abs(mcy - (112 - mc1 * 21)) < 10:
                mk_sel = mc1
                mredraw = 1
                start_sound("fight_tick")
            mc1 += 1
        mcy = mcy
    else:
        map_geom()
        mtx = (mcx - mx0) / ms
        mty = (my0 - mcy) / ms
        if mtx >= 0 and mty >= 0 and mtx < map_w and mty < map_h:
            mnear = -1
            mc2 = 0
            for _ in range(len(mk_t)):
                if mk_t[mc2] >= 0 and abs(mk_x[mc2] - mtx) * ms < 9 and abs(mk_y[mc2] - mty) * ms < 9:
                    mnear = mc2
                mc2 += 1
            if mnear >= 0:
                mk_t[mnear] = -1
                start_sound("search")
            elif mk_sel < 8:
                mk_x.append(mtx)
                mk_y.append(mty)
                mk_t.append(mk_sel)
                start_sound("light_click")
            mredraw = 1

# Wobbly ink line, so the map looks drawn by hand
@no_refresh
def ink_line(ax_2, ay_2, bx_2, by_2, seed_2):
    global j1, j2
    j1 = ((seed_2 * 7 + 3) % 5 - 2) * 0.35
    j2 = ((seed_2 * 11 + 1) % 5 - 2) * 0.35
    go_to_xy(ax_2 + j1, ay_2 - j2)
    pen_down()
    go_to_xy((ax_2 + bx_2) / 2 + j2 * 0.5, (ay_2 + by_2) / 2 + j1 * 0.5)
    go_to_xy(bx_2 - j2, by_2 + j1)
    pen_up()

@no_refresh
def map_opq(oi):
    global mo, mt
    mo = 0
    mt = tiles[oi]
    if mt < 15 or mt >= 26 and mt <= 30 or obj[oi] == 65:
        mo = 1

@no_refresh
def draw_map():
    global my1, mrow, mx1, my2, mrow2, mx2, mi2, ml, mt2, mtt, rl1, rly, rlx, rli, rlt, hcx, hcy, hci2, mm1, mkx, mky, mm2, wpx, wpy, sm1
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    switch_costume_to("big")
    go_to_xy(0, 0)
    switch_costume_to("book_bg")
    stamp()
    map_geom()
    if act == 1:
        draw_hand("THE MANOR", -224, 156)
    elif act == 2:
        draw_hand("THE COURTYARD", -224, 156)
    else:
        draw_hand("PRACTICE MAP", -224, 156)
    set_pen_color_to("#c9ad78")
    set_pen_size_to(ms + 1)
    my1 = mby0
    for _ in range(mby1 + 1 - mby0):
        mrow = my1 * W
        mx1 = mbx0
        for _ in range(mbx1 + 1 - mbx0):
            if mapped[mrow + mx1] == 2:
                go_to_xy(mx0 + mx1 * ms + ms / 2, my0 - my1 * ms - ms / 2)
                pen_down()
                pen_up()
            mx1 += 1
        my1 += 1
    set_pen_color_to("#3a2616")
    set_pen_size_to(1.6)
    my2 = mby0
    for _ in range(mby1 + 1 - mby0):
        mrow2 = my2 * W
        mx2 = mbx0
        for _ in range(mbx1 + 1 - mbx0):
            mi2 = mrow2 + mx2
            if mapped[mi2] == 2:
                ml = mx0 + mx2 * ms
                mt2 = my0 - my2 * ms
                if mapped[mi2 - W] == 3:
                    ink_line(ml - 0.5, mt2, ml + ms + 0.5, mt2, mi2)
                if mapped[mi2 + W] == 3:
                    ink_line(ml - 0.5, mt2 - ms, ml + ms + 0.5, mt2 - ms, mi2 + 3)
                if mapped[mi2 - 1] == 3:
                    ink_line(ml, mt2 + 0.5, ml, mt2 - ms - 0.5, mi2 + 5)
                if mapped[mi2 + 1] == 3:
                    ink_line(ml + ms, mt2 + 0.5, ml + ms, mt2 - ms - 0.5, mi2 + 7)
            elif mapped[mi2] == 3:
                mtt = tiles[mi2]
                if mtt >= 26 and mtt <= 30:
                    set_pen_size_to(ms)
                    go_to_xy(mx0 + mx2 * ms + ms / 2, my0 - my2 * ms - ms / 2)
                    pen_down()
                    pen_up()
                    set_pen_size_to(1.6)
            mx2 += 1
        my2 += 1
    if act == 1:
        rl1 = 0
        for _ in range(RW * RH):
            if rlab[rl1] == 1:
                set_pen_color_to("#5a4028")
                set_pen_size_to(ms * 0.7)
                rly = 0
                for _ in range(rhh[rl1]):
                    rlx = 0
                    for _ in range(rww[rl1]):
                        rli = (roy[rl1] + rly) * W + rox[rl1] + rlx
                        if obj[rli] > 0 and roomid[rli] == rl1:
                            go_to_xy(mx0 + (rox[rl1] + rlx) * ms + ms / 2, my0 - (roy[rl1] + rly) * ms - ms / 2)
                            pen_down()
                            pen_up()
                        rlx += 1
                    rly += 1
                rlt = rlabel[rtype[rl1]]
                set_size_to(70)
                hcx = mx0 + (rox[rl1] + rww[rl1] / 2) * ms - len(rlt) * 3.1
                hcy = my0 - (roy[rl1] + rhh[rl1] / 2) * ms
                hci2 = 0
                for _ in range(len(rlt)):
                    switch_costume_to(join("h", letter_of(hci2 + 1, rlt)))
                    go_to_xy(hcx + hci2 * 6.3, hcy + (hci2 * 5 % 3 - 1) * 0.5)
                    stamp()
                    hci2 += 1
                set_size_to(100)
            rl1 += 1
    mm1 = 0
    for _ in range(len(mk_t)):
        if mk_t[mm1] >= 0:
            mkx = mx0 + mk_x[mm1] * ms
            mky = my0 - mk_y[mm1] * ms
            set_pen_color_to("#7a1010")
            set_pen_size_to(2)
            ink_line(mkx - 3, mky + 3, mkx + 3, mky - 3, mm1)
            ink_line(mkx - 3, mky - 3, mkx + 3, mky + 3, mm1 + 2)
            draw_hand(mk_names[mk_t[mm1]], mkx + 8, mky)
        mm1 += 1
    set_pen_color_to("#b01818")
    set_pen_size_to(6)
    go_to_xy(mx0 + px / 32 * ms, my0 - (py + 4) / 32 * ms)
    pen_down()
    pen_up()
    draw_hand("MARK:", 126, 136)
    mm2 = 0
    for _ in range(9):
        if mm2 < 8:
            draw_hand(mk_names[float(mm2)], 132, 112 - float(mm2) * 21)
        else:
            draw_hand("RUB OUT", 132, 112 - float(mm2) * 21)
        if mk_sel == mm2:
            set_pen_color_to("#a01818")
            set_pen_size_to(2)
            ink_line(128, 103 - float(mm2) * 21, 214, 104 - float(mm2) * 21, mm2)
        mm2 = float(mm2) + 1
    draw_hand("TAP THE MAP", 122, -92)
    draw_hand("TO MARK IT.", 122, -106)
    draw_hand("TAP A MARK", 122, -122)
    draw_hand("TO RUB OUT.", 122, -136)
    if waypoint == 1:
        objective()
        if tgt >= 0:
            wpx = mx0 + tgt % W * ms + ms / 2
            wpy = my0 - math.floor(tgt / W) * ms - ms / 2
            set_pen_color_to("#d0242b")
            set_pen_size_to(3)
            ink_line(wpx - 5, wpy + 5, wpx + 5, wpy - 5, 1)
            ink_line(wpx - 5, wpy - 5, wpx + 5, wpy + 5, 2)
            draw_hand(tname, wpx + 9, wpy)
    if cheat_secret == 1 and act == 1:
        set_pen_color_to("#c9a24a")
        set_pen_size_to(2)
        sm1 = 0
        for _ in range(len(secx)):
            ink_line(mx0 + (secx[sm1] - 1) * ms, my0 - (secy[sm1] - 1) * ms, mx0 + (secx[sm1] + 4) * ms, my0 - (secy[sm1] - 1) * ms, sm1)
            ink_line(mx0 + (secx[sm1] + 4) * ms, my0 - (secy[sm1] - 1) * ms, mx0 + (secx[sm1] + 4) * ms, my0 - (secy[sm1] + 4) * ms, sm1)
            ink_line(mx0 + (secx[sm1] + 4) * ms, my0 - (secy[sm1] + 4) * ms, mx0 + (secx[sm1] - 1) * ms, my0 - (secy[sm1] + 4) * ms, sm1)
            ink_line(mx0 + (secx[sm1] - 1) * ms, my0 - (secy[sm1] + 4) * ms, mx0 + (secx[sm1] - 1) * ms, my0 - (secy[sm1] - 1) * ms, sm1)
            sm1 += 1

@no_refresh
def draw_hand(t, x, y):
    global hci, hch
    set_size_to(100)
    hci = 0
    for _ in range(len(t)):
        hch = letter_of(hci + 1, t)
        if hch != " ":
            switch_costume_to(join("h", hch))
            go_to_xy(x + hci * 9, y + (hci * 5 % 3 - 1) * 0.7)
            stamp()
        hci += 1
