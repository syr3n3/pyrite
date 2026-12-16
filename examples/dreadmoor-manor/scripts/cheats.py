# pyrite: sprite=Game
# The cheat menu.
import math

def cheat_menu():
    global panel, copen, ckey, cmw, md
    return_held()
    panel = 0
    copen = 1
    ckey = -1
    cmw = 1
    wait_until(not key_pressed("c"))
    while copen == 1:
        render()
        draw_cheats()
        cheat_input()
    wait_until(not mouse_down())
    md = 0

@no_refresh
def cheat_input():
    global kp, ck2, ckey, cmx, ctab, copen, cmw, cmy_2, ct1, ci1, cb1, cr1
    kp = 0
    ck2 = 0
    for _ in range(9):
        if key_pressed(ck2 + 1):
            kp = ck2 + 100
        ck2 += 1
    if key_pressed("left arrow"):
        kp = 1
    elif key_pressed("right arrow"):
        kp = 2
    elif key_pressed("c"):
        kp = 5
    if kp != ckey:
        ckey = kp
        if kp >= 100:
            cmx = 0
            if ctab == 1:
                give_cheat(kp - 99)
            else:
                cheat_do(ctab, kp - 100)
        elif kp == 1:
            ctab = (ctab + 4) % 5
            start_sound("fight_tick")
        elif kp == 2:
            ctab = (ctab + 1) % 5
            start_sound("fight_tick")
        elif kp == 5:
            copen = 0
            start_sound("light_click")
    if mouse_down():
        if cmw == 0:
            cmw = 1
            cmx = mouse_x()
            cmy_2 = mouse_y()
            if abs(cmy_2 - 116) < 9 and cmx > 90:
                copen = 0
                start_sound("light_click")
            elif abs(cmy_2 - 96) < 9:
                ct1 = 0
                for _ in range(5):
                    if abs(cmx - (-150 + ct1 * 76)) < 36:
                        ctab = ct1
                        start_sound("fight_tick")
                    ct1 += 1
            elif ctab == 1:
                ci1 = 0
                for _ in range(18):
                    if abs(cmx - (-150 + ci1 % 6 * 60)) < 24 and abs(cmy_2 - (64 - math.floor(ci1 / 6) * 34)) < 16:
                        give_cheat(ci1 + 1)
                    ci1 += 1
                if abs(cmy_2 + 56) < 9:
                    cb1 = 0
                    for _ in range(8):
                        bag[cb1] = 0
                        cb1 += 1
                    say_msg("BAG CLEARED")
            else:
                cr1 = 0
                for _ in range(crows[ctab]):
                    if abs(cmy_2 - (76 - cr1 * 16)) < 8 and abs(cmx) < 192:
                        cheat_do(ctab, cr1)
                    cr1 += 1
    else:
        cmw = 0

@no_refresh
def give_cheat(gci):
    global cheated
    cheated = 1
    give(gci)
    if gave == 0:
        ground_drop(gci)
        say_msg(join("BAG FULL - DROPPED ", iname[gci]))

@no_refresh
def spawn_near():
    global sp_ok, sn3, lr, sp_x, sp_y
    bfs_from_player()
    sp_ok = 0
    sn3 = 0
    for _ in range(500):
        if sp_ok == 0:
            lr = pick_random(0, W * H - 1)
            if seen[lr] == bfs_id and dist[lr] >= 4 and dist[lr] <= 6:
                sp_x = lr % W * 32 + 16
                sp_y = math.floor(lr / W) * 32 + 16
                sp_ok = 1
        sn3 += 1

@no_refresh
def cheat_tp(tpi):
    global tpd, tp1, tpo, px, py, vis_dirty
    tpd = 0
    tp1 = 0
    for _ in range(8):
        if tpd == 0:
            tpo = W
            if tp1 == 1:
                tpo = 0 - W
            elif tp1 == 2:
                tpo = 1
            elif tp1 == 3:
                tpo = -1
            elif tp1 == 4:
                tpo = W * 2
            elif tp1 == 5:
                tpo = 0 - W * 2
            elif tp1 == 6:
                tpo = 2
            elif tp1 == 7:
                tpo = -2
            if wmap[tpi + tpo] == 1:
                px = (tpi + tpo) % W * 32 + 16
                py = math.floor((tpi + tpo) / W) * 32 + 10
                tpd = 1
        tp1 += 1
    if tpd == 1:
        vis_dirty = 1
        say_msg("TELEPORTED")
    else:
        say_msg("NOWHERE TO STAND THERE")

