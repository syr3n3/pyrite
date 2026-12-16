# pyrite: sprite=Game
# How each monster moves and attacks, and the orbs they throw.
import math

@no_refresh
def enemy_step(es, esx, esy):
    global mv_x, mv_y, mv_s, mv_r
    mv_x = e_x[es]
    mv_y = e_y[es]
    mv_s = e_s[es]
    mv_r = 14
    if e_type[es] == 6:
        mv_r = 8
    if e_type[es] == 15:
        mv_r = 20
    move_to(e_x[es] + esx, e_y[es] + esy)
    if mv_ok == 0:
        move_to(e_x[es] - esy, e_y[es] + esx)
    if mv_ok == 0:
        move_to(e_x[es] + esy, e_y[es] - esx)
    if mv_ok == 1:
        e_x[es] = mv_nx
        e_y[es] = mv_ny
        e_s[es] = mv_ns

@no_refresh
def update_enemies():
    global pf, en, et, edx, edy, edd
    pf = 0
    for _ in range(len(f_t)):
        if f_t[pf] < 9:
            f_t[pf] = f_t[pf] + 1
        pf += 1
    en = 0
    for _ in range(len(e_type)):
        et = e_type[en]
        if et == 1 or et == 2 or et == 6 or et == 7 or et == 14 or et == 15:
            if e_hp[en] <= 0:
                if e_dt[en] < 60:
                    e_dt[en] = e_dt[en] + 1
            else:
                e_t[en] = e_t[en] + 1
                if e_pain[en] > 0:
                    e_pain[en] = e_pain[en] - 1
                if e_cd[en] > 0:
                    e_cd[en] = e_cd[en] - 1
                edx = ppx - e_x[en]
                edy = ppy - e_y[en]
                edd = math.sqrt(edx * edx + edy * edy) + 0.01
                if e_st[en] == 0:
                    if e_t[en] % 10 == 0 and edd < 900:
                        line_of_sight(e_s[en], e_x[en], e_y[en], sec_f[e_s[en]] + 40, ppx, ppy, eye)
                        if los == 1:
                            e_st[en] = 1
                            if et == 1:
                                start_sound("growl")
                            elif et == 2:
                                start_sound("wail")
                            elif et == 6:
                                start_sound("screech")
                            elif et == 14:
                                start_sound("rattle")
                            elif et == 15:
                                start_sound("knight")
                                show_msg("THE BONE KNIGHT RISES!")
                            else:
                                start_sound("laugh")
                                show_msg("SO. YOU KILLED MY SERVANT...")
                elif e_pain[en] == 0:
                    if et == 1:
                        ghoul_ai(en, edx, edy, edd)
                    elif et == 2:
                        wraith_ai(en, edx, edy, edd)
                    elif et == 6:
                        bat_ai(en, edx, edy, edd)
                    elif et == 14:
                        skel_ai(en, edx, edy, edd)
                    elif et == 15:
                        knight_ai(en, edx, edy, edd)
                    else:
                        boss_ai(en, edx, edy, edd)
        en += 1

@no_refresh
def ghoul_ai(ga, gdx, gdy, gdd):
    if gdd < 40:
        if e_cd[ga] == 0:
            e_cd[ga] = 30
            hurt_player(8)
    else:
        enemy_step(ga, gdx / gdd * 2.3, gdy / gdd * 2.3)

# Skeleton soldiers march at you and hack with their swords
@no_refresh
def skel_ai(ka, kdx, kdy, kdd):
    if kdd < 46:
        if e_cd[ka] == 0:
            e_cd[ka] = 40
        if e_cd[ka] == 28:
            hurt_player(10)
            start_sound("clang")
    elif e_cd[ka] < 26:
        enemy_step(ka, kdx / kdd * 2.1, kdy / kdd * 2.1)

# The Bone Knight: slow, armoured; charges when you keep your distance, cleaves when close
@no_refresh
def knight_ai(na, ndx, ndy, ndd):
    global nspd
    if ndd < 70:
        if e_cd[na] == 0:
            e_cd[na] = 54
        if e_cd[na] == 34:
            hurt_player(16)
            start_sound("clang")
    elif e_cd[na] < 26:
        nspd = 1.9
        if ndd > 260:
            nspd = 3.8
        enemy_step(na, ndx / ndd * nspd, ndy / ndd * nspd)

@no_refresh
def wraith_ai(wa, wdx, wdy, wdd):
    global wwant
    wwant = 1
    if wdd < 200:
        wwant = -1
    elif wdd < 300:
        wwant = 0
    if wwant != 0:
        enemy_step(wa, wdx / wdd * 1.6 * wwant, wdy / wdd * 1.6 * wwant)
    if e_cd[wa] == 0 and wdd < 800:
        line_of_sight(e_s[wa], e_x[wa], e_y[wa], sec_f[e_s[wa]] + 40, ppx, ppy, eye)
        if los == 1:
            e_cd[wa] = 80
            fire_orb(wa, 0, 0, 6)
            start_sound("orb")

