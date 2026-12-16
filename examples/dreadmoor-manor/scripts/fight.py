# pyrite: sprite=Game
# Being caught, and the rounds of the fight that follows.
import math

def garlic_bite():
    global panel, wpn, fr, showbar, ftext, g11, dcause, g12, g13, garlic, bflee, bstun, bmode, hurt, md
    return_held()
    panel = 0
    start_sound("grab")
    wpn = 0
    fr = 0
    showbar = 0
    ftext = "HE SINKS HIS FANGS IN..."
    g11 = 0
    for _ in range(30):
        fr += 1
        fight_frame(174, 176, -8, -150 + pick_random(-4, 4), 4, 0)
        if g11 % 10 < 3:
            flash(0)
        g11 += 1
    start_sound("bite")
    dcause = "BITTEN. THE GARLIC CAME TOO LATE"
    vamp_hurt((d_bite[diff] + (nightn - 1) * 3) * (1 + bt * 0.3))
    ftext = "...AND GAGS ON THE GARLIC!"
    start_sound("vampire_hiss")
    g12 = 0
    for _ in range(30):
        fr += 1
        fight_frame(172, 177, 0, -60 + g12 * 3 + pick_random(-8, 8), 6 - math.floor(g12 / 5), 0)
        if g12 < 8:
            green_flash()
        g12 += 1
    ftext = "HE FLEES INTO THE NIGHT!"
    g13 = 0
    for _ in range(30):
        fr += 1
        fight_frame(172, 178, 0, math.floor(g13 * g13 / 3), 0, 0)
        g13 += 1
    garlic = 2
    bflee = 1
    bstun = 0
    bmode = 0
    hurt = 90
    md = 0

@no_refresh
def green_flash():
    go_to_xy(0, 0)
    switch_costume_to("redflash")
    set_effect_to("color", 66)
    set_effect_to("ghost", 55)
    stamp()
    clear_graphic_effects()

# Vampire damage leaves scars: half of every hit is taken off your max health
@no_refresh
def vamp_hurt(vd):
    global hp, maxhp
    if act == 3:
        hp += 0 - vd
        if hp < 30:
            hp = 30
        return
    hp += 0 - vd
    maxhp += 0 - vd / 2
    if maxhp < 20:
        maxhp = 20
    if hp > maxhp:
        hp = maxhp

# Caught! three short rounds, picked from five kinds. Win two to shove him to the floor.
def fight():
    global panel, wpn, fr, showbar, e_idle, e_lunge, e_recoil, sdmgp, ftext, k3, has_tool, ht1, p1, p2, p3, wins, fled, sr, pk, k5, dcause, k6, ftext2, k8, bflee, bstun, k9, bmode, bab, k10, hurt, md
    return_held()
    panel = 0
    start_sound("grab")
    wpn = 0
    find_item(11)
    if fslot >= 0:
        wpn = 11
    fr = 0
    showbar = 0
    e_idle = 175
    e_lunge = 176
    e_recoil = 177
    sdmgp = (d_bite[diff] + (nightn - 1) * 3) * (1 + bt * 0.3) / 3
    ftext = "HE GRABS YOU!"
    if bt == 1:
        ftext = "HE GRABS YOU IN A BLOOD FRENZY!"
    k3 = 0
    for _ in range(34):
        fr += 1
        fight_frame(174, 176, -6, -40 + k3, 6 - math.floor(k3 / 6), 0)
        k3 += 1
    has_tool = 0
    ht1 = 0
    for _ in range(8):
        if bag[ht1] == 11 or bag[ht1] == 13 or bag[ht1] == 14:
            has_tool = 1
        ht1 += 1
    p1 = pick_random(0, 3)
    p2 = 4
    if has_tool == 0:
        p2 = pick_random(0, 3)
        while p2 == p1:
            p2 = pick_random(0, 3)
    p3 = pick_random(0, 3)
    while p3 == p1 or p3 == p2:
        p3 = pick_random(0, 3)
    wins = 0
    fled = 0
    sr = 0
    for _ in range(3):
        if fled == 0 and hp > 0:
            pk = p1
            if sr == 1:
                pk = p2
            elif sr == 2:
                pk = p3
            struggle_round(pk)
            if res == 2:
                fled = 1
            elif res == 1:
                wins += 1
                start_sound("fight_hit")
                ftext = "GOOD!"
                k5 = 0
                for _ in range(22):
                    fr += 1
                    fight_frame(173, 177, 10, -40, 1, 0)
                    k5 += 1
            else:
                start_sound("bite")
                dcause = join("BITTEN ON NIGHT ", nightn)
                if bt == 1:
                    dcause = "BITTEN DURING HIS BLOOD FRENZY"
                vamp_hurt(sdmgp)
                ftext = "HIS FANGS SINK IN..."
                k6 = 0
                for _ in range(28):
                    fr += 1
                    fight_frame(174, 176, -8, -140, 4, 0)
                    if k6 < 3:
                        flash(0)
                    k6 += 1
        sr += 1
    ftext2 = ""
    if fled == 1:
        start_sound("vampire_hiss")
        ftext = "THE HOLY WATER BURNS HIM! HE FLEES!"
        k8 = 0
        for _ in range(36):
            fr += 1
            fight_frame(173, 178, 20, math.floor(k8 * k8 / 3) + pick_random(-4, 4), 0, 0)
            k8 += 1
        bflee = 1
        bstun = 0
        shove_back(3)
    elif wins >= 2:
        start_sound("fight_hit")
        ftext = "YOU SHOVE HIM TO THE FLOOR!"
        k9 = 0
        for _ in range(40):
            fr += 1
            fight_frame(173, 177, 10 - math.floor(k9 / 3), 20 + k9 * 3, 0, 0)
            k9 += 1
        shove_back(3)
        bmode = 8
        bab = 80 - nightn * 5
    else:
        start_sound("bite")
        ftext = "HE BITES DEEP!"
        ftext2 = "THE BITE LEAVES A SCAR. YOUR MAX HEALTH DROPS"
        dcause = join("BITTEN ON NIGHT ", nightn)
        if bt == 1:
            dcause = "BITTEN DURING HIS BLOOD FRENZY"
        vamp_hurt(sdmgp * 1.2)
        k10 = 0
        for _ in range(50):
            fr += 1
            fight_frame(174, 176, -8, -150 + pick_random(-6, 6), 5, 0)
            if k10 % 8 < 3:
                flash(0)
            k10 += 1
        ftext2 = ""
        shove_back(1)
        bstun = 100
    hurt = 90
    md = 0
    wait_until(not key_pressed("space") and not mouse_down())