# A "< ... >" row: click the arrows to change it, the middle to do it
@no_refresh
def cyc(cv, cn):
    global cstep, cval
    cstep = 0
    if cmx < -150:
        cstep = -1
    elif cmx > 150:
        cstep = 1
    cval = (cv + cstep + cn) % cn

@no_refresh
def cheat_do(cdt, cdr):
    global cheated, maxhp, hp, hunger, charge, cheat_inv, cheat_oneshot, cheat_fast, cheat_noclip, ntp, ctp, tpt, tp2, bstun, bflee, blurk, bmode, ws, wtimer, wx, wy, wa_on, wa_x, wa_y, wa_hear, wa_st, wa_s, wa_life, cheat_po, pbd, pw2, pdd8, pa_i, pa_l, pa_f, pa_had, pa_gone, mbest, mbd, mm3, mo3, mdd3, rti, cab, cheat_ab, acd, noise, clock_m, nightn, rv1, rv2, cheat_xray, vis_dirty, od1, odt, waypoint, cstage, vdead, wdead, go_act2, copen, won, playing, dcause, cheat_secret, ju
    cheated = 1
    if cdt == 0:
        if cdr == 0:
            maxhp = 100
            hp = 100
            say_msg("HEALED. SCARS GONE")
        elif cdr == 1:
            hunger = 100
            charge = 100
            say_msg("FED AND CHARGED")
        elif cdr == 2:
            cheat_inv = 1 - cheat_inv
        elif cdr == 3:
            cheat_oneshot = 1 - cheat_oneshot
        elif cdr == 4:
            cheat_fast = 1 - cheat_fast
        elif cdr == 5:
            cheat_noclip = 1 - cheat_noclip
        elif cdr == 6:
            maxhp -= 20
            if maxhp < 20:
                maxhp = 20
            if hp > maxhp:
                hp = maxhp
            say_msg("A NEW SCAR")
        elif cdr == 7:
            ntp = 8
            if act == 2:
                ntp = 4
            cyc(ctp, ntp)
            if cstep != 0:
                ctp = cval
            elif act == 1:
                tpt = entry_idx
                if ctp == 1:
                    tpt = idx_studydoor
                elif ctp == 2:
                    tpt = idx_bigsafe
                elif ctp == 3:
                    tpt = idx_golddoor
                elif ctp == 4:
                    tpt = idx_vault
                elif ctp == 5:
                    tpt = idx_chamberdoor
                elif ctp == 6:
                    tpt = -1
                    tp2 = 0
                    for _ in range(W * H):
                        if tiles[tp2] == 14 and tpt == -1:
                            tpt = tp2
                        tp2 += 1
                    if tpt == -1:
                        tpt = entry_idx
                elif ctp == 7:
                    tpt = math.floor(by / 32) * W + math.floor(bx / 32)
                cheat_tp(tpt)
            else:
                tpt = 22 + W
                if ctp == 1:
                    tpt = math.floor(sheep_hy / 32) * W + math.floor(sheep_hx / 32)
                elif ctp == 2:
                    tpt = grind_i
                elif ctp == 3:
                    tpt = math.floor(wy / 32) * W + math.floor(wx / 32)
                cheat_tp(tpt)
    elif cdt == 2:
        if cdr == 0:
            if act == 1:
                knock_back()
                bstun = 0
                bflee = 0
                blurk = 0
                if bmode >= 6:
                    bmode = 0
                say_msg("HE IS RIGHT BEHIND YOU...")
            else:
                spawn_near()
                if sp_ok == 1:
                    ws = 0
                    wtimer = 900
                    wx = sp_x
                    wy = sp_y
                say_msg("SOMETHING GROWLS BEHIND YOU...")
        elif cdr == 1:
            spawn_near()
            if sp_ok == 1 and act == 1:
                wa_on = 1
                wa_x = sp_x
                wa_y = sp_y
                wa_hear = 0
                wa_st = 0
                wa_s = 0
                wa_life = 1800
                say_msg("A PALE FIGURE APPEARS. DON'T LOOK")
        elif cdr == 2:
            if act == 1:
                cheat_po = 1
                pbd = 999
                pw2 = 0
                for _ in range(W * H):
                    if ptr[pw2] == 1:
                        pdd8 = abs(pw2 % W - math.floor(px / 32)) + abs(math.floor(pw2 / W) - math.floor(py / 32))
                        if pdd8 < pbd:
                            pbd = pdd8
                            pa_i = pw2
                    pw2 += 1
                pa_l = 0
                pa_f = 0
                pa_had = 1
                pa_gone = 0
                say_msg("THE NEAREST PORTRAIT IS WATCHING YOU")
        elif cdr == 3:
            mbest = -1
            mbd = 99
            mm3 = 0
            for _ in range(W * H):
                mo3 = obj[mm3]
                if mo3 == 38 or mo3 == 39 or mo3 == 41 or mo3 == 40:
                    mdd3 = abs(mm3 % W - math.floor(px / 32)) + abs(math.floor(mm3 / W) - math.floor(py / 32))
                    if mdd3 < mbd:
                        mbd = mdd3
                        mbest = mm3
                mm3 += 1
            if mbest >= 0 and act == 1:
                mimic[mbest] = 1
                say_msg("THE NEAREST FURNITURE IS HUNGRY NOW")
        elif cdr == 4:
            if act == 1:
                creak[math.floor((py + 6) / 32) * W + math.floor(px / 32)] = 1
                say_msg("A LOOSE BOARD, RIGHT HERE")
        elif cdr == 8:
            if act == 1:
                rti = (math.floor((py + 6) / 32) + 1) * W + math.floor(px / 32)
                if obj[rti] == 0 and wmap[rti] == 1:
                    obj[rti] = 74
                    rugt[rti] = 1
                    say_msg("A RUG TRAP JUST BELOW YOU")
                else:
                    say_msg("NO ROOM FOR A RUG BELOW YOU")
        elif cdr == 5:
            cyc(cab, 3)
            if cstep != 0:
                cab = cval
            elif act == 1:
                cheat_ab = cab
                acd = 0
                bstun = 0
                blurk = 0
                bflee = 0
                say_msg("HE'LL USE IT NOW (ONLY AT NIGHT)")
        elif cdr == 6:
            if act == 1:
                teleport_butler()
                blurk = 600
                say_msg("HE'S GONE... FOR NOW")
            else:
                ws = 1
                wtimer = 1800
                noise = 0
                say_msg("THE WEREWOLF FALLS ASLEEP")
        elif cdr == 7:
            wa_on = 0
            pa_i = -1
            cheat_po = 0
            say_msg("THE OTHER THINGS FADE AWAY")
    elif cdt == 3:
        if cdr == 0:
            clock_m = (clock_m + 60) % 1440
            say_msg("+1 HOUR")
        elif cdr == 1:
            if night_now == 1:
                clock_m = d_nend[diff] + 1
                say_msg("SKIPPED TO MORNING")
            else:
                clock_m = d_nstart[diff] - 0.5
                say_msg("SKIPPED TO NIGHT")
        elif cdr == 2:
            clock_m = 0.5
            say_msg("MIDNIGHT. THE BLOODTHIRST HOUR")
        elif cdr == 3:
            nightn += 1
            say_msg(join("IT IS NOW NIGHT ", nightn))
        elif cdr == 4:
            rv1 = 0
            for _ in range(W * H):
                if tiles[rv1] != 1:
                    map_commit(rv1)
                rv1 += 1
            if act == 1:
                rv2 = 0
                for _ in range(RW * RH):
                    rlab[rv2] = 1
                    rv2 += 1
            say_msg("THE WHOLE MAP IS DRAWN")
        elif cdr == 5:
            cheat_xray = 1 - cheat_xray
            vis_dirty = 1
        elif cdr == 6:
            od1 = 0
            for _ in range(W * H):
                odt = tiles[od1]
                if odt == 27 or odt == 28 or odt == 29 or odt == 14:
                    tiles[od1] = 25
                    wmap[od1] = 1
                    if mapped[od1] == 3:
                        mapped[od1] = 2
                od1 += 1
            vis_dirty = 1
            say_msg("EVERY DOOR SWINGS OPEN")
        elif cdr == 7:
            waypoint = 1 - waypoint
    elif cdt == 4:
        if cdr == 0:
            cyc(cstage, 8)
            if cstep != 0:
                cstage = cval
            else:
                apply_stage()
        elif cdr == 1:
            say_msg(join("THE SAFE CODE IS ", code))
        elif cdr == 2:
            if act == 1:
                vdead = 1
                bmode = 7
                obj[idx_coffin] = 63
                say_msg("THE VAMPIRE CRUMBLES TO ASH")
        elif cdr == 3:
            if act == 2 and wdead == 0:
                wdead = 1
                loot[math.floor(wy / 32) * W + math.floor(wx / 32)] = 16
                say_msg("THE WEREWOLF FALLS. HE DROPPED A KEY")
        elif cdr == 4:
            if act == 1:
                vdead = 1
                go_act2 = 1
                copen = 0
        elif cdr == 5:
            won = 1
            playing = 0
            copen = 0
        elif cdr == 6:
            hp = 0
            dcause = "KILLED BY THE DEV MENU"
            playing = 0
            copen = 0
        elif cdr == 7:
            cheat_secret = 1 - cheat_secret
        elif cdr == 8:
            ju = 0
            for _ in range(7):
                jr_seen[ju] = 1
                ju += 1
            say_msg("EVERY JOURNAL PAGE UNLOCKED")
    start_sound("light_click")

