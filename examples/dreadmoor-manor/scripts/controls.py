# pyrite: sprite=Game
# One frame of play, the keys, the mouse, touch screens and walking.
import math

def play():
    global playing, won, fnow, fight_now, hp, keypad_now, map_now, pit_now, boss_now, ws, wtimer, noise, hurt, go_act2, cheat_open
    playing = 1
    won = 0
    broadcast("ambience")
    while playing == 1:
        controls()
        update_world()
        if fight_now > 0:
            fnow = fight_now
            fight_now = 0
            if cheat_oneshot == 1:
                hp = 0
                playing = 0
            elif fnow == 2:
                garlic_bite()
            elif fnow == 3:
                cross_repel()
            else:
                fight()
        if keypad_now == 1:
            keypad_now = 0
            keypad()
        if map_now == 1:
            map_now = 0
            map_screen()
        if pit_now >= 0:
            pit_fall(pit_now)
            pit_now = -1
            if hp <= 0:
                playing = 0
        if boss_now == 1:
            boss_now = 0
            vamp_boss()
            if hp <= 0:
                playing = 0
        if boss_now == 2:
            boss_now = 0
            sneak_game()
            if res == 1:
                wolf_boss()
            else:
                ws = 3
                wtimer = 70
                noise = 0
                hurt = 30
                start_sound("wolf_roar")
                say_msg("HE WAKES! RUN!")
                bfs_from_player()
            if hp <= 0:
                playing = 0
        if go_act2 == 1:
            go_act2 = 0
            act2_intro()
            broadcast("ambience")
        if cheat_open == 1:
            cheat_open = 0
            cheat_menu()
        render()

@no_refresh
def controls():
    global dbase, mvx, mvy, jkx, jky, jlen, moving, sneaking, spd, pdir, ldir, anim, sel, ek, fk, rk, panel, qk, xk, map_now, mapk, cheats_ok, cheat_open, ck, amx, amy, aang
    dbase = -1
    mvx = 0
    mvy = 0
    if key_pressed("w") or key_pressed("up arrow"):
        mvy = -1
    if key_pressed("s") or key_pressed("down arrow"):
        mvy = 1
    if key_pressed("a") or key_pressed("left arrow"):
        mvx = -1
    if key_pressed("d") or key_pressed("right arrow"):
        mvx = 1
    jkx = 0
    jky = 0
    if mobile == 1:
        mobile_touch()
        if towner == 1:
            jkx = mouse_x() + 180
            jky = mouse_y() + 50
            jlen = math.sqrt(jkx * jkx + jky * jky)
            if jlen > 10:
                if jkx > jlen * 0.38:
                    mvx = 1
                elif jkx < 0 - jlen * 0.38:
                    mvx = -1
                if jky > jlen * 0.38:
                    mvy = -1
                elif jky < 0 - jlen * 0.38:
                    mvy = 1
            if jlen > 34:
                jkx = jkx * 34 / jlen
                jky = jky * 34 / jlen
    moving = 0
    sneaking = sneak_tog
    if key_pressed("z"):
        sneaking = 1
    if mvx != 0 or mvy != 0:
        moving = 1
        spd = 2.4
        if mvx != 0 and mvy != 0:
            spd = 1.75
        if sneaking == 1:
            spd = spd * 0.45
        if cheat_fast == 1:
            spd = spd * 1.8
        try_move(mvx * spd, 0)
        try_move(0, mvy * spd)
        if mvy < 0:
            pdir = 0
        if mvy > 0:
            pdir = 2
        if mvx > 0:
            pdir = 1
        if mvx < 0:
            pdir = 3
        ldir = dirtab[(mvy + 1) * 3 + mvx + 1]
        anim += 1
        if anim % 16 == 1 and sneaking == 0:
            start_sound("footstep")
    else:
        anim = 0
    if key_pressed("1"):
        sel = 0
    if key_pressed("2"):
        sel = 1
    if key_pressed("3"):
        sel = 2
    if key_pressed("4"):
        sel = 3
    if key_pressed("5"):
        sel = 4
    if key_pressed("6"):
        sel = 5
    if key_pressed("7"):
        sel = 6
    if key_pressed("8"):
        sel = 7
    if key_pressed("e"):
        if ek == 0:
            interact()
        ek = 1
    else:
        ek = 0
    if key_pressed("f"):
        if fk == 0:
            toggle_light()
        fk = 1
    else:
        fk = 0
    if key_pressed("r"):
        if rk == 0:
            use_item()
        rk = 1
    else:
        rk = 0
    if key_pressed("q"):
        if qk == 0:
            panel = 1 - panel
            if panel == 0:
                return_held()
        qk = 1
    else:
        qk = 0
    if key_pressed("x"):
        if xk == 0:
            drop_item()
        xk = 1
    else:
        xk = 0
    if key_pressed("m"):
        if mapk == 0:
            map_now = 1
        mapk = 1
    else:
        mapk = 0
    if key_pressed("v") and key_pressed("a") and key_pressed("m") and key_pressed("p"):
        if ck == 0:
            if cheats_ok == 0:
                cheats_ok = 1
                say_msg("DEV MENU UNLOCKED - PRESS C")
            cheat_open = 1
        ck = 1
    elif key_pressed("c") and cheats_ok == 1:
        if ck == 0:
            cheat_open = 1
        ck = 1
    else:
        ck = 0
    if mouse_aim == 1:
        amx = mouse_x()
        amy = mouse_y() + 4
        if amy == 0:
            amy = 0.01
        aang = math.atan(amx / amy)
        if amy < 0:
            aang += 180
        ldir = round(aang / 45) % 8
        if ldir == 0:
            pdir = 0
        elif ldir <= 3:
            pdir = 1
        elif ldir == 4:
            pdir = 2
        else:
            pdir = 3
    if towner != 1 and towner != 2:
        handle_mouse()

