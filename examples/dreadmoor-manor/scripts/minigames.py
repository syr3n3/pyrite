# pyrite: sprite=Game
# Short tests of skill that several parts of the game share.
import math

# A title card, then 3-2-1, so every round starts calmly
def get_ready(gt_2, gs):
    global ftext, ftext2, gr1, fr, gr2, cdown, gr3
    wait_until(not key_pressed("space") and not mouse_down())
    start_sound("fight_tick")
    ftext = gt_2
    ftext2 = gs
    gr1 = 0
    for _ in range(60):
        fr += 1
        fight_frame(172, e_idle, 0, pick_random(-2, 2), 0, e_idle)
        gr1 += 1
    gr2 = 0
    for _ in range(3):
        cdown = 3 - gr2
        start_sound("fight_tick")
        gr3 = 0
        for _ in range(18):
            fr += 1
            fight_frame(172, e_idle, 0, pick_random(-2, 2), 0, e_idle)
            gr3 += 1
        gr2 += 1
    cdown = ""
    ftext2 = ""

# Read the attack, then swipe the mouse (or press a direction) the right way
def swipe_round(swin, sdmg):
    global sk, sneed, ftext, ftext2, sw0, fr, ax, ay, lmx, lmy, sgot, sfr, sdx, sdy, res, sw1, pox2, pdy, hp, sw2
    sk = pick_random(0, 7)
    sneed = sw_need[sk]
    wait_until(not (key_pressed("a") or key_pressed("d") or key_pressed("w") or key_pressed("s") or key_pressed("left arrow") or key_pressed("right arrow") or key_pressed("up arrow") or key_pressed("down arrow")))
    ftext = "..."
    ftext2 = ""
    sw0 = 0
    for _ in range(22):
        fr += 1
        fight_frame(172, e_idle, 0, pick_random(-3, 3), 0, e_idle)
        sw0 += 1
    ftext = sw_text[sk]
    start_sound("fight_tick")
    ax = mouse_x()
    ay = mouse_y()
    lmx = ax
    lmy = ay
    sgot = -1
    sfr = 0
    while sgot == -1 and sfr < swin:
        fr += 1
        sfr += 1
        if key_pressed("a") or key_pressed("left arrow"):
            sgot = 0
        elif key_pressed("d") or key_pressed("right arrow"):
            sgot = 1
        elif key_pressed("w") or key_pressed("up arrow"):
            sgot = 2
        elif key_pressed("s") or key_pressed("down arrow"):
            sgot = 3
        if abs(mouse_x() - lmx) + abs(mouse_y() - lmy) < 4:
            ax = mouse_x()
            ay = mouse_y()
        lmx = mouse_x()
        lmy = mouse_y()
        sdx = mouse_x() - ax
        sdy = mouse_y() - ay
        if sgot == -1:
            if abs(sdx) > 55 and abs(sdx) > abs(sdy):
                if sdx < 0:
                    sgot = 0
                else:
                    sgot = 1
            elif abs(sdy) > 55:
                if sdy > 0:
                    sgot = 2
                else:
                    sgot = 3
        fight_frame(172, e_lunge, 0, 0 - sfr * 90 / swin, 1, e_lunge)
        mash_bar(100 - sfr * 100 / swin)
    res = 0
    if sgot == sneed:
        res = 1
        start_sound("fight_miss")
        ftext = "DODGED!"
        sw1 = 0
        for _ in range(26):
            fr += 1
            if sneed == 0:
                pox2 = -60
                pdy = 0
            elif sneed == 1:
                pox2 = 50
                pdy = 0
            elif sneed == 2:
                pox2 = 0
                pdy = 46 - abs(sw1 - 13) * 3
            else:
                pox2 = 0
                pdy = -18
            fight_frame(172, e_lunge, pox2, -110, 2, e_lunge)
            sw1 += 1
        pdy = 0
    else:
        if sdmg > 0:
            if act == 1:
                vamp_hurt(sdmg)
            else:
                hp += 0 - sdmg
        start_sound("bite")
        if sgot == -1:
            ftext = "TOO SLOW!"
        else:
            ftext = join("WRONG WAY! IT WAS ", sw_word[sneed])
        sw2 = 0
        for _ in range(34):
            fr += 1
            fight_frame(174, e_lunge, -10, -120, 6 - math.floor(sw2 / 6), e_lunge)
            if sw2 < 3:
                flash(0)
            sw2 += 1