@no_refresh
def cheat_label(clt, clr):
    global clab
    clab = ""
    ont.clear()
    ont.append("OFF")
    ont.append("ON")
    if clt == 0:
        if clr == 0:
            clab = "FULL HEALTH + REMOVE SCARS"
        elif clr == 1:
            clab = "FILL FOOD + BATTERY"
        elif clr == 2:
            clab = join("INVINCIBLE: ", ont[cheat_inv])
        elif clr == 3:
            clab = join("ONE-HIT DEATH: ", ont[cheat_oneshot])
        elif clr == 4:
            clab = join("SUPER SPEED: ", ont[cheat_fast])
        elif clr == 5:
            clab = join("WALK THROUGH WALLS: ", ont[cheat_noclip])
        elif clr == 6:
            clab = "TAKE A SCAR (-20 MAX)"
        elif act == 2:
            clab = join(join("< GO TO: ", tp_names2[ctp % 4]), " >")
        else:
            clab = join(join("< GO TO: ", tp_names[ctp]), " >")
    elif clt == 2:
        if clr == 0:
            if act == 1:
                clab = "VAMPIRE RIGHT BEHIND ME"
            else:
                clab = "WEREWOLF RIGHT BEHIND ME"
        elif clr == 1:
            clab = "WATCHER NEAR ME"
        elif clr == 2:
            clab = "WAKE THE NEAREST PORTRAIT"
        elif clr == 3:
            clab = "TURN NEAREST FURNITURE MIMIC"
        elif clr == 4:
            clab = "LOOSE BOARD UNDER ME"
        elif clr == 5:
            clab = join(join("< HIS ABILITY: ", ab_names[cab]), " >")
        elif clr == 6:
            if act == 1:
                clab = "SEND THE VAMPIRE AWAY"
            else:
                clab = "PUT THE WEREWOLF TO SLEEP"
        elif clr == 7:
            clab = "REMOVE WATCHER + PORTRAIT"
        else:
            clab = "RUG TRAP JUST BELOW ME"
    elif clt == 3:
        if clr == 0:
            clab = "TIME +1 HOUR"
        elif clr == 1:
            clab = "SKIP TO NIGHT / MORNING"
        elif clr == 2:
            clab = "START THE BLOODTHIRST HOUR"
        elif clr == 3:
            clab = join(join("NEXT NIGHT (NOW ", nightn), ")")
        elif clr == 4:
            clab = "REVEAL THE WHOLE MAP"
        elif clr == 5:
            clab = join("SEE THROUGH WALLS: ", ont[cheat_xray])
        elif clr == 6:
            clab = "OPEN EVERY DOOR"
        else:
            clab = join("WAYPOINT ARROW: ", ont[waypoint])
    elif clt == 4:
        if clr == 0:
            clab = join(join("< JUMP: ", stage_names[cstage]), " >")
        elif clr == 1:
            clab = "SHOW THE SAFE CODE"
        elif clr == 2:
            clab = "KILL THE VAMPIRE"
        elif clr == 3:
            clab = "KILL THE WEREWOLF (ACT II)"
        elif clr == 4:
            clab = "GO TO ACT II NOW"
        elif clr == 5:
            clab = "WIN THE GAME NOW"
        elif clr == 6:
            clab = "DIE (TEST DEATH SCREEN)"
        elif clr == 7:
            clab = join("HIDDEN ROOM OUTLINES: ", ont[cheat_secret])
        else:
            clab = "UNLOCK ALL JOURNAL PAGES"