@no_refresh
def mobile_touch():
    global towner, mb
    if mouse_down():
        if towner == 0:
            towner = 3
            if abs(mouse_x() + 180) < 70 and abs(mouse_y() + 50) < 70 and panel == 0:
                towner = 1
            mb = 0
            for _ in range(6):
                if towner == 3 and (panel == 0 or mb == 2):
                    if abs(mouse_x() - mb_x[mb]) < 25 and abs(mouse_y() - mb_y[mb]) < 25:
                        towner = 2
                        mobile_button(mb)
                mb += 1
    else:
        towner = 0

def mobile_button(mbn):
    global panel, sneak_tog, map_now
    if mbn == 0:
        interact()
    elif mbn == 1:
        use_item()
    elif mbn == 2:
        panel = 1 - panel
        if panel == 0:
            return_held()
    elif mbn == 3:
        sneak_tog = 1 - sneak_tog
        if sneak_tog == 1:
            say_msg("SNEAKING")
        else:
            say_msg("WALKING")
    elif mbn == 4:
        toggle_light()
    else:
        map_now = 1

@no_refresh
def draw_mobile():
    global mb2
    switch_costume_to("big")
    go_to_xy(-180, -50)
    switch_costume_to("joy_base")
    stamp()
    switch_costume_to("big")
    go_to_xy(-180 + jkx, -50 + jky)
    switch_costume_to("joy_knob")
    stamp()
    mb2 = 0
    for _ in range(6):
        if panel == 0 or mb2 == 2:
            switch_costume_to("big")
            go_to_xy(mb_x[mb2], mb_y[mb2])
            if mb2 == 3 and sneak_tog == 1:
                switch_costume_to("mbtn_on")
            elif towner == 2 and abs(mouse_x() - mb_x[mb2]) < 25 and abs(mouse_y() - mb_y[mb2]) < 25:
                switch_costume_to("mbtn_on")
            else:
                switch_costume_to("mbtn")
            stamp()
            draw_text(mb_l[mb2], mb_x[mb2], mb_y[mb2])
        mb2 += 1

@no_refresh
def handle_mouse():
    global mx, my, md, was_sel, sel, held, held_from
    mx = mouse_x()
    my = mouse_y()
    if mouse_down():
        if md == 0:
            md = 1
            slot_at(mx, my)
            was_sel = 0
            if hs >= 0 and hs == sel:
                was_sel = 1
            if hs >= 0:
                sel = hs
                if bag[hs] > 0:
                    held = bag[hs]
                    held_from = hs
                    bag[hs] = 0
            elif panel == 0:
                click_pickup(mx, my)
    elif md == 1:
        md = 0
        if held > 0:
            slot_at(mx, my)
            if hs >= 0:
                bag[held_from] = bag[hs]
                bag[hs] = held
                sel = hs
                if hs != held_from:
                    start_sound("pickup")
                elif was_sel == 1 and panel == 0:
                    held = 0
                    use_item()
            elif panel == 1 and abs(mx) < 200 and my > -90 and my < 130:
                bag[held_from] = held
            else:
                bag[held_from] = held
                sel = held_from
                drop_item()
            held = 0

