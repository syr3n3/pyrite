# pyrite: sprite=Game
# Draws the manor, the darkness and the lantern light.
import math

@no_refresh
def render():
    global camx, camy, tx0, tx1, ty0, ty1, rjig, ry, rx, ri, ro, wv, bv, dk, gday, lp1, edx, edy, so1, sox, soy
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    camx = round(px)
    camy = round(py)
    if camshake > 0:
        camx += pick_random(0 - camshake, camshake)
        camy += pick_random(0 - camshake, camshake)
    tx0 = math.floor((camx - 240) / 32)
    tx1 = math.floor((camx + 240) / 32)
    ty0 = math.floor((camy - 180) / 32)
    ty1 = math.floor((camy + 196) / 32)
    if tx0 < 0:
        tx0 = 0
    if ty0 < 0:
        ty0 = 0
    if tx1 > W - 1:
        tx1 = W - 1
    if ty1 > H - 1:
        ty1 = H - 1
    if vis_dirty == 1 or math.floor(px / 32) != vptx or math.floor((py + 4) / 32) != vpty:
        compute_vis()
    rjig += 1
    ry = ty0
    for _ in range(ty1 + 1 - ty0):
        rx = tx0
        for _ in range(tx1 + 1 - tx0):
            ri = ry * W + rx
            if vis[ri] >= vis_id:
                switch_costume_to("big")
                go_to_xy(rx * 32 + 16 - camx, camy - ry * 32 - 16)
                switch_costume_to(tiles[ri])
                stamp()
                ro = obj[ri]
                if act == 1:
                    if ptr[ri] > 0:
                        if ptr[ri] == 2:
                            switch_costume_to("wportrait0")
                        elif ptr[ri] == 3:
                            switch_costume_to("wportraitE")
                        elif px < rx * 32 + 16:
                            if ri == pa_i:
                                switch_costume_to("wportraitLh")
                            else:
                                switch_costume_to("wportraitL")
                        elif ri == pa_i:
                            switch_costume_to("wportraitRh")
                        else:
                            switch_costume_to("wportraitR")
                        stamp()
                    if creak[ri] == 1:
                        switch_costume_to("creak")
                        stamp()
                    if mimic[ri] == 1 and math.floor(rjig / 4) % 22 < 3:
                        switch_costume_to("big")
                        go_to_xy(rx * 32 + 16 - camx + rjig % 2 * 2 - 1, camy - ry * 32 - 16)
                if ro > 0:
                    switch_costume_to(ro)
                    stamp()
                    if loot[ri] == -1:
                        switch_costume_to("searched")
                        stamp()
                elif loot[ri] > 0:
                    switch_costume_to(79 + loot[ri])
                    set_size_to(70)
                    stamp()
                    set_size_to(100)
            rx += 1
        ry += 1
    point_in_direction(90)
    if act == 2:
        vis_at(wx, wy)
        wv = vv
        switch_costume_to("big")
        go_to_xy(wx - camx, camy - wy + 4)
        if wdead == 1:
            switch_costume_to("wolf_sleep")
        elif ws == 1 or ws == 7:
            switch_costume_to("wolf_sleep")
        elif ws == 6:
            switch_costume_to(116 + wdir * 2 + math.floor(wanim / 5) % 2)
        else:
            switch_costume_to(116 + wdir * 2 + math.floor(wanim / 8) % 2)
        if wdead == 0 and wv == 1:
            stamp()
        vis_at(meat_x, meat_y)
        if meat_on == 1 and vv == 1:
            switch_costume_to("big")
            go_to_xy(meat_x - camx, camy - meat_y)
            switch_costume_to(79 + 17)
            stamp()
        vis_at(sheep_x, sheep_y)
        if sheep_on != 2 and vv == 1:
            switch_costume_to("big")
            go_to_xy(sheep_x - camx, camy - sheep_y + 4)
            if sheep_on == 1:
                switch_costume_to(141 + math.floor(wanim / 10) % 2)
            else:
                switch_costume_to("sheep0")
            stamp()
            if sheep_on == 1:
                set_pen_size_to(2)
                set_pen_color_to("#8a5a2a")
                go_to_xy(sheep_x - camx + 8, camy - sheep_y + 4)
                pen_down()
                go_to_xy(px - camx, camy - py - 8)
                pen_up()
    vis_at(bx, by)
    bv = vv
    if (act == 1 or tut_on == 1) and bv == 1 and vdead == 0 and bmode != 7 and bmode != 2 and not (bmode == 5 and bab > 13):
        switch_costume_to("big")
        go_to_xy(bx - camx, camy - by + 4)
        if bmode == 1 or bmode == 6:
            switch_costume_to(248 + math.floor(banim / 4) % 2)
        elif bmode == 8:
            if bab > 22:
                switch_costume_to("butler_down")
            else:
                switch_costume_to("butler_rise")
        elif bmode == 4:
            switch_costume_to(106 + math.floor(bab / 3) % 4 * 2)
        else:
            switch_costume_to(106 + bdir * 2 + math.floor(banim / 10) % 2)
        stamp()
    go_to_xy(px - camx, camy - py - 4)
    set_effect_to("ghost", pghost)
    if anim > 0:
        switch_costume_to(98 + pdir * 2 + math.floor(anim / 8) % 2)
    else:
        switch_costume_to(98 + pdir * 2)
    stamp()
    clear_graphic_effects()
    go_to_xy(0, 0)
    if in_chamber == 1:
        dk = 1
    if act == 2:
        if light == 1:
            switch_costume_to(149 + ldir)
        else:
            switch_costume_to("m_day")
        stamp()
        dk = -1
    if dk < 1 and dk >= 0:
        switch_costume_to("m_day")
        gday = dk * 100
        if light == 1 and gday < 35:
            gday = 35
        set_effect_to("ghost", gday)
        stamp()
    if dk > 0:
        if light == 1:
            switch_costume_to(149 + ldir)
        else:
            switch_costume_to("m_night")
        set_effect_to("ghost", (1 - dk) * 100)
        stamp()
    clear_graphic_effects()
    if in_chamber == 1:
        glow_at(cand1)
        glow_at(cand2)
    if act == 2:
        lp1 = 0
        for _ in range(len(lamps)):
            glow_at(lamps[lp1])
            lp1 += 1
        if wdead == 0 and wv == 1:
            if ws == 1:
                switch_costume_to("big")
                go_to_xy(wx - px + 10, py - wy + 22 + math.sin(wanim * 4) * 4)
                switch_costume_to("zzz")
                stamp()
            elif ws != 2 and wdir != 0:
                switch_costume_to("big")
                go_to_xy(wx - px, py - wy + 4)
                if wdir == 2:
                    switch_costume_to("weyes2")
                elif wdir == 1:
                    switch_costume_to("weye1")
                else:
                    switch_costume_to("weye1l")
                stamp()
    edx = bx - px
    edy = by - py
    if (bmode == 4 or bmode == 5) and bv == 1:
        if abs(edx) < 250 and abs(edy) < 190:
            switch_costume_to("big")
            go_to_xy(edx, 8 - edy)
            switch_costume_to(250 + math.floor(bab / 4) % 2)
            set_size_to(170)
            if bmode == 5:
                set_size_to(170 + bab * 5)
            stamp()
            set_size_to(100)
    if act == 1 and pl_i >= 0:
        if pl_t > 0 and ptr[pl_i] == 1 and vis[pl_i] >= vis_id:
            set_pen_size_to(4)
            set_pen_color_to("#1a0808")
            go_to_xy(pl_i % W * 32 - camx, camy - math.floor(pl_i / W) * 32 + 4)
            pen_down()
            go_to_xy(pl_i % W * 32 + 32 - camx, camy - math.floor(pl_i / W) * 32 + 4)
            pen_up()
            set_pen_color_to("#ffe58a")
            go_to_xy(pl_i % W * 32 - camx, camy - math.floor(pl_i / W) * 32 + 4)
            pen_down()
            go_to_xy(pl_i % W * 32 + pl_t / 300 * 32 - camx, camy - math.floor(pl_i / W) * 32 + 4)
            pen_up()
    if act == 1 and cheat_secret == 1:
        set_pen_size_to(2)
        set_pen_color_to("#ffd24a")
        so1 = 0
        for _ in range(len(secx)):
            sox = secx[so1] * 32 - camx
            soy = camy - secy[so1] * 32
            go_to_xy(sox - 32, soy + 32)
            pen_down()
            go_to_xy(sox + 128, soy + 32)
            go_to_xy(sox + 128, soy - 128)
            go_to_xy(sox - 32, soy - 128)
            go_to_xy(sox - 32, soy + 32)
            pen_up()
            so1 += 1
    if act == 1 and wa_on == 1:
        vis_at(wa_x, wa_y)
        if vv == 1:
            jr_unlock(1)
            switch_costume_to("big")
            go_to_xy(wa_x - camx, camy - wa_y + 20)
            if wa_st == 1:
                if wa_face < 0:
                    switch_costume_to(130 + math.floor(rjig / 4) % 2)
                else:
                    switch_costume_to(128 + math.floor(rjig / 4) % 2)
            elif wa_s > 20:
                switch_costume_to("watcher_s")
            else:
                switch_costume_to("watcher")
            if wa_st == 1:
                set_effect_to("ghost", 0)
            else:
                set_effect_to("ghost", 55 - wa_s * 1.5 + pick_random(0, 10))
            stamp()
            clear_graphic_effects()
    if garlic > 0:
        go_to_xy(0, -4)
        switch_costume_to("aura")
        set_effect_to("ghost", 12 + math.sin(clock_m * 30) * 12)
        stamp()
        clear_graphic_effects()
    if act == 1 and bv == 1 and vdead == 0 and night_now == 1 and bmode != 8 and bmode != 2 and bmode != 3 and bmode != 4 and bmode != 5 and bmode != 7:
        if abs(edx) < 230 and abs(edy) < 170:
            switch_costume_to("big")
            go_to_xy(edx, 4 - edy)
            switch_costume_to("eyes")
            stamp()
    if bt == 1:
        go_to_xy(0, 0)
        switch_costume_to("redflash")
        set_effect_to("ghost", 82 + math.sin(clock_m * 40) * 8)
        stamp()
        clear_graphic_effects()
    if hurt > 60:
        go_to_xy(0, 0)
        switch_costume_to("redflash")
        set_effect_to("ghost", 100 - (hurt - 60) * 2)
        stamp()
        clear_graphic_effects()
    if cutscene == 0:
        if waypoint == 1:
            draw_waypoint()
        draw_hud()
        if mobile == 0 and panel == 0 and held == 0:
            draw_reach()
        if mobile == 0 or held > 0:
            draw_cursor()

@no_refresh
def glow_at(gi):
    global gdx, gdy
    gdx = gi % W * 32 + 16 - px
    gdy = py - (math.floor(gi / W) * 32 + 16)
    if abs(gdx) < 300 and abs(gdy) < 240 and vis[gi] >= vis_id:
        switch_costume_to("big")
        go_to_xy(gdx, gdy - 4)
        switch_costume_to("candleglow")
        set_size_to(140)
        set_effect_to("ghost", pick_random(20, 40))
        stamp()
        clear_graphic_effects()
        set_size_to(100)

@no_refresh
def draw_cursor():
    global cmx_2, cmy
    cmx_2 = mouse_x()
    cmy = mouse_y()
    set_size_to(100)
    if held > 0:
        switch_costume_to("big")
        go_to_xy(cmx_2, cmy)
        switch_costume_to(79 + held)
        stamp()
    switch_costume_to("big")
    go_to_xy(cmx_2 + 12, cmy - 12)
    if held > 0:
        switch_costume_to("cursor_grab")
    else:
        switch_costume_to("cursor")
    stamp()