@no_refresh
def draw_cheats():
    global ct2, tx7, hov_it, ci2, ix, iy, ilab, cr2, ry7
    go_to_xy(0, 20)
    switch_costume_to("panel")
    stamp()
    draw_text("DEV MENU", -186, 116)
    draw_text("X CLOSE", 106, 116)
    set_pen_size_to(14)
    ct2 = 0
    for _ in range(5):
        tx7 = -150 + ct2 * 76
        if ct2 == ctab:
            set_pen_color_to("#7a1018")
            go_to_xy(tx7 - 34, 96)
            pen_down()
            go_to_xy(tx7 + 34, 96)
            pen_up()
        draw_text(cheat_tabs[ct2], tx7 - len(cheat_tabs[ct2]) * 6 + 6, 96)
        ct2 += 1
    if ctab == 1:
        hov_it = 0
        ci2 = 0
        for _ in range(18):
            ix = -150 + ci2 % 6 * 60
            iy = 64 - math.floor(ci2 / 6) * 34
            if abs(mouse_x() - ix) < 24 and abs(mouse_y() - iy) < 16:
                hov_it = ci2 + 1
                set_pen_color_to("#5a1018")
                set_pen_size_to(32)
                go_to_xy(ix, iy)
                pen_down()
                pen_up()
            switch_costume_to("big")
            go_to_xy(ix, iy)
            switch_costume_to(79 + ci2 + 1)
            set_size_to(110)
            stamp()
            set_size_to(100)
            ci2 += 1
        if hov_it > 0:
            ilab = join("CLICK TO GET: ", iname[hov_it])
            draw_text(ilab, 0 - len(ilab) * 6 + 6, -34)
        else:
            draw_text("CLICK AN ITEM TO GET IT", -138, -34)
        draw_text("CLEAR MY BAG", -66, -56)
    else:
        cr2 = 0
        for _ in range(crows[ctab]):
            ry7 = 76 - cr2 * 16
            if abs(mouse_y() - ry7) < 8 and abs(mouse_x()) < 192:
                set_pen_color_to("#4a0c14")
                set_pen_size_to(16)
                go_to_xy(-188, ry7)
                pen_down()
                go_to_xy(188, ry7)
                pen_up()
            cheat_label(ctab, cr2)
            draw_text(join(join(cr2 + 1, " "), clab), -186, ry7)
            cr2 += 1
    draw_text("< > TABS   1-9 ROWS   C CLOSE", -174, -76)
    draw_cursor()

