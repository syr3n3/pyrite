# pyrite: sprite=Game
# The last fight in the manor.
import math

def cross_repel():
    global panel, wpn, fr, showbar, fbg, ftext, x1, x2, cross_uses, bflee, bmode, bstun, hurt, lurk_after, md
    return_held()
    panel = 0
    wpn = 13
    fr = 0
    showbar = 0
    fbg = 171
    ftext = "HE LUNGES..."
    x1 = 0
    for _ in range(24):
        fr += 1
        fight_frame(172, 176, 0, -60 - x1 * 2, 3, 176)
        x1 += 1
    ftext = "...AND RECOILS FROM THE CROSS!"
    start_sound("vampire_hiss")
    x2 = 0
    for _ in range(36):
        fr += 1
        fight_frame(173, 177, 20, -20 + x2 * 3 + pick_random(-6, 6), 5 - math.floor(x2 / 8), 177)
        if x2 < 8:
            flash(1)
        x2 += 1
    cross_uses -= 1
    if cross_uses <= 0:
        find_item(13)
        if fslot >= 0:
            bag[fslot] = 0
        say_msg("THE CROSS CRACKS AND CRUMBLES")
    else:
        say_msg(join(join("HE RETREATS. CROSS: ", cross_uses), " USES LEFT"))
    bflee = 1
    bmode = 0
    bstun = 0
    hurt = 90
    lurk_after = 30 / d_clock[diff]
    md = 0

def vamp_boss():
    global panel, wpn, fr, showbar, fbg, v1, v2, e_idle, e_lunge, e_recoil, bdmg, v3, broke, holds, stabbed, v6, ftext, v7, v8, vdead, hurt, md
    return_held()
    panel = 0
    stop_all_sounds()
    wpn = 15
    fr = 0
    showbar = 0
    fbg = 171
    v1 = 0
    for _ in range(50):
        erase_all()
        go_to_xy(0, 0)
        switch_costume_to("death2_bg")
        set_effect_to("brightness", -70)
        stamp()
        clear_graphic_effects()
        draw_text("YOU RAISE THE SILVER DAGGER...", -174, 150)
        v1 += 1
    start_sound("jumpscare")
    v2 = 0
    for _ in range(40):
        erase_all()
        go_to_xy(0, 20)
        switch_costume_to("eyes")
        set_size_to(500 + v2 * 25)
        stamp()
        set_size_to(100)
        draw_text("HIS EYES SNAP OPEN!", -108, -140)
        v2 += 1
    e_idle = 175
    e_lunge = 176
    e_recoil = 177
    bdmg = 10 + nightn * 2
    get_ready("ROUND 1: DODGE", "SWIPE THE MOUSE OR PRESS A DIRECTION")
    v3 = 0
    for _ in range(4):
        if hp > 0:
            swipe_round(math.floor(60 + 30 * d_zone[diff]) - v3 * 6, bdmg)
        v3 += 1
    if hp > 0:
        get_ready("ROUND 2: BREAK FREE", "SHAKE THE MOUSE OR MASH SPACE")
        broke = 0
        while broke == 0 and hp > 0:
            shake_round("HE GRABS YOU! SHAKE HIM OFF!", 0.8)
            if res == 1:
                broke = 1
            else:
                vamp_hurt(bdmg + 6)
                start_sound("bite")
                boss_anim("HE BITES YOU!", 174, 176, -10, -150, 1)
        if hp > 0:
            start_sound("fight_hit")
            boss_anim("YOU SHOVE HIM OFF!", 173, 177, 20, 30, 2)
    if hp > 0:
        get_ready("ROUND 3: PIN HIM DOWN", "CLICK WHEN THE ARROW HITS GREEN")
    holds = 0
    while holds < 2 and hp > 0:
        timing_round(64 - nightn * 3, 5 + holds, "STRIKE ON GREEN!", 175)
        if res == 1:
            holds += 1
            start_sound("fight_hit")
            boss_anim("HIT!", 173, 177, 30, 20, 2)
            if holds == 1 and hp > 0:
                swipe_round(math.floor(55 + 30 * d_zone[diff]), bdmg)
        else:
            vamp_hurt(bdmg)
            start_sound("fight_miss")
            boss_anim("MISS!", 174, 176, -10, -100, 1)
    if hp > 0:
        get_ready("FINAL: THE HEART", "ONE CLEAN STRIKE")
    stabbed = 0
    while stabbed == 0 and hp > 0:
        timing_round(30, 6, "THE HEART! STRIKE ON GREEN!", 177)
        if res == 1:
            stabbed = 1
        else:
            vamp_hurt(bdmg)
            start_sound("fight_miss")
            boss_anim("HE TWISTS AWAY!", 174, 176, -10, -100, 1)
    if hp > 0:
        start_sound("stab")
        v6 = 0
        for _ in range(12):
            fr += 1
            ftext = ""
            fight_frame(173, 177, 50, 10, 8, 177)
            flash(1)
            v6 += 1
        start_sound("vamp_death")
        v7 = 0
        for _ in range(70):
            fr += 1
            ftext = "HE BURSTS INTO FLAME..."
            fight_frame(173, 177, 30, 10 + pick_random(-3, 3), 3, 177)
            go_to_xy(110 + pick_random(-6, 6), -40)
            switch_costume_to(250 + math.floor(v7 / 4) % 2)
            set_size_to(300 + v7 * 3)
            stamp()
            set_size_to(100)
            v7 += 1
        v8 = 0
        for _ in range(50):
            fr += 1
            ftext = "...AND CRUMBLES TO ASH."
            fight_frame(172, 177, 0, 600, 0, 177)
            v8 += 1
        vdead = 1
        obj[idx_coffin] = 63
        say_msg("THE RED SEAL ON THE FRONT DOOR IS GONE")
        start_sound("seal_hum")
    hurt = 60
    md = 0