def struggle_card(sct, scs):
    global ftext, ftext2, sc5, fr
    wait_until(not key_pressed("space") and not mouse_down())
    ftext = sct
    ftext2 = scs
    start_sound("fight_tick")
    sc5 = 0
    for _ in range(32):
        fr += 1
        fight_frame(174, 176, 0, -70, 1, 0)
        sc5 += 1
    ftext2 = ""

def struggle_round(pk_2):
    global swin2, sres1, res
    if pk_2 == 0:
        struggle_card("HOLD HIM BACK", "KEEP THE MOUSE ON HIS FACE AND HOLD")
        track_round()
    elif pk_2 == 1:
        struggle_card("BREAK HIS GRIP", "SHAKE THE MOUSE OR MASH SPACE")
        shake_round("SHAKE HIM OFF!", 0.7 + bt * 0.2 + nightn * 0.05)
    elif pk_2 == 2:
        struggle_card("READ HIS MOVES", "SWIPE OR PRESS THE RIGHT WAY")
        swin2 = math.floor(70 + 30 * d_zone[diff]) - nightn * 3
        if swin2 < 60:
            swin2 = 60
        swipe_round(swin2, 0)
        sres1 = res
        swipe_round(swin2, 0)
        if sres1 == 0 or res == 0:
            res = 0
    elif pk_2 == 3:
        struggle_card("STAY AWAKE", "CLICK (OR SPACE) ON EACH HEARTBEAT")
        heart_round()
    else:
        struggle_card("GRAB A WEAPON!", "CLICK IT OR PRESS ITS NUMBER")
        grab_round()