# Shake the mouse hard (or mash space) to fill the bar
def shake_round(stx, sdecay):
    global meter, mprev, lmx, lmy, res, sh1, fr, ftext, mmove
    start_sound("grab")
    meter = 20
    mprev = 1
    lmx = mouse_x()
    lmy = mouse_y()
    res = 0
    sh1 = 0
    for _ in range(180):
        if res == 0:
            fr += 1
            ftext = stx
            if key_pressed("space"):
                if mprev == 0:
                    meter += 7
                mprev = 1
            else:
                mprev = 0
            mmove = abs(mouse_x() - lmx) + abs(mouse_y() - lmy)
            lmx = mouse_x()
            lmy = mouse_y()
            if mmove > 10:
                mmove = 10
            meter += mmove * 0.26
            meter += 0 - sdecay
            if meter < 0:
                meter = 0
            if meter >= 100:
                res = 1
            fight_frame(174, e_lunge, pick_random(-3, 3), -150 + pick_random(-3, 3), 2, e_lunge)
            mash_bar(meter)
        sh1 += 1

# Act II: creep up on the sleeping werewolf
def sneak_game():
    global panel, wpn, fr, showbar, fbg, e_idle, sd, snoise, sphase, stime, res, lmx, step, mdx, ftext2, ftext, sn1, sn2, hurt, md
    return_held()
    panel = 0
    wpn = 15
    fr = 0
    showbar = 0
    fbg = 257
    e_idle = 183
    sd = 0
    snoise = 0
    sphase = 0
    stime = pick_random(70, 110)
    res = -1
    get_ready("SNEAK UP ON HIM", "HOLD D OR DRAG THE MOUSE RIGHT. SLOWLY")
    lmx = mouse_x()
    while res == -1:
        fr += 1
        stime -= 1
        if stime <= 0:
            sphase = (sphase + 1) % 3
            if sphase == 0:
                stime = pick_random(60, 120)
            elif sphase == 1:
                stime = 26
                start_sound("wolf_growl")
            else:
                stime = pick_random(35, 65)
        step = 0
        if key_pressed("d") or key_pressed("right arrow"):
            step = 0.55
        mdx = mouse_x() - lmx
        lmx = mouse_x()
        if mouse_down() and mdx > 0:
            step = mdx * 0.09
        if step > 0:
            sd += step
            if sphase == 2:
                snoise += 3.2
            if step > 1.4:
                snoise += 4
                ftext2 = "TOO FAST!"
        if snoise > 0:
            snoise -= 0.4
        if sphase == 0:
            ftext = "HE'S SNORING. MOVE!"
            if fr % 45 == 0:
                start_sound("snore")
        elif sphase == 1:
            ftext = "HIS EAR TWITCHES..."
        else:
            ftext = "HE STIRS! FREEZE!"
        if step <= 1.4:
            ftext2 = ""
        fight_frame(184, 183, -60 + sd * 1.9, 30, 0, 183)
        if sphase == 0:
            switch_costume_to("big")
            go_to_xy(110, 20 + math.sin(fr * 5) * 5)
            switch_costume_to("zzz")
            stamp()
        else:
            switch_costume_to("big")
            go_to_xy(120, 6)
            switch_costume_to("ear")
            stamp()
        draw_text("NOISE", -170, -110)
        mash_bar(snoise * 2.5)
        if snoise >= 40:
            res = 0
        if sd >= 100:
            res = 1
    ftext2 = ""
    if res == 1:
        ftext = "YOU RAISE THE DAGGER..."
        sn1 = 0
        for _ in range(30):
            fr += 1
            fight_frame(173, 183, 120, 30, 0, 183)
            sn1 += 1
    else:
        start_sound("wolf_roar")
        ftext = "HIS EYES SNAP OPEN!"
        sn2 = 0
        for _ in range(36):
            fr += 1
            fight_frame(174, 180, -60 + sd * 1.9, 0, 6, 180)
            sn2 += 1
    hurt = 30
    md = 0
    fbg = 171