def fr_text(tx, frames):
    global ftext, v9, fr
    ftext = tx
    v9 = 0
    for _ in range(frames):
        fr += 1
        fight_frame(172, 175, 0, pick_random(-4, 2), 1, 175)
        v9 += 1

def boss_anim(tx, pp, vp, po, vo, fl):
    global ftext, v10, fr
    ftext = tx
    v10 = 0
    for _ in range(28):
        fr += 1
        fight_frame(pp, vp, po, vo + pick_random(-6, 6), 6 - math.floor(v10 / 5), vp)
        if v10 < 3:
            if fl == 1:
                flash(0)
            elif fl == 2:
                flash(1)
        v10 += 1

# One pass of the arrow over the bar; returns via res (1 = hit)
def timing_round(zone, speed, tx, epose):
    global zc, zw, mk, mspd, pressed, showbar, ftext, tr0, fr, res
    zc = pick_random(-70, 70)
    zw = zone
    mk = -116
    mspd = speed
    pressed = 0
    showbar = 1
    ftext = tx
    wait_until(not key_pressed("space") and not mouse_down())
    tr0 = 0
    for _ in range(20):
        fr += 1
        fight_frame(172, epose, 0, 0, 0, epose)
        tr0 += 1
    while mk <= 116 and pressed == 0:
        fr += 1
        fight_frame(172, epose, 0, pick_random(-3, 3), 0, epose)
        if key_pressed("space") or mouse_down():
            pressed = 1
        else:
            mk += mspd
    showbar = 0
    res = 0
    if pressed == 1 and abs(mk - zc) <= zw / 2:
        res = 1

@no_refresh
def mash_bar(mv):
    set_pen_size_to(12)
    set_pen_color_to("#1a120c")
    go_to_xy(-100, -130)
    pen_down()
    go_to_xy(100, -130)
    pen_up()
    set_pen_color_to("#e0303a")
    go_to_xy(-100, -130)
    pen_down()
    go_to_xy(-100 + mv * 2, -130)
    pen_up()