# Keep your aim on his face while it weaves; a smooth path you can learn
def track_round():
    global tsize, tspd, tph, push, bitem, rcx, rcy, lmx, lmy, fr, tgx, tgy, ftext, res
    tsize = 40 * d_zone[diff]
    if wpn == 11:
        tsize = tsize * 1.3
    if bt == 1:
        tsize = tsize * 0.85
    if tsize < 26:
        tsize = 26
    tspd = 2 + nightn * 0.4 + bt * 0.8
    tph = pick_random(0, 360)
    push = 0
    bitem = 0
    rcx = mouse_x()
    rcy = mouse_y()
    lmx = rcx
    lmy = rcy
    while push < 100 and bitem < 100:
        fr += 1
        tph += tspd
        tgx = 115 + 60 * math.sin(tph * 1.3)
        tgy = 15 + 45 * math.sin(tph * 0.9 + 40)
        if abs(mouse_x() - lmx) + abs(mouse_y() - lmy) > 0.5:
            rcx = mouse_x()
            rcy = mouse_y()
        lmx = mouse_x()
        lmy = mouse_y()
        if key_pressed("a") or key_pressed("left arrow"):
            rcx -= 5
        if key_pressed("d") or key_pressed("right arrow"):
            rcx += 5
        if key_pressed("w") or key_pressed("up arrow"):
            rcy += 5
        if key_pressed("s") or key_pressed("down arrow"):
            rcy -= 5
        if abs(rcx - tgx) < tsize and abs(rcy - tgy) < tsize and (mouse_down() or key_pressed("space")):
            push += 1.8
            ftext = "PUSH HIM BACK!"
        else:
            bitem += 0.5 + nightn * 0.08 + bt * 0.25
            ftext = "HIS FANGS GET CLOSER..."
        fight_frame(172, 176, -10 + push * 0.4, -120 + push * 0.9 - bitem * 0.3, 1 + math.floor(bitem / 40), 0)
        switch_costume_to("big")
        go_to_xy(tgx, tgy)
        switch_costume_to("heart_target")
        set_size_to(tsize * 6)
        set_effect_to("ghost", 30)
        stamp()
        clear_graphic_effects()
        set_size_to(100)
        switch_costume_to("big")
        go_to_xy(rcx, rcy)
        switch_costume_to("cursor")
        stamp()
        draw_text("PUSH", -200, -112)
        mash_bar(push)
        draw_text("BITE", -200, -148)
        set_pen_size_to(10)
        set_pen_color_to("#1a0808")
        go_to_xy(-100, -148)
        pen_down()
        go_to_xy(100, -148)
        pen_up()
        if bitem > 0:
            set_pen_color_to("#8a0a14")
            go_to_xy(-100, -148)
            pen_down()
            go_to_xy(-100 + bitem * 2, -148)
            pen_up()
    res = 0
    if push >= 100:
        res = 1

# Your heart races: click as each pulse fills the ring
def heart_round():
    global hhits, hwas, hper, hb, hdone, hf, fr, hrad, hpress, ftext, res
    hhits = 0
    hwas = 1
    hper = 44 - nightn * 2 - bt * 4
    if hper < 32:
        hper = 32
    hb = 0
    for _ in range(4):
        hdone = 0
        hf = 0
        for _ in range(hper):
            fr += 1
            hrad = hf / hper * 70
            if hf == math.floor(hper * 50 / 70):
                start_sound("fight_tick")
            hpress = 0
            if mouse_down() or key_pressed("space"):
                if hwas == 0:
                    hpress = 1
                hwas = 1
            else:
                hwas = 0
            if hpress == 1 and hdone == 0:
                hdone = 1
                if abs(hrad - 50) < 9:
                    hhits += 1
                    ftext = "BA-DUM!"
                else:
                    ftext = "MISSED THE BEAT..."
            if hdone == 0:
                ftext = join(join("BEAT ", hb + 1), " OF 4")
            fight_frame(174, 176, -6, -110, 1, 0)
            set_pen_size_to(4)
            set_pen_color_to("#e8dcc0")
            pen_ring(0, 40, 50)
            set_pen_size_to(6)
            if abs(hrad - 50) < 9:
                set_pen_color_to("#ff4050")
            else:
                set_pen_color_to("#a01020")
            pen_ring(0, 40, hrad)
            draw_text(join(join("HITS: ", hhits), "/3"), -54, -130)
            hf += 1
        hb += 1
    res = 0
    if hhits >= 3:
        res = 1

@no_refresh
def pen_ring(rcx3, rcy3, rr3):
    global rg
    go_to_xy(rcx3 + rr3, rcy3)
    pen_down()
    rg = 0
    for _ in range(25):
        go_to_xy(rcx3 + rr3 * math.cos(rg * 15), rcy3 + rr3 * math.sin(rg * 15))
        rg += 1
    pen_up()