# Show what the mouse can reach: gold box = click it, red box = too far
@no_refresh
def draw_reach():
    global rwi, rint, rcx2, rcy2
    if mouse_y() > -142:
        rwi = math.floor((camy - mouse_y()) / 32) * W + math.floor((mouse_x() + camx) / 32)
        if rwi >= 0 and rwi < W * H:
            if vis[rwi] >= vis_id:
                rint = 0
                if loot[rwi] > 0 and obj[rwi] == 0:
                    rint = 1
                elif obj[rwi] > 0 and obj[rwi] != 48 and obj[rwi] != 77:
                    rint = 1
                elif tiles[rwi] >= 26 and tiles[rwi] <= 30:
                    rint = 1
                elif tiles[rwi] == 14:
                    rint = 1
                if rint == 1:
                    rcx2 = rwi % W * 32 + 16 - camx
                    rcy2 = camy - math.floor(rwi / W) * 32 - 16
                    if abs(rwi % W * 32 + 16 - px) < 90 and abs(math.floor(rwi / W) * 32 + 16 - (py + 6)) < 90:
                        set_pen_color_to("#ffe58a")
                    else:
                        set_pen_color_to("#7a2a2a")
                    set_pen_size_to(2)
                    go_to_xy(rcx2 - 16, rcy2 + 16)
                    pen_down()
                    go_to_xy(rcx2 + 16, rcy2 + 16)
                    go_to_xy(rcx2 + 16, rcy2 - 16)
                    go_to_xy(rcx2 - 16, rcy2 - 16)
                    go_to_xy(rcx2 - 16, rcy2 + 16)
                    pen_up()

# Click something next to you: pick it up, search it, open it
@no_refresh
def click_pickup(cmx_3, cmy_3):
    global cwi, cnear, cit, done
    cwi = math.floor((camy - cmy_3) / 32) * W + math.floor((cmx_3 + camx) / 32)
    if cwi >= 0 and cwi < W * H and mouse_y() > -142:
        cnear = 0
        if abs(cwi % W * 32 + 16 - px) < 90 and abs(math.floor(cwi / W) * 32 + 16 - (py + 6)) < 90:
            cnear = 1
        if loot[cwi] > 0 and obj[cwi] == 0 and vis[cwi] >= vis_id:
            if cnear == 1:
                cit = loot[cwi]
                give(cit)
                if gave == 1:
                    loot[cwi] = 0
                else:
                    say_msg("YOUR BAG IS FULL")
            else:
                say_msg("TOO FAR AWAY TO REACH")
        elif cnear == 1 and vis[cwi] >= vis_id and (obj[cwi] > 0 or tiles[cwi] < 15 or tiles[cwi] >= 26):
            return_held()
            done = 0
            try_tile(cwi % W, math.floor(cwi / W))
            if done == 0 and act == 2:
                interact()
        elif cnear == 1 and act == 2:
            interact()

@no_refresh
def slot_at(sx_2, sy_2):
    global hs, m1, m2, sxp, syp
    hs = -1
    m1 = 0
    for _ in range(8):
        if abs(sx_2 - (-80 + m1 * 30)) < 15 and abs(sy_2 + 160) < 15:
            hs = m1
        m1 += 1
    if panel == 1:
        m2 = 0
        for _ in range(8):
            sxp = -180 + math.floor(m2 / 4) * 190
            syp = 76 - m2 % 4 * 34
            if sx_2 > sxp - 16 and sx_2 < sxp + 170 and abs(sy_2 - syp) < 16:
                hs = m2
            m2 += 1

@no_refresh
def return_held():
    global held, md
    if held > 0:
        bag[held_from] = held
        held = 0
    md = 0

@no_refresh
def try_move(dx, dy_2):
    global nx, ny, hit, px, py
    nx = px + dx
    ny = py + dy_2
    hit = 0
    solid_at(nx - 9, ny - 4)
    solid_at(nx + 9, ny - 4)
    solid_at(nx - 9, ny + 12)
    solid_at(nx + 9, ny + 12)
    if hit == 0 or cheat_noclip == 1 and nx > 40 and ny > 40 and nx < W * 32 - 40 and ny < H * 32 - 40:
        px = nx
        py = ny

@no_refresh
def solid_at(sx_2, sy_2):
    global si, st, so, hit
    si = math.floor(sy_2 / 32) * W + math.floor(sx_2 / 32)
    st = tiles[si]
    so = obj[si]
    if st < 15 or st >= 26 and st <= 30:
        hit = 1
    elif so > 0:
        if soli[so - 1] == 1:
            hit = 1
