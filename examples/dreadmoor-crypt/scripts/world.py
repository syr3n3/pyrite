# pyrite: sprite=Game
# Doors, things to pick up, traps and messages.

@no_refresh
def use_door():
    global uw, un, umx, umy
    uw = sec_wf[psec]
    for _ in range(sec_wf[psec] + sec_wn[psec] - sec_wf[psec]):
        un = wall_n[uw]
        if un >= 0:
            if sec_door[un] > 0 and door_open[un] == 0:
                umx = (vx[wall_a[uw]] + vx[wall_b[uw]]) / 2 - ppx
                umy = (vy[wall_a[uw]] + vy[wall_b[uw]]) / 2 - ppy
                if umx * umx + umy * umy < 90 * 90:
                    if sec_door[un] == 1 or sec_door[un] == 3:
                        door_open[un] = 1
                        start_sound("door")
                    elif sec_door[un] == 2:
                        if has_red == 1:
                            door_open[un] = 1
                            start_sound("door")
                            show_msg("THE RED SEAL OPENS")
                        elif msgt < 20:
                            show_msg("YOU NEED THE RED KEY")
                    elif msgt < 20:
                        show_msg("SEALED. SOMETHING HERE MUST DIE.")
        uw += 1

@no_refresh
def pickup_items():
    global pi, pt, hp, ammo, shells, armor, has_red, face_t, face_k, oil, has_sg, smag, weapon, wrel
    pi = 0
    for _ in range(len(e_type)):
        pt = e_type[pi]
        if (pt == 3 or pt == 4 or pt == 8 or pt == 9 or pt == 10 or pt == 11 or pt == 16) and e_hp[pi] >= 0:
            if abs(e_x[pi] - ppx) < 26 and abs(e_y[pi] - ppy) < 26:
                if pt == 3 and hp < 100:
                    hp += 25
                    if hp > 100:
                        hp = 100
                    e_hp[pi] = -1
                    show_msg("HOLY WATER +25")
                    start_sound("pickup")
                elif pt == 4 and ammo < 99:
                    ammo += 8
                    if ammo > 99:
                        ammo = 99
                    e_hp[pi] = -1
                    show_msg("BULLETS +8")
                    start_sound("pickup")
                elif pt == 8 and shells < 50:
                    shells += 6
                    if shells > 50:
                        shells = 50
                    e_hp[pi] = -1
                    show_msg("SHELLS +6")
                    start_sound("pickup")
                elif pt == 9 and armor < 100:
                    armor = 100
                    e_hp[pi] = -1
                    show_msg("BLESSED ARMOUR!")
                    start_sound("pickup")
                elif pt == 10:
                    has_red = 1
                    e_hp[pi] = -1
                    show_msg("YOU FOUND THE RED KEY")
                    start_sound("key")
                    face_t = 30
                    face_k = 2
                elif pt == 16 and oil < 100:
                    oil += 40
                    if oil > 100:
                        oil = 100
                    e_hp[pi] = -1
                    show_msg("LAMP OIL +40")
                    start_sound("oil")
                elif pt == 11:
                    shells += 8
                    if shells > 50:
                        shells = 50
                    e_hp[pi] = -1
                    if has_sg == 0:
                        has_sg = 1
                        smag = 2
                        weapon = 3
                        wrel = 0
                        show_msg("A DOUBLE BARREL SHOTGUN! (3)")
                        face_t = 40
                        face_k = 2
                    else:
                        show_msg("SHELLS +8")
                    start_sound("key")
        pi += 1

@no_refresh
def show_msg(st):
    global msg, msgt
    msg = st
    msgt = 60

@no_refresh
def update_world():
    global oil, lant, dark, dsi, ci, cs, cph, clow, secrets
    if lant == 1:
        oil -= 0.04
        if oil <= 0:
            oil = 0
            lant = 0
            show_msg("YOUR LANTERN SPUTTERS OUT...")
            start_sound("lantern")
    dark = 2
    if lant == 1:
        dark = 0
        if oil < 15:
            dark = 1
    dsi = 0
    for _ in range(len(sec_door)):
        if door_open[dsi] == 1 and sec_c[dsi] < sec_doorh[dsi]:
            sec_c[dsi] = sec_c[dsi] + 4
            if sec_c[dsi] > sec_doorh[dsi]:
                sec_c[dsi] = sec_doorh[dsi]
        dsi += 1
    ci = 0
    for _ in range(len(cr_list)):
        cs = cr_list[ci]
        cph = (tick + ci * 40) % 150
        clow = sec_f[cs] + 22
        if cph >= 50 and cph < 70:
            sec_c[cs] = sec_c[cs] - 5
            if sec_c[cs] < clow:
                sec_c[cs] = clow
        elif cph >= 90:
            sec_c[cs] = sec_c[cs] + 2
            if sec_c[cs] > sec_c0[cs]:
                sec_c[cs] = sec_c0[cs]
        if cph == 50 and abs(vx[wall_a[sec_wf[cs]]] - ppx) + abs(vy[wall_a[sec_wf[cs]]] - ppy) < 600:
            start_sound("crush")
        if psec == cs and sec_c[cs] - sec_f[cs] < 60 and tick % 6 == 0:
            hurt_player(5)
        ci += 1
    if sec_kind[psec] == 1 and tick % 18 == 0 and eye < sec_f[psec] + 50:
        hurt_player(5)
        start_sound("spike")
    if sec_kind[psec] == 3 and sec_got[psec] == 0:
        sec_got[psec] = 1
        secrets += 1
        show_msg("YOU FOUND A SECRET!")
        start_sound("secret")
