# pyrite: sprite=Game
# Draws monsters and things in the rooms, hidden by the walls in front of them.
import math

# Every monster, item, orb and blood puff in sector ss, recorded far-to-near for this visit
@no_refresh
def sector_sprites(ss):
    global ss0, sv, st2, szb, scs, sdf, kstrike, so, sq, si, sj
    ss0 = len(sp_x)
    sv = 0
    for _ in range(len(e_type)):
        st2 = e_type[sv]
        if e_s[sv] == ss and (e_hp[sv] >= 0 or st2 == 1 or st2 == 2 or st2 == 6 or st2 == 7 or st2 == 14 or st2 == 15):
            szb = sec_f[ss]
            if st2 == 1:
                scs = 89
                if e_hp[sv] <= 0:
                    sdf = math.floor(e_dt[sv] / 5)
                    if sdf > 3:
                        sdf = 3
                    scs = 96 + sdf
                elif e_pain[sv] > 0:
                    scs = 95
                elif e_cd[sv] > 25:
                    scs = 93
                elif e_cd[sv] > 18:
                    scs = 94
                elif e_st[sv] == 1:
                    scs = 89 + math.floor(e_t[sv] / 6) % 4
                add_sprite(e_x[sv], e_y[sv], szb, 1.25, 56, 40, scs, 0, ss)
            elif st2 == 2:
                scs = 100 + math.floor(e_t[sv] / 8) % 4
                szb = szb + 8 + math.sin(e_t[sv] * 6) * 4
                if e_hp[sv] <= 0:
                    sdf = math.floor(e_dt[sv] / 6)
                    szb = sec_f[ss] + 8
                    scs = -1
                    if sdf < 4:
                        scs = 107 + sdf
                elif e_pain[sv] > 0:
                    scs = 106
                elif e_cd[sv] > 73:
                    scs = 104
                elif e_cd[sv] > 66:
                    scs = 105
                if scs > 0:
                    add_sprite(e_x[sv], e_y[sv], szb, 1.25, 56, 40, scs, 0, ss)
            elif st2 == 6:
                scs = 122 + math.floor(e_t[sv] / 3) % 3
                szb = szb + 30 + math.sin(e_t[sv] * 9) * 6
                if e_hp[sv] <= 0:
                    scs = 126
                    szb = sec_f[ss]
                elif e_pain[sv] > 0:
                    scs = 125
                add_sprite(e_x[sv], e_y[sv], szb, 1.3, 16, 24, scs, 0, ss)
            elif st2 == 7:
                scs = 127 + math.floor(e_t[sv] / 10) % 2
                szb = szb + 4 + math.sin(e_t[sv] * 4) * 3
                if e_hp[sv] <= 0:
                    sdf = math.floor(e_dt[sv] / 8)
                    szb = sec_f[ss]
                    scs = 131 + 3
                    if sdf < 4:
                        scs = 131 + sdf
                elif e_pain[sv] > 0:
                    scs = 130
                elif e_cd[sv] > 70:
                    scs = 129
                add_sprite(e_x[sv], e_y[sv], szb, 1.7, 56, 40, scs, 0, ss)
            elif st2 == 14 or st2 == 15:
                scs = 135
                kstrike = 28
                if st2 == 15:
                    kstrike = 34
                if e_hp[sv] <= 0:
                    sdf = math.floor(e_dt[sv] / 6)
                    if sdf > 3:
                        sdf = 3
                    scs = 140 + sdf
                elif e_pain[sv] > 0:
                    scs = 139
                elif e_cd[sv] > kstrike:
                    scs = 137
                elif e_cd[sv] > kstrike - 10:
                    scs = 138
                elif e_st[sv] == 1:
                    scs = 135 + math.floor(e_t[sv] / 9) % 2
                if st2 == 15:
                    add_sprite(e_x[sv], e_y[sv], szb, 2.3, 56, 40, scs, 0, ss)
                else:
                    add_sprite(e_x[sv], e_y[sv], szb, 1.25, 56, 40, scs, 0, ss)
            elif st2 == 16:
                add_sprite(e_x[sv], e_y[sv], szb, 1.3, 18, 14, 144, 0, ss)
            elif st2 == 3:
                add_sprite(e_x[sv], e_y[sv], szb, 1.2, 16, 16, 111 + math.floor(tick / 12) % 2, 0, ss)
            elif st2 == 4:
                add_sprite(e_x[sv], e_y[sv], szb, 1.2, 16, 16, 113, 0, ss)
            elif st2 == 5:
                add_sprite(e_x[sv], e_y[sv], szb, 1.3, 24, 12, 116 + (math.floor(tick / 4) + sv) % 3, 1, ss)
            elif st2 == 8:
                add_sprite(e_x[sv], e_y[sv], szb, 1.2, 16, 16, 147, 0, ss)
            elif st2 == 9:
                add_sprite(e_x[sv], e_y[sv], szb + math.sin(tick * 6) * 2 + 2, 1.3, 16, 16, 148, 0, ss)
            elif st2 == 10:
                add_sprite(e_x[sv], e_y[sv], szb + math.sin(tick * 6) * 3 + 6, 1.2, 16, 16, 149, 1, ss)
            elif st2 == 11:
                add_sprite(e_x[sv], e_y[sv], szb, 1.3, 12, 28, 150, 0, ss)
            elif st2 == 13:
                add_sprite(e_x[sv], e_y[sv], szb, 1.6, 12, 16, 151, 0, ss)
        sv += 1
    so = 0
    for _ in range(len(o_x)):
        if o_on[so] == 1 and o_s[so] == ss:
            if o_k[so] == 1:
                add_sprite(o_x[so], o_y[so], o_z[so] - 7, 1.4, 10, 10, 145 + math.floor(tick / 3) % 2, 1, ss)
            else:
                add_sprite(o_x[so], o_y[so], o_z[so] - 7, 1.4, 10, 10, 114 + math.floor(tick / 3) % 2, 1, ss)
        so += 1
    sq = 0
    for _ in range(len(f_x)):
        if f_t[sq] < 9 and f_s[sq] == ss:
            add_sprite(f_x[sq], f_y[sq], f_z[sq], 1.6, 12, 12, 119 + math.floor(f_t[sq] / 3), 0, ss)
        sq += 1
    si = ss0 + 1
    for _ in range(len(sp_x) - (ss0 + 1)):
        sj = si
        while sj > ss0 and sp_d[sj - 1] < sp_d[sj]:
            swap_sprites(sj)
            sj -= 1
        si += 1

