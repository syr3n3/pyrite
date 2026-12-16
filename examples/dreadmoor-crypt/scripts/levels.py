# pyrite: sprite=Game
# Loads a level from the lists in assets/data and puts its monsters in place.

# Lists that the build fills with data (never cleared at run time)
def declare_data():
    tx.clear()
    txavg.clear()
    vx.clear()
    vy.clear()
    sec_wf.clear()
    sec_wn.clear()
    sec_f.clear()
    sec_c0.clear()
    sec_light.clear()
    sec_door.clear()
    sec_doorh.clear()
    sec_kind.clear()
    sec_lv.clear()
    sec_fc.clear()
    sec_cc.clear()
    sec_exit.clear()
    wall_a.clear()
    wall_b.clear()
    wall_n.clear()
    wall_t.clear()
    wall_lt.clear()
    wall_len.clear()
    th_lv.clear()
    th_type.clear()
    th_x.clear()
    th_y.clear()
    th_s.clear()

def setup_view():
    global VT, VB, HORIZ, FOC, NC, colw, lodpx, hw, hw2, c0
    VT = 180
    VB = -120
    HORIZ = 30
    FOC = 240
    NC = 80
    if quality == 1:
        NC = 120
    elif quality == 2:
        NC = 160
    colw = 480 / NC
    lodpx = colw * 1.25
    hw = colw / 2
    hw2 = colw * 0.2
    ctop.clear()
    cbot.clear()
    zbuf.clear()
    col_st.clear()
    col_sb.clear()
    col_sc.clear()
    col_u.clear()
    col_sh.clear()
    c0 = 0
    for _ in range(NC):
        ctop.append(0)
        cbot.append(0)
        zbuf.append(0)
        col_st.append(0)
        col_sb.append(0)
        col_sc.append(1)
        col_u.append(0)
        col_sh.append(0)
        c0 += 1
    br_tab.clear()
    br_tab.append(0)
    br_tab.append(-8.63)
    br_tab.append(-17.25)
    br_tab.append(-25.88)
    br_tab.append(-36.08)
    br_tab.append(-46.27)

# Player loadout carries from level to level; a death restarts the level with what you had
def new_game_stats():
    global hp, armor, ammo, rmag, shells, smag, has_sg, weapon, oil, lant, tot_time, tot_kills, tot_nkill, tot_sec, tot_nsec
    hp = 100
    armor = 0
    ammo = 16
    rmag = 8
    shells = 0
    smag = 0
    has_sg = 0
    weapon = 1
    oil = 100
    lant = 1
    tot_time = 0
    tot_kills = 0
    tot_nkill = 0
    tot_sec = 0
    tot_nsec = 0

def save_loadout():
    global sv_hp, sv_armor, sv_ammo, sv_rmag, sv_shells, sv_smag, sv_sg, sv_weapon, sv_oil
    sv_hp = hp
    sv_armor = armor
    sv_ammo = ammo
    sv_rmag = rmag
    sv_shells = shells
    sv_smag = smag
    sv_sg = has_sg
    sv_weapon = weapon
    sv_oil = oil

def restore_loadout():
    global hp, armor, ammo, rmag, shells, smag, has_sg, weapon, oil
    hp = sv_hp
    armor = sv_armor
    ammo = sv_ammo
    rmag = sv_rmag
    shells = sv_shells
    smag = sv_smag
    has_sg = sv_sg
    weapon = sv_weapon
    oil = sv_oil
    if oil < 30:
        oil = 30

def load_level():
    global nsec, s0, nkill, summoned, xm_x, xm_y, t0, tt0, ppx, ppy, psec, ehp, pang, pz, eye, has_red, wcool, wfire, wrel, hurt, bob, frame_id, kills, secrets, lv_time, tick, won, fade, face_t, face_k, dark, lmk, msgt
    sec_c.clear()
    sec_seen.clear()
    door_open.clear()
    sec_got.clear()
    cr_list.clear()
    nsec = 0
    s0 = 0
    for _ in range(len(sec_c0)):
        sec_c.append(sec_c0[s0])
        sec_seen.append(0)
        door_open.append(0)
        sec_got.append(0)
        if sec_lv[s0] == lv:
            if sec_kind[s0] == 2:
                cr_list.append(s0)
            if sec_kind[s0] == 3:
                nsec += 1
        s0 += 1
    e_type.clear()
    e_x.clear()
    e_y.clear()
    e_s.clear()
    e_hp.clear()
    e_st.clear()
    e_t.clear()
    e_pain.clear()
    e_cd.clear()
    e_dt.clear()
    f_x.clear()
    f_y.clear()
    f_z.clear()
    f_s.clear()
    f_t.clear()
    o_x.clear()
    o_y.clear()
    o_dx.clear()
    o_dy.clear()
    o_s.clear()
    o_z.clear()
    o_on.clear()
    o_k.clear()
    bm_x.clear()
    bm_y.clear()
    bm_s.clear()
    nkill = 0
    summoned = 0
    xm_x = 0
    xm_y = 0
    t0 = 0
    for _ in range(len(th_type)):
        if th_lv[t0] == lv:
            tt0 = th_type[t0]
            if tt0 == 0:
                ppx = th_x[t0]
                ppy = th_y[t0]
                psec = th_s[t0]
            elif tt0 == 12:
                bm_x.append(th_x[t0])
                bm_y.append(th_y[t0])
                bm_s.append(th_s[t0])
            elif tt0 == 17:
                xm_x = th_x[t0]
                xm_y = th_y[t0]
            else:
                ehp = 0
                if tt0 == 1:
                    ehp = 30
                elif tt0 == 2:
                    ehp = 45
                elif tt0 == 6:
                    ehp = 10
                elif tt0 == 7:
                    ehp = 420
                elif tt0 == 14:
                    ehp = 40
                elif tt0 == 15:
                    ehp = 260
                if ehp > 0:
                    nkill += 1
                spawn_thing(tt0, th_x[t0], th_y[t0], th_s[t0], ehp)
        t0 += 1
    pang = 90
    pz = sec_f[psec]
    eye = pz + 44
    has_red = 0
    wcool = 0
    wfire = 0
    wrel = 0
    hurt = 0
    bob = 0
    frame_id = 0
    kills = 0
    secrets = 0
    lv_time = 0
    tick = 0
    won = 0
    fade = 30
    face_t = 0
    face_k = 0
    dark = 0
    lmk = 0
    if lv == 0:
        show_msg("LEVEL 1: THE CRYPT GATE")
    elif lv == 1:
        show_msg("LEVEL 2: THE CATACOMBS")
    elif lv == 2:
        show_msg("LEVEL 3: THE BONE PITS")
    elif lv == 3:
        show_msg("LEVEL 4: HALL OF THE BONE KNIGHT")
    elif lv == 4:
        show_msg("LEVEL 5: THE CHAPEL OF ASH")
    elif lv == 5:
        show_msg("LEVEL 6: THE BLOOD CISTERNS")
    elif lv == 6:
        show_msg("LEVEL 7: THE DEEP DARK")
    else:
        show_msg("LEVEL 8: THE MASTER'S TOMB")
    msgt = 100

@no_refresh
def spawn_thing(nt, nx, ny, ns, nhp):
    e_type.append(nt)
    e_x.append(nx)
    e_y.append(ny)
    e_s.append(ns)
    e_hp.append(nhp)
    e_st.append(0)
    e_t.append(pick_random(0, 30))
    e_pain.append(0)
    e_cd.append(0)
    e_dt.append(0)
