# pyrite: sprite=Game
# Everything a new night starts with.

def new_game():
    global seed, act, day, nightn, clock_m, was_night, night_now, dk, hp, maxhp, dcause, hunger, charge, light, sel, panel, held, held_from, md, msg, msgt, hurt, anim, pdir, ek, fk, rk, qk, xk, keys, btimer, banim, bflee, bstun, blurk, fight_now, cs_over, pdy, ftext2, cdown, sheep_on, sheep_x, sheep_y, sheep_hx, sheep_hy, sheep_t, meat_on, meat_x, meat_y, meat_i, grind_i, e_idle, e_lunge, e_recoil, hbt, bmist, flee_stuck, bt, was_bt, garlic, garlic_night, total_m, cheated, cheat_inv, cheat_oneshot, cheat_open, citem, ck, score, submit_state, bmode, bab, acd, blunge, vdead, wdead, cross_uses, lurk_after, go_act2, boss_now, keypad_now, moving, sneaking, in_chamber, ws, noise, fbg, ldir, cutscene, camshake, pghost, bx, by, btx, bty, bdir, chamber_room, cand1, cand2, cur_room
    switch_backdrop_to("black")
    erase_all()
    seed = pick_random(1, 2147483646)
    act = 1
    day = 1
    nightn = 1
    clock_m = 90
    was_night = 0
    night_now = 0
    dk = 0
    hp = 100
    maxhp = 100
    dcause = ""
    hunger = 100
    charge = 100
    light = 0
    bag.clear()
    bag.append(0)
    bag.append(0)
    bag.append(0)
    bag.append(0)
    bag.append(0)
    bag.append(0)
    bag.append(0)
    bag.append(0)
    sel = 0
    panel = 0
    held = 0
    held_from = 0
    md = 0
    msg = "RUN! SURVIVE UNTIL DAWN!"
    msgt = 150
    hurt = 0
    anim = 0
    pdir = 2
    ek = 0
    fk = 0
    rk = 0
    qk = 0
    xk = 0
    keys = 0
    btimer = 0
    banim = 0
    bflee = 0
    bstun = 0
    blurk = 0
    fight_now = 0
    cs_over = 0
    pdy = 0
    ftext2 = ""
    cdown = ""
    sheep_on = 0
    sheep_x = 0
    sheep_y = 0
    sheep_hx = 0
    sheep_hy = 0
    sheep_t = 0
    meat_on = 0
    meat_x = 0
    meat_y = 0
    meat_i = 0
    grind_i = 0
    e_idle = 175
    e_lunge = 176
    e_recoil = 177
    hbt = 0
    bmist = 0
    flee_stuck = 0
    bt = 0
    was_bt = 0
    garlic = 0
    garlic_night = 0
    total_m = 0
    cheated = 0
    cheat_inv = 0
    cheat_oneshot = 0
    cheat_open = 0
    citem = 1
    ck = 0
    score = 0
    submit_state = 0
    bmode = 0
    bab = 0
    acd = 900
    blunge = 0
    vdead = 0
    wdead = 0
    cross_uses = 3
    lurk_after = 0
    go_act2 = 0
    boss_now = 0
    keypad_now = 0
    moving = 0
    sneaking = 0
    in_chamber = 0
    ws = 0
    noise = 0
    fbg = 171
    ldir = 4
    cutscene = 0
    camshake = 0
    pghost = 0
    bx = 0
    by = 0
    btx = 0
    bty = 0
    bdir = 2
    chamber_room = -1
    cand1 = 0
    cand2 = 0
    cur_room = -1