@no_refresh
def apply_stage():
    global st1, stage_act2, vdead, bmode, go_act2, sel, vis_dirty
    st1 = 0
    for _ in range(8):
        bag[st1] = 0
        st1 += 1
    if cstage >= 5:
        stage_act2 = 1
    if cstage == 0:
        bag[0] = 1
    elif cstage == 1:
        bag[0] = 1
        bag[1] = 2
        bag[2] = 7
    elif cstage == 2:
        tiles[idx_studydoor] = 25
        wmap[idx_studydoor] = 1
        loot[idx_studysafe] = -1
        bag[0] = 1
        bag[1] = 2
        bag[2] = 8
        bag[3] = 11
    elif cstage == 3:
        tiles[idx_studydoor] = 25
        wmap[idx_studydoor] = 1
        loot[idx_studysafe] = -1
        loot[idx_bigsafe] = -1
        bag[0] = 1
        bag[1] = 11
        bag[2] = 13
        bag[3] = 9
        bag[4] = 10
    elif cstage == 4:
        tiles[idx_studydoor] = 25
        wmap[idx_studydoor] = 1
        tiles[idx_golddoor] = 25
        wmap[idx_golddoor] = 1
        loot[idx_studysafe] = -1
        loot[idx_bigsafe] = -1
        loot[idx_vault] = -1
        bag[0] = 1
        bag[1] = 11
        bag[2] = 13
        bag[3] = 15
        bag[4] = 12
    elif cstage == 5:
        bag[0] = 1
        bag[1] = 15
        vdead = 1
        obj[idx_coffin] = 63
        bmode = 7
    else:
        bag[0] = 1
        bag[1] = 15
        vdead = 1
        go_act2 = 1
        if cstage == 7:
            bag[2] = 16
    sel = 0
    vis_dirty = 1
    say_msg(join("JUMPED TO: ", stage_names[cstage]))