# Bats flutter straight at you, weaving from side to side
@no_refresh
def bat_ai(ba, bdx, bdy, bdd):
    global bwv
    if bdd < 28:
        if e_cd[ba] == 0:
            e_cd[ba] = 25
            hurt_player(4)
    else:
        bwv = math.sin(e_t[ba] * 14) * 0.9
        enemy_step(ba, bdx / bdd * 3.6 - bdy / bdd * bwv * 3, bdy / bdd * 3.6 + bdx / bdd * bwv * 3)

# The vampire butler: keeps his distance, casts blood bolts, vanishes and calls his bats
@no_refresh
def boss_ai(va, vdx, vdy, vdd):
    global vwant, vbest, vfar, vm, vmd, vp, summoned, nkill
    e_dt[va] = e_dt[va] + 1
    vwant = 1
    if vdd < 180:
        vwant = -1
    elif vdd < 300:
        vwant = 0
    if vwant != 0 and e_cd[va] < 70:
        enemy_step(va, vdx / vdd * 2 * vwant, vdy / vdd * 2 * vwant)
    if e_cd[va] == 0 and vdd < 900:
        line_of_sight(e_s[va], e_x[va], e_y[va], sec_f[e_s[va]] + 50, ppx, ppy, eye)
        if los == 1:
            e_cd[va] = 95
            fire_orb(va, -12, 1, 6.5)
            fire_orb(va, 0, 1, 6.5)
            fire_orb(va, 12, 1, 6.5)
            start_sound("orb")
    if e_dt[va] > 300 and len(bm_x) > 0:
        e_dt[va] = 0
        vbest = 0
        vfar = -1
        vm = 0
        for _ in range(len(bm_x)):
            vmd = abs(bm_x[vm] - ppx) + abs(bm_y[vm] - ppy)
            if vmd > vfar:
                vfar = vmd
                vbest = vm
            vm += 1
        vp = 0
        for _ in range(3):
            f_x.append(e_x[va])
            f_y.append(e_y[va])
            f_z.append(sec_f[e_s[va]] + 10 + vp * 22)
            f_s.append(e_s[va])
            f_t.append(0)
            vp += 1
        e_x[va] = bm_x[vbest]
        e_y[va] = bm_y[vbest]
        e_s[va] = bm_s[vbest]
        start_sound("teleport")
    if e_hp[va] < 300 and summoned < 6 and e_t[va] % 240 == 0:
        summoned += 2
        nkill += 2
        spawn_thing(6, e_x[va] + 10, e_y[va], e_s[va], 10)
        e_st[len(e_st) - 1] = 1
        spawn_thing(6, e_x[va] - 10, e_y[va], e_s[va], 10)
        e_st[len(e_st) - 1] = 1
        start_sound("screech")
        show_msg("RISE, MY CHILDREN!")

# An orb (kind 0, green) or blood bolt (kind 1, red) from monster fo, turned fang degrees off target
@no_refresh
def fire_orb(fo, fang, fkind, fspd):
    global fdx, fdy, fdd, fca, fsa
    fdx = ppx - e_x[fo]
    fdy = ppy - e_y[fo]
    fdd = math.sqrt(fdx * fdx + fdy * fdy) + 0.01
    fca = math.cos(fang)
    fsa = math.sin(fang)
    o_x.append(e_x[fo])
    o_y.append(e_y[fo])
    o_dx.append((fdx * fca - fdy * fsa) / fdd * fspd)
    o_dy.append((fdx * fsa + fdy * fca) / fdd * fspd)
    o_s.append(e_s[fo])
    o_z.append(sec_f[e_s[fo]] + 36)
    o_on.append(1)
    o_k.append(fkind)

@no_refresh
def update_orbs():
    global oo, mv_x, mv_y, mv_s, mv_r
    oo = 0
    for _ in range(len(o_x)):
        if o_on[oo] == 1:
            mv_x = o_x[oo]
            mv_y = o_y[oo]
            mv_s = o_s[oo]
            mv_r = 4
            move_to(o_x[oo] + o_dx[oo], o_y[oo] + o_dy[oo])
            if mv_ok == 0:
                o_on[oo] = 0
            else:
                o_x[oo] = mv_nx
                o_y[oo] = mv_ny
                o_s[oo] = mv_ns
                if abs(o_x[oo] - ppx) < 18 and abs(o_y[oo] - ppy) < 18:
                    o_on[oo] = 0
                    if o_k[oo] == 1:
                        hurt_player(12)
                    else:
                        hurt_player(10)
        oo += 1