@no_refresh
def swap_sprites(sw):
    global tmp
    tmp = sp_x[sw]
    sp_x[sw] = sp_x[sw - 1]
    sp_x[sw - 1] = tmp
    tmp = sp_y[sw]
    sp_y[sw] = sp_y[sw - 1]
    sp_y[sw - 1] = tmp
    tmp = sp_z[sw]
    sp_z[sw] = sp_z[sw - 1]
    sp_z[sw - 1] = tmp
    tmp = sp_c[sw]
    sp_c[sw] = sp_c[sw - 1]
    sp_c[sw - 1] = tmp
    tmp = sp_b[sw]
    sp_b[sw] = sp_b[sw - 1]
    sp_b[sw - 1] = tmp
    tmp = sp_d[sw]
    sp_d[sw] = sp_d[sw - 1]
    sp_d[sw - 1] = tmp

# A costume standing at (ax_, ay_) with its feet at height az_; upx = world units per art pixel
@no_refresh
def add_sprite(ax_2, ay_2, az_2, upx, aph, apw, acos, aglow, asec):
    global adx, ady, adep, asc, asx, ahw, ahh, asy, ains, abr
    adx = ax_2 - ppx
    ady = ay_2 - ppy
    adep = adx * pcos + ady * psin
    if adep > 10:
        asc = FOC / adep
        asx = (adx * psin - ady * pcos) * asc
        ahw = apw * upx * asc / 2
        ahh = aph * upx * asc
        asy = HORIZ + (az_2 - eye) * asc + ahh / 2
        ains = 15
        if ahh / 2 < ains:
            ains = ahh / 2
        if ahw < ains:
            ains = ahw
        if ahh < 530 and asx + ahw > -240 + ains and asx - ahw < 240 - ains and asy + ahh / 2 > -180 + ains and asy - ahh / 2 < 180 - ains:
            sp_x.append(asx)
            sp_y.append(asy)
            sp_z.append(upx * asc * 25)
            sp_c.append(acos)
            abr = sec_light[asec] + dark + math.floor(adep / 260)
            if abr > 5:
                abr = 5
            if aglow == 1:
                abr = 0
            sp_b.append(br_tab[abr])
            sp_d.append(adep)
