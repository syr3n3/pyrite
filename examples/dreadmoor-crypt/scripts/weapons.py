# pyrite: sprite=Game
# The revolver and the shotgun: reloading, firing and what a shot hits.
import math

# Revolver: 8 in the cylinder; shotgun: 2 in the barrels, 1 second between shots; stake: never runs out.
# Wfire counts down a shot's animation, wrel a reload's.
@no_refresh
def weapon_tick():
    global wrel, rl_n, rmag, ammo, smag, shells
    if wrel > 0:
        wrel -= 1
        if weapon == 1:
            if wrel == 30:
                start_sound("rv_open")
            if wrel == 16:
                rl_n = 8 - rmag
                if rl_n > ammo:
                    rl_n = ammo
                rmag += rl_n
                ammo += 0 - rl_n
                start_sound("rv_load")
            if wrel == 4:
                start_sound("rv_close")
        elif weapon == 3:
            if wrel == 44:
                start_sound("sg_open")
            if wrel == 18:
                rl_n = 2 - smag
                if rl_n > shells:
                    rl_n = shells
                smag += rl_n
                shells += 0 - rl_n
                start_sound("sg_load")
            if wrel == 6:
                start_sound("sg_close")
    elif wcool == 0 and wfire == 0:
        if weapon == 3 and smag == 0 and shells > 0:
            start_reload()
        elif weapon == 1 and rmag == 0 and ammo > 0:
            start_reload()
    if weapon == 3 and wfire == 14:
        start_sound("cock")

@no_refresh
def start_reload():
    global wrel
    if weapon == 1 and rmag < 8 and ammo > 0:
        wrel = 45
    elif weapon == 3 and smag < 2 and shells > 0:
        wrel = 56

@no_refresh
def attack():
    global weapon, hc, hs, smag, wcool, wfire, he, hdx, hdy, halong, hperp, hspread, hdmg, rmag, reach, dmg, hbest, hdist, hwk
    if weapon == 1 and rmag <= 0:
        if ammo > 0:
            start_reload()
        else:
            weapon = 2
            if has_sg == 1 and smag + shells > 0:
                weapon = 3
            show_msg("OUT OF BULLETS!")
        return
    if weapon == 3 and smag <= 0:
        if shells > 0:
            start_reload()
        else:
            weapon = 2
            if rmag + ammo > 0:
                weapon = 1
            show_msg("OUT OF SHELLS!")
        return
    hc = math.cos(pang)
    hs = math.sin(pang)
    if weapon == 3:
        smag -= 1
        wcool = 30
        wfire = 30
        start_sound("shotgun")
        he = 0
        for _ in range(len(e_type)):
            if e_hp[he] > 0 and (e_type[he] == 1 or e_type[he] == 2 or e_type[he] == 6 or e_type[he] == 7 or e_type[he] == 14 or e_type[he] == 15):
                hdx = e_x[he] - ppx
                hdy = e_y[he] - ppy
                halong = hdx * hc + hdy * hs
                hperp = hdx * hs - hdy * hc
                hspread = 14 + halong * 0.14
                if halong > 0 and halong < 700 and hperp < hspread and hperp > 0 - hspread:
                    line_of_sight(psec, ppx, ppy, eye - 8, e_x[he], e_y[he], sec_f[e_s[he]] + 32)
                    if los == 1:
                        hdmg = 48 - halong / 20
                        if hdmg < 8:
                            hdmg = 8
                        apply_hit(he, hdmg)
            he += 1
    else:
        if weapon == 1:
            rmag -= 1
            wcool = 12
            wfire = 10
            start_sound("shot")
            reach = 2000
            dmg = 15
        else:
            wcool = 20
            wfire = 20
            start_sound("stab")
            reach = 64
            dmg = 22
        hbest = -1
        hdist = reach
        he = 0
        for _ in range(len(e_type)):
            if e_hp[he] > 0 and (e_type[he] == 1 or e_type[he] == 2 or e_type[he] == 6 or e_type[he] == 7 or e_type[he] == 14 or e_type[he] == 15):
                hdx = e_x[he] - ppx
                hdy = e_y[he] - ppy
                halong = hdx * hc + hdy * hs
                hperp = hdx * hs - hdy * hc
                if halong > 0 and halong < hdist and hperp < 22 and hperp > -22:
                    line_of_sight(psec, ppx, ppy, eye - 8, e_x[he], e_y[he], sec_f[e_s[he]] + 32)
                    if los == 1:
                        hbest = he
                        hdist = halong
            he += 1
        if hbest >= 0:
            apply_hit(hbest, dmg)
    if weapon != 2:
        hwk = 0
        for _ in range(len(e_type)):
            if e_st[hwk] == 0 and e_hp[hwk] > 0:
                if abs(e_x[hwk] - ppx) + abs(e_y[hwk] - ppy) < 700:
                    e_st[hwk] = 1
            hwk += 1

@no_refresh
def apply_hit(ah, admg):
    global admg3, hfx, hfy, hfd, kills, face_t, face_k, bd
    admg3 = admg
    if e_type[ah] == 7 and weapon == 2:
        admg3 = admg * 3
    if e_type[ah] == 15:
        admg3 = admg * 0.6
        if weapon == 2:
            admg3 = admg * 1.5
    hfx = ppx - e_x[ah]
    hfy = ppy - e_y[ah]
    hfd = math.sqrt(hfx * hfx + hfy * hfy) + 0.01
    f_x.append(e_x[ah] + hfx / hfd * 8)
    f_y.append(e_y[ah] + hfy / hfd * 8)
    f_z.append(sec_f[e_s[ah]] + 30 + pick_random(0, 12))
    f_s.append(e_s[ah])
    f_t.append(0)
    e_hp[ah] = e_hp[ah] - admg3
    e_pain[ah] = 8
    if e_type[ah] == 7 or e_type[ah] == 15:
        e_pain[ah] = 3
    e_st[ah] = 1
    if e_hp[ah] <= 0:
        kills += 1
        e_dt[ah] = 0
        if e_type[ah] == 7 or e_type[ah] == 15:
            if e_type[ah] == 7:
                start_sound("vdie")
                show_msg("THE MASTER BURNS! THE SEAL BREAKS.")
            else:
                start_sound("kill")
                show_msg("THE BONE KNIGHT FALLS! THE WAY OPENS.")
            face_t = 40
            face_k = 2
            bd = 0
            for _ in range(len(sec_door)):
                if sec_door[bd] == 4 and sec_lv[bd] == lv:
                    door_open[bd] = 1
                    start_sound("door")
                bd += 1
        else:
            start_sound("kill")
    elif e_type[ah] == 6:
        start_sound("screech")
    elif e_type[ah] == 14 or e_type[ah] == 15:
        start_sound("clang")
    else:
        start_sound("growl")
