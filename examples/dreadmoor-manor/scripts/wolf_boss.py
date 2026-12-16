# pyrite: sprite=Game
# The fight with the werewolf.
import math

def wolf_boss():
    global panel, wpn, fr, showbar, fbg, ftext, w1, e_idle, e_lunge, e_recoil, w2, held_ok, hp, wstabs, w3, wdead, hurt, md
    return_held()
    panel = 0
    wpn = 15
    fr = 0
    showbar = 0
    fbg = 257
    start_sound("wolf_roar")
    ftext = "HE WAKES AS YOU STRIKE!"
    w1 = 0
    for _ in range(30):
        fr += 1
        fight_frame(173, 180, 20, -40, 6, 180)
        w1 += 1
    e_idle = 179
    e_lunge = 180
    e_recoil = 181
    get_ready("ROUND 1: DODGE HIS CLAWS", "READ IT. THEN SWIPE OR PRESS A KEY")
    w2 = 0
    for _ in range(4):
        if hp > 0:
            swipe_round(math.floor(55 + 30 * d_zone[diff]) - w2 * 5, 16)
        w2 += 1
    if hp > 0:
        get_ready("ROUND 2: HOLD BACK HIS JAWS", "SHAKE THE MOUSE OR MASH SPACE")
    held_ok = 0
    while held_ok == 0 and hp > 0:
        shake_round("HIS JAWS! SHAKE HIM OFF!", 0.85)
        if res == 1:
            held_ok = 1
            start_sound("fight_hit")
            boss_anim2("YOU KICK HIM BACK!", 173, 181, 20, 30, 2)
        else:
            hp -= 18
            start_sound("wolf_growl")
            boss_anim2("HE MAULS YOU!", 174, 180, -10, -140, 1)
    if hp > 0:
        get_ready("ROUND 3: THE KILLING BLOW", "CLICK WHEN THE ARROW HITS GREEN")
    wstabs = 0
    while wstabs < 2 and hp > 0:
        timing_round2(48 - wstabs * 10, 5 + wstabs, "STAB! STRIKE ON GREEN!")
        if res == 1:
            wstabs += 1
            start_sound("stab")
            boss_anim2("HIT!", 173, 181, 40, 20, 2)
            if wstabs == 1 and hp > 0:
                swipe_round(math.floor(50 + 30 * d_zone[diff]), 16)
        else:
            hp -= 14
            start_sound("fight_miss")
            boss_anim2("MISS!", 174, 180, -10, -100, 1)
    if hp > 0:
        start_sound("wolf_howl")
        w3 = 0
        for _ in range(70):
            fr += 1
            ftext = "THE BEAST FALLS. SOMETHING CLINKS TO THE GROUND."
            fight_frame(172, 182, 0, 10, 0, 182)
            w3 += 1
        wdead = 1
        loot[wty * W + wtx] = 16
        say_msg("THE WEREWOLF DROPPED A KEY")
    hurt = 60
    md = 0
    fbg = 171

def boss_anim2(tx, pp, vp, po, vo, fl):
    global ftext, w4, fr
    ftext = tx
    w4 = 0
    for _ in range(28):
        fr += 1
        fight_frame(pp, vp, po, vo + pick_random(-6, 6), 6 - math.floor(w4 / 5), vp)
        if w4 < 3:
            if fl == 1:
                flash(0)
            elif fl == 2:
                flash(1)
        w4 += 1

def timing_round2(zone, speed, tx):
    global zc, zw, mk, mspd, pressed, showbar, ftext, tr1, fr, res
    zc = pick_random(-70, 70)
    zw = zone
    mk = -116
    mspd = speed
    pressed = 0
    showbar = 1
    ftext = tx
    wait_until(not key_pressed("space") and not mouse_down())
    tr1 = 0
    for _ in range(20):
        fr += 1
        fight_frame(172, 179, 0, 0, 0, 179)
        tr1 += 1
    while mk <= 116 and pressed == 0:
        fr += 1
        fight_frame(172, 179, 0, pick_random(-3, 3), 0, 179)
        if key_pressed("space") or mouse_down():
            pressed = 1
        else:
            mk += mspd
    showbar = 0
    res = 0
    if pressed == 1 and abs(mk - zc) <= zw / 2:
        res = 1