# Snatch something that hurts him out of your bag before his teeth reach you
def grab_round():
    global rot, gtm, gt0, gres, gwas, gkey, fr, gpick, gs1, gcell, gk2, gs2, git2, cross_uses, ftext, gs3, gcell2, gix, giy, res
    rot = pick_random(0, 7)
    gtm = 110 - nightn * 8 - bt * 10
    if gtm < 60:
        gtm = 60
    gt0 = gtm
    gres = -1
    gwas = 1
    gkey = -1
    while gres == -1 and gtm > 0:
        fr += 1
        gtm -= 1
        gpick = -1
        if mouse_down():
            if gwas == 0:
                gs1 = 0
                for _ in range(8):
                    gcell = (gs1 * 3 + rot) % 8
                    if bag[gs1] > 0 and abs(mouse_x() - (-190 + gcell % 4 * 62)) < 24 and abs(mouse_y() - (86 - math.floor(gcell / 4) * 46)) < 22:
                        gpick = gs1
                    gs1 += 1
            gwas = 1
        else:
            gwas = 0
        gk2 = -1
        gs2 = 0
        for _ in range(8):
            if key_pressed(gs2 + 1):
                gk2 = gs2
            gs2 += 1
        if gk2 != gkey:
            gkey = gk2
            if gk2 >= 0:
                gpick = gk2
        if gpick >= 0:
            git2 = bag[gpick]
            if git2 == 11:
                bag[gpick] = 0
                gres = 2
            elif git2 == 13:
                cross_uses -= 1
                if cross_uses <= 0:
                    bag[gpick] = 0
                gres = 1
                ftext = "THE CROSS SEARS HIS SKIN!"
            elif git2 == 14:
                bag[gpick] = 0
                gres = 1
                ftext = "HE RECOILS FROM THE GARLIC!"
            elif git2 > 0:
                gtm -= 20
                start_sound("fight_miss")
                ftext = "THAT WON'T HELP!"
        if gres == -1 and gtm % 30 == 29:
            ftext = "GRAB A WEAPON!"
        fight_frame(174, 176, -6, -60 - (gt0 - gtm) * 70 / gt0, 2, 0)
        gs3 = 0
        for _ in range(8):
            if bag[gs3] > 0:
                gcell2 = (gs3 * 3 + rot) % 8
                gix = -190 + gcell2 % 4 * 62
                giy = 86 - math.floor(gcell2 / 4) * 46
                switch_costume_to("big")
                go_to_xy(gix, giy)
                switch_costume_to(79 + bag[gs3])
                set_size_to(150)
                stamp()
                set_size_to(100)
                draw_text(gs3 + 1, gix - 22, giy + 22)
            gs3 += 1
        mash_bar(gtm * 100 / gt0)
    res = gres
    if gres == -1:
        res = 0

@no_refresh
def fight_frame(ppose, vpose, pox, vox, shk, ex):
    global shx, shy, bob1, bob2
    erase_all()
    clear_graphic_effects()
    set_size_to(100)
    shx = pick_random(0 - shk, shk)
    shy = pick_random(0 - shk, shk)
    switch_costume_to("big")
    go_to_xy(shx, shy)
    switch_costume_to(fbg)
    stamp()
    bob1 = math.sin(fr * 14) * 3
    bob2 = math.sin(fr * 11 + 90) * 4
    go_to_xy(-110 + pox + shx, -36 + bob1 + shy + pdy)
    switch_costume_to(ppose)
    stamp()
    if wpn > 0 and ppose != 184:
        if ppose == 173:
            go_to_xy(-110 + pox + shx + 46, -36 + bob1 + shy + 8)
        else:
            go_to_xy(-110 + pox + shx + 2, -36 + bob1 + shy - 26 + pdy)
        switch_costume_to(79 + wpn)
        set_size_to(140)
        stamp()
        set_size_to(100)
    go_to_xy(110 + vox + shx, -36 + bob2 + shy)
    switch_costume_to(vpose)
    stamp()
    go_to_xy(-224, 160)
    switch_costume_to("heart")
    stamp()
    bar(160, hp, "#e0303a")
    if wpn > 0:
        draw_text(iname[wpn], 220 - len(iname[wpn]) * 12, 160)
    else:
        draw_text("BARE HANDS", 100, 160)
    draw_text(ftext, 0 - len(ftext) * 6 + 6, 120)
    if ftext2 != "":
        draw_text(ftext2, 0 - len(ftext2) * 6 + 6, 96)
    if cdown != "":
        draw_big(cdown, 0, 30)
    if showbar == 1:
        go_to_xy(0, -130)
        switch_costume_to("mg_bar")
        stamp()
        set_pen_size_to(10)
        set_pen_color_to("#3fae4f")
        go_to_xy(zc - zw / 2, -130)
        pen_down()
        go_to_xy(zc + zw / 2, -130)
        pen_up()
        go_to_xy(mk, -114)
        switch_costume_to("mg_marker")
        stamp()
        draw_text("SPACE OR CLICK!", -84, -156)

@no_refresh
def flash(white):
    go_to_xy(0, 0)
    switch_costume_to("redflash")
    set_effect_to("ghost", 40)
    if white == 1:
        set_effect_to("brightness", 100)
        set_effect_to("ghost", 65)
    stamp()
    clear_graphic_effects()
