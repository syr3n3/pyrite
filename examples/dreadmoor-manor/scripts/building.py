# pyrite: sprite=Game
# Builds a new manor: rooms, hallways, locked doors, secrets and traps.
import math

@no_refresh
def make_manor():
    global gen_ok, act, wdead, cur_room, ldir, sfx, sfy, spfound, sp1, lr, btx, bty, sp2, bx, by, bstun, was_night, night_now
    gen_ok = 0
    while gen_ok == 0:
        generate()
    act = 1
    wdead = 0
    cur_room = start_room
    ldir = pdir * 2
    bfs_from_player()
    sfx = 0
    sfy = 0
    if pdir == 0:
        sfy = -1
    elif pdir == 1:
        sfx = 1
    elif pdir == 2:
        sfy = 1
    else:
        sfx = -1
    compute_vis()
    spfound = 0
    sp1 = 0
    for _ in range(800):
        lr = pick_random(0, W * H - 1)
        if seen[lr] == bfs_id and dist[lr] >= 3 and dist[lr] <= 8 and vis[lr] >= vis_id:
            if spfound < 2 and (spfound == 0 or not (lr % W - math.floor(px / 32)) * sfx + (math.floor(lr / W) - math.floor(py / 32)) * sfy < 4):
                btx = lr % W
                bty = math.floor(lr / W)
                if not (lr % W - math.floor(px / 32)) * sfx + (math.floor(lr / W) - math.floor(py / 32)) * sfy < 4:
                    spfound = 2
                else:
                    spfound = 1
        sp1 += 1
    if spfound == 0:
        sp2 = 0
        for _ in range(800):
            lr = pick_random(0, W * H - 1)
            if seen[lr] == bfs_id and dist[lr] >= 4 and dist[lr] <= 8:
                btx = lr % W
                bty = math.floor(lr / W)
                spfound = 1
            sp2 += 1
    bx = btx * 32 + 16
    by = bty * 32 + 16
    bstun = 50
    was_night = 1
    night_now = 1

@no_refresh
def generate():
    global g1, vis_id, vis_dirty, map_w, map_h, g6, mbx0, mby0, mbx1, mby1, sketch, sk_prev, sk_need, bfs_id, g2, sdone, start_room, cur, ccx, ccy, nxt, rqh, rc, rcd, g10, deg, gen_ok, best, chamber_room, g11, study_room, treasury_room, g3, ex1, lk1, g5, tmp, dk_i, g7, ft2, mw, mh, rwv, rhv, ox, oy, shp, corner, cutw, cuth, fcode, g8, g9, cutme, pl, plx, ply, h1, ecx, ecy, sr, exit_idx, entry_idx, pdir, h2, nwall, wy3, wx3, h4, idx_crowbar, hs_done, h11, hroom, hsx, idx_bigsafe, idx_studykey, idx_vaultkey, h8, vki, code, h9, vdone, h10, vax, vi2, h5, wa_on, wa_cd, wa_hear, wa_run, wa_face, wa_st, wa_s, pa_i, pa_cd, pa_l, pl_i, pl_t, pa_f, pa_gone, pa_had, balert, last_ct, rjig, px, py, btx, bty, bx, by, bdir
    tiles.clear()
    obj.clear()
    loot.clear()
    seen.clear()
    dist.clear()
    roomid.clear()
    vis.clear()
    mapped.clear()
    creak.clear()
    mimic.clear()
    ptr.clear()
    rugt.clear()
    secx.clear()
    secy.clear()
    g1 = 0
    for _ in range(W * H):
        tiles.append(1)
        obj.append(0)
        loot.append(0)
        seen.append(0)
        dist.append(0)
        roomid.append(-1)
        vis.append(0)
        mapped.append(0)
        creak.append(0)
        mimic.append(0)
        ptr.append(0)
        rugt.append(0)
        g1 += 1
    vis_id = 1
    vis_dirty = 1
    mk_x.clear()
    mk_y.clear()
    mk_t.clear()
    map_w = W
    map_h = H
    rlab.clear()
    g6 = 0
    for _ in range(RW * RH):
        rlab.append(0)
        g6 += 1
    mbx0 = 9999
    mby0 = 9999
    mbx1 = -1
    mby1 = -1
    sketch = 0
    sk_prev = -2
    sk_need = 0
    bfs_id = 0
    rvis.clear()
    dright.clear()
    ddown.clear()
    rdist.clear()
    g2 = 0
    for _ in range(RW * RH):
        rvis.append(0)
        dright.append(0)
        ddown.append(0)
        rdist.append(-1)
        g2 += 1
    sdone = 0
    while sdone == 0:
        rnd(RW * RH)
        if r % RW == 0 or r % RW == RW - 1 or math.floor(r / RW) == 0 or math.floor(r / RW) == RH - 1:
            start_room = r
            sdone = 1
    stack.clear()
    stack.append(start_room)
    rvis[start_room] = 1
    while len(stack) > 0:
        cur = stack[len(stack) - 1]
        ccx = cur % RW
        ccy = math.floor(cur / RW)
        nb.clear()
        if ccx > 0:
            if rvis[cur - 1] == 0:
                nb.append(cur - 1)
        if ccx < RW - 1:
            if rvis[cur + 1] == 0:
                nb.append(cur + 1)
        if ccy > 0:
            if rvis[cur - RW] == 0:
                nb.append(cur - RW)
        if ccy < RH - 1:
            if rvis[cur + RW] == 0:
                nb.append(cur + RW)
        if len(nb) == 0:
            del stack[-1]
        else:
            rnd(len(nb))
            nxt = nb[r]
            link(cur, nxt)
            rvis[nxt] = 1
            stack.append(nxt)
    rq.clear()
    rq.append(start_room)
    rdist[start_room] = 0
    rqh = 0
    while rqh < len(rq):
        rc = rq[rqh]
        rqh += 1
        rcd = rdist[rc] + 1
        if rc % RW < RW - 1:
            if dright[rc] == 1:
                rvisit(rc + 1, rcd)
        if rc % RW > 0:
            if dright[rc - 1] == 1:
                rvisit(rc - 1, rcd)
        if math.floor(rc / RW) < RH - 1:
            if ddown[rc] == 1:
                rvisit(rc + RW, rcd)
        if math.floor(rc / RW) > 0:
            if ddown[rc - RW] == 1:
                rvisit(rc - RW, rcd)
    leaves.clear()
    g10 = 0
    for _ in range(RW * RH):
        deg = dright[g10] + ddown[g10]
        if g10 % RW > 0:
            deg += dright[g10 - 1]
        if math.floor(g10 / RW) > 0:
            deg += ddown[g10 - RW]
        if deg == 1 and g10 != start_room:
            leaves.append(g10)
        g10 += 1
    if len(leaves) < 3:
        gen_ok = 0
        return
    gen_ok = 1
    best = -1
    chamber_room = 0
    g11 = 0
    for _ in range(len(leaves)):
        if rdist[leaves[g11]] > best:
            best = rdist[leaves[g11]]
            chamber_room = leaves[g11]
        g11 += 1
    study_room = chamber_room
    while study_room == chamber_room:
        rnd(len(leaves))
        study_room = leaves[r]
    treasury_room = chamber_room
    while treasury_room == chamber_room or treasury_room == study_room:
        rnd(len(leaves))
        treasury_room = leaves[r]
    g3 = 0
    for _ in range(14):
        rnd(RW * RH)
        ex1 = r
        rnd(2)
        if r == 0:
            if ex1 % RW < RW - 1:
                is_locked(ex1)
                lk1 = lk
                is_locked(ex1 + 1)
                if lk1 == 0 and lk == 0:
                    dright[ex1] = 1
        elif math.floor(ex1 / RW) < RH - 1:
            is_locked(ex1)
            lk1 = lk
            is_locked(ex1 + RW)
            if lk1 == 0 and lk == 0:
                ddown[ex1] = 1
        g3 += 1
    deck.clear()
    deck.append(5)
    deck.append(5)
    deck.append(6)
    deck.append(6)
    deck.append(7)
    deck.append(7)
    deck.append(3)
    deck.append(3)
    deck.append(8)
    deck.append(8)
    deck.append(9)
    deck.append(9)
    deck.append(9)
    deck.append(2)
    deck.append(2)
    deck.append(2)
    deck.append(2)
    deck.append(2)
    deck.append(2)
    deck.append(1)
    deck.append(1)
    deck.append(1)
    deck.append(1)
    deck.append(1)
    deck.append(1)
    deck.append(1)
    g5 = 25
    while g5 > 0:
        rnd(g5 + 1)
        tmp = deck[g5]
        deck[g5] = deck[r]
        deck[r] = tmp
        g5 -= 1
    rtype.clear()
    dk_i = 0
    g6 = 0
    for _ in range(RW * RH):
        if g6 == start_room:
            rtype.append(0)
        elif g6 == study_room:
            rtype.append(4)
        elif g6 == treasury_room:
            rtype.append(10)
        elif g6 == chamber_room:
            rtype.append(11)
        else:
            rtype.append(deck[dk_i])
            dk_i += 1
        g6 += 1
    rox.clear()
    roy.clear()
    rww.clear()
    rhh.clear()
    g7 = 0
    for _ in range(RW * RH):
        ft2 = rtype[g7]
        mw = 5
        mh = 4
        if ft2 == 3 or ft2 == 6:
            mw = 7
            mh = 6
        elif ft2 == 0 or ft2 == 4 or ft2 == 5 or ft2 == 8 or ft2 >= 10:
            mw = 7
            mh = 5
        rnd(CW - 2 - mw)
        rwv = mw + r
        rnd(CH - 2 - mh)
        rhv = mh + r
        rnd(CW - 2 - rwv)
        ox = g7 % RW * CW + 2 + r
        rnd(CH - 2 - rhv)
        oy = math.floor(g7 / RW) * CH + 2 + r
        rox.append(ox)
        roy.append(oy)
        rww.append(rwv)
        rhh.append(rhv)
        shp = 0
        if ft2 != 0 and ft2 != 4 and ft2 < 10:
            rnd(10)
            if r < 4 and rwv >= 6 and rhv >= 5:
                shp = 1
            elif r >= 7 and rwv >= 9 and rhv >= 7:
                shp = 2
        rnd(2)
        corner = r
        cutw = math.floor(rwv / 3) + 1
        cuth = math.floor(rhv / 2)
        fcode = 15 + fstyle[ft2]
        g8 = 0
        for _ in range(rhv):
            g9 = 0
            for _ in range(rwv):
                cutme = 0
                if shp == 1 and g8 >= rhv - cuth:
                    if corner == 0 and g9 >= rwv - cutw:
                        cutme = 1
                    if corner == 1 and g9 < cutw:
                        cutme = 1
                if cutme == 0:
                    tiles[(oy + g8) * W + ox + g9] = fcode
                    roomid[(oy + g8) * W + ox + g9] = g7
                g9 += 1
            g8 += 1
        if shp == 2:
            pl = 0
            for _ in range(4):
                plx = ox + 2
                if pl % 2 == 1:
                    plx = ox + rwv - 3
                ply = oy + 2
                if pl > 1:
                    ply = oy + rhv - 3
                tiles[ply * W + plx] = 1
                roomid[ply * W + plx] = -1
                pl += 1
        g7 += 1
    h1 = 0
    for _ in range(RW * RH):
        if dright[h1] == 1:
            hallway(h1, h1 + 1, 0)
        if ddown[h1] == 1:
            hallway(h1, h1 + RW, 1)
        h1 += 1
    ecx = start_room % RW
    ecy = math.floor(start_room / RW)
    sr = start_room
    if ecy == 0:
        exit_idx = (roy[sr] - 1) * W + rox[sr] + math.floor(rww[sr] / 2)
        entry_idx = exit_idx + W
        pdir = 2
    elif ecy == RH - 1:
        exit_idx = (roy[sr] + rhh[sr]) * W + rox[sr] + math.floor(rww[sr] / 2)
        entry_idx = exit_idx - W
        pdir = 0
    elif ecx == 0:
        exit_idx = (roy[sr] + math.floor(rhh[sr] / 2)) * W + rox[sr] - 1
        entry_idx = exit_idx + 1
        pdir = 1
    else:
        exit_idx = (roy[sr] + math.floor(rhh[sr] / 2)) * W + rox[sr] + rww[sr]
        entry_idx = exit_idx - 1
        pdir = 3
    if tiles[exit_idx] != 1:
        gen_ok = 0
        return
    obj[entry_idx] = -1
    tiles[exit_idx] = 26
    h2 = W
    for _ in range(W * H - W - W):
        if tiles[h2] == 1 and h2 % W > 0 and h2 % W < W - 1:
            if tiles[h2 + W] >= 15 and tiles[h2 + W] <= 24:
                if roomid[h2 + W] >= 0:
                    tiles[h2] = 4 + wstyle[rtype[roomid[h2 + W]]]
                else:
                    tiles[h2] = 10
            else:
                nwall = 0
                wy3 = 0
                for _ in range(3):
                    wx3 = 0
                    for _ in range(3):
                        if tiles[h2 + (wy3 - 1) * W + wx3 - 1] >= 15:
                            nwall = 1
                        wx3 += 1
                    wy3 += 1
                if nwall == 1:
                    tiles[h2] = 2
        h2 += 1
    scands.clear()
    lcands.clear()
    gcands.clear()
    tcands.clear()
    fcands.clear()
    vkcands.clear()
    h4 = 0
    for _ in range(RW * RH):
        furnish(h4)
        h4 += 1
    if len(fcands) == 0 or len(tcands) == 0:
        gen_ok = 0
        return
    rnd(len(tcands))
    idx_crowbar = tcands[r]
    loot[idx_crowbar] = 2
    loot[fcands[0]] = 1
    hs_done = 0
    h11 = 0
    for _ in range(200):
        if hs_done == 0:
            rnd(RW * RH)
            hroom = r
            if rtype[hroom] == 2 or rtype[hroom] == 3 or rtype[hroom] == 8:
                set_room(hroom)
                rnd(7)
                hsx = 1 + r
                rnd(5)
                put(hsx, 1 + r, 59)
                if placed == 1:
                    idx_bigsafe = pidx
                    loot[pidx] = 13
                    hs_done = 1
        h11 += 1
    if hs_done == 0:
        gen_ok = 0
        return
    idx_studykey = -1
    idx_vaultkey = -1
    h8 = 0
    for _ in range(80):
        rnd(len(vkcands))
        vki = vkcands[r]
        if loot[vki] != 1 and loot[vki] != 2:
            if idx_studykey == -1:
                idx_studykey = vki
                loot[vki] = 7
            elif idx_vaultkey == -1 and vki != idx_studykey:
                idx_vaultkey = vki
                loot[vki] = 10
        h8 += 1
    if idx_vaultkey == -1:
        gen_ok = 0
        return
    rnd(9000)
    code = 1000 + r
    vents.clear()
    h9 = 0
    for _ in range(RW * RH):
        is_locked(h9)
        if lk == 0 and h9 != start_room:
            rnd(100)
            if r < 45:
                set_room(h9)
                vdone = 0
                h10 = 0
                for _ in range(12):
                    if vdone == 0:
                        rnd(7)
                        vax = 1 + r
                        rnd(5)
                        spot(vax, 1 + r)
                        vi2 = pidx
                        if obj[vi2] == 0 and loot[vi2] == 0 and roomid[vi2] == h9:
                            obj[vi2] = 77
                            vents.append(vi2)
                            vdone = 1
                    h10 += 1
        h9 += 1
    place_secrets()
    place_hazards()
    wmap.clear()
    h5 = 0
    for _ in range(W * H):
        if obj[h5] == -1:
            obj[h5] = 0
        walkable(h5)
        wmap.append(wok)
        h5 += 1
    gen_check()
    if gen_ok == 0:
        return
    wa_on = 0
    wa_cd = pick_random(450, 800)
    wa_hear = 0
    wa_run = 0
    wa_face = 1
    wa_st = 0
    wa_s = 0
    pa_i = -1
    pa_cd = 600
    pa_l = 0
    pl_i = -1
    pl_t = 0
    pa_f = 0
    pa_gone = 0
    pa_had = 0
    balert = 0
    last_ct = -1
    rjig = 0
    px = entry_idx % W * 32 + 16
    py = math.floor(entry_idx / W) * 32 + 10
    btx = entry_idx % W
    bty = math.floor(entry_idx / W)
    bx = btx * 32 + 16
    by = bty * 32 + 16
    bdir = 2

@no_refresh
def is_locked(lr2):
    global lk
    lk = 0
    if lr2 == study_room or lr2 == treasury_room or lr2 == chamber_room:
        lk = 1

@no_refresh
def place_door(di, ra, e1_2, e2_2):
    global idx_studydoor, idx_golddoor, idx_chamberdoor, chamber_front
    tiles[di] = 25
    if ra == study_room:
        tiles[di] = 27
        idx_studydoor = di
    elif ra == treasury_room:
        tiles[di] = 28
        idx_golddoor = di
    elif ra == chamber_room:
        tiles[di] = 29
        idx_chamberdoor = di
        chamber_front = e2_2
    obj[e1_2] = -1
    obj[e2_2] = -1

# Pick a door spot along one edge of a room (side: 0 east, 1 west, 2 south, 3 north)
@no_refresh
def door_spot(dr, side_2):
    global dsp, ds1, dyy2, dxx2
    dsp = -1
    ds1 = 0
    for _ in range(14):
        if dsp == -1:
            if side_2 < 2:
                rnd(rhh[dr])
                dyy2 = roy[dr] + r
                dxx2 = rox[dr]
                if side_2 == 0:
                    dxx2 = rox[dr] + rww[dr] - 1
            else:
                rnd(rww[dr])
                dxx2 = rox[dr] + r
                dyy2 = roy[dr]
                if side_2 == 2:
                    dyy2 = roy[dr] + rhh[dr] - 1
            if roomid[dyy2 * W + dxx2] == dr:
                dsp = dyy2 * W + dxx2
        ds1 += 1
    if dsp == -1:
        dsp = roy[dr] * W + rox[dr]
        if side_2 == 0:
            dsp = roy[dr] * W + rox[dr] + rww[dr] - 1
        elif side_2 == 2:
            dsp = (roy[dr] + rhh[dr] - 1) * W + rox[dr]

@no_refresh
def hall_tile(hi):
    if tiles[hi] == 1:
        tiles[hi] = 15 + 1

# A hallway from room ca to room cb (vert 0: cb is to the right, 1: cb is below)
@no_refresh
def hallway(ca, cb, vert):
    global ya, xa, yb, xb, midc, hx1, yy0, yy1, hy1, hx2, midr, hy2, xx0, xx1, hx3, hy3
    if vert == 0:
        door_spot(ca, 0)
        ya = math.floor(dsp / W)
        xa = dsp % W + 1
        door_spot(cb, 1)
        yb = math.floor(dsp / W)
        xb = dsp % W - 1
        midc = (ca % RW + 1) * CW
        hx1 = xa + 1
        for _ in range(midc + 1 - (xa + 1)):
            hall_tile(ya * W + hx1)
            hx1 += 1
        yy0 = ya
        yy1 = yb
        if yb < ya:
            yy0 = yb
            yy1 = ya
        hy1 = yy0
        for _ in range(yy1 + 1 - yy0):
            hall_tile(hy1 * W + midc)
            hy1 += 1
        hx2 = midc
        for _ in range(xb - midc):
            hall_tile(yb * W + hx2)
            hx2 += 1
        place_door(ya * W + xa, ca, ya * W + xa - 1, ya * W + xa + 1)
        place_door(yb * W + xb, cb, yb * W + xb + 1, yb * W + xb - 1)
    else:
        door_spot(ca, 2)
        xa = dsp % W
        ya = math.floor(dsp / W) + 1
        door_spot(cb, 3)
        xb = dsp % W
        yb = math.floor(dsp / W) - 1
        midr = (math.floor(ca / RW) + 1) * CH
        hy2 = ya + 1
        for _ in range(midr + 1 - (ya + 1)):
            hall_tile(hy2 * W + xa)
            hy2 += 1
        xx0 = xa
        xx1 = xb
        if xb < xa:
            xx0 = xb
            xx1 = xa
        hx3 = xx0
        for _ in range(xx1 + 1 - xx0):
            hall_tile(midr * W + hx3)
            hx3 += 1
        hy3 = midr
        for _ in range(yb - midr):
            hall_tile(hy3 * W + xb)
            hy3 += 1
        place_door(ya * W + xa, ca, (ya - 1) * W + xa, (ya + 1) * W + xa)
        place_door(yb * W + xb, cb, (yb + 1) * W + xb, (yb - 1) * W + xb)

# 1-2 hidden rooms behind walls that don't quite match, each with one strongbox
@no_refresh
def place_secrets():
    global secrets, swant, sc1, sr2, ft3, sside, sdx, sdy, sy, sx, swall, sok, sa, sb2, cx3, cy3, sa2, sb3, fi4, sbox, sa3, sb4, wy5, wx5, wi5
    secrets = 0
    rnd(2)
    swant = 1 + r
    sc1 = 0
    for _ in range(80):
        if secrets < swant:
            rnd(RW * RH)
            sr2 = r
            ft3 = rtype[sr2]
            if ft3 != 0 and ft3 != 4 and ft3 < 10 and rww[sr2] >= 4 and rhh[sr2] >= 4:
                rnd(3)
                sside = r
                sdx = 1
                sdy = 0
                if sside == 0:
                    rnd(rhh[sr2] - 2)
                    sy = roy[sr2] + 1 + r
                    sx = rox[sr2] + rww[sr2] - 1
                elif sside == 1:
                    rnd(rhh[sr2] - 2)
                    sy = roy[sr2] + 1 + r
                    sx = rox[sr2]
                    sdx = -1
                else:
                    rnd(rww[sr2] - 2)
                    sx = rox[sr2] + 1 + r
                    sy = roy[sr2] + rhh[sr2] - 1
                    sdx = 0
                    sdy = 1
                swall = (sy + sdy) * W + sx + sdx
                sok = 1
                if tiles[swall] != 2 or obj[sy * W + sx] != 0 or roomid[sy * W + sx] != sr2:
                    sok = 0
                sa = 0
                for _ in range(5):
                    sb2 = 0
                    for _ in range(5):
                        if sdy == 0:
                            cx3 = sx + sdx * (1 + sb2)
                            cy3 = sy - 2 + sa
                        else:
                            cx3 = sx - 2 + sa
                            cy3 = sy + 1 + sb2
                        if cx3 < 1 or cy3 < 1 or cx3 > W - 2 or cy3 > H - 2:
                            sok = 0
                        elif sb2 > 0 and tiles[cy3 * W + cx3] >= 15:
                            sok = 0
                        sb2 += 1
                    sa += 1
                if sok == 1:
                    tiles[swall] = 14
                    obj[sy * W + sx] = -1
                    sa2 = 0
                    for _ in range(3):
                        sb3 = 0
                        for _ in range(3):
                            if sdy == 0:
                                fi4 = (sy - 1 + sa2) * W + sx + sdx * (2 + sb3)
                            else:
                                fi4 = (sy + 2 + sb3) * W + sx - 1 + sa2
                            tiles[fi4] = 15 + 5
                            sb3 += 1
                        sa2 += 1
                    if sdy == 0:
                        sbox = sy * W + sx + sdx * 3
                    else:
                        sbox = (sy + 3) * W + sx
                    obj[sbox] = 73
                    loot[sbox] = 1
                    if sdy == 0:
                        if sdx == 1:
                            secx.append(sx + 2)
                        else:
                            secx.append(sx - 4)
                        secy.append(sy - 1)
                    else:
                        secx.append(sx - 1)
                        secy.append(sy + 2)
                    sa3 = 0
                    for _ in range(7):
                        sb4 = 0
                        for _ in range(7):
                            if sdy == 0:
                                wy5 = sy - 3 + sa3
                                wx5 = sx + sdx * sb4
                            else:
                                wy5 = sy + sb4
                                wx5 = sx - 3 + sa3
                            wi5 = wy5 * W + wx5
                            if wx5 < 1 or wy5 < 1 or wx5 > W - 2 or wy5 > H - 2:
                                wi5 = 0
                            if tiles[wi5] == 1 and wi5 > 0:
                                if tiles[wi5 + W] >= 15 and tiles[wi5 + W] <= 24:
                                    tiles[wi5] = 9
                                else:
                                    tiles[wi5] = 2
                            sb4 += 1
                        sa3 += 1
                    secrets += 1
        sc1 += 1

# Loose floorboards and hungry furniture
@no_refresh
def place_hazards():
    global rg1, rdone, rg2, rax, ncreak, hz1, hzt, nport, hz3, pq, pok, nmim, hz2, mo2
    rg1 = 0
    for _ in range(RW * RH):
        rnd(100)
        if r < 70 and rtype[rg1] < 10:
            set_room(rg1)
            rdone = 0
            rg2 = 0
            for _ in range(25):
                if rdone == 0:
                    rnd(9)
                    rax = r
                    rnd(7)
                    spot(rax, r)
                    if roomid[pidx] == rg1 and obj[pidx] == 0 and loot[pidx] == 0:
                        obj[pidx] = 74
                        rdone = 1
                        if rg1 != start_room:
                            rnd(100)
                            if r < 35:
                                rugt[pidx] = 1
                rg2 += 1
        rg1 += 1
    ncreak = 0
    hz1 = 0
    for _ in range(400):
        if ncreak < 18:
            rnd(W * H)
            hzt = tiles[r]
            if hzt >= 15 and hzt <= 24 and obj[r] == 0 and loot[r] == 0:
                if roomid[r] == -1 or rtype[roomid[r]] < 10:
                    creak[r] = 1
                    ncreak += 1
        hz1 += 1
    nport = 0
    plist.clear()
    hz3 = 0
    for _ in range(900):
        if nport < 10:
            rnd(W * H)
            port_ok(r)
            if pok == 1:
                pq = 0
                for _ in range(len(plist)):
                    if abs(plist[pq] % W - r % W) + abs(math.floor(plist[pq] / W) - math.floor(r / W)) < 7:
                        pok = 0
                    pq += 1
            if pok == 1:
                ptr[r] = 1
                plist.append(r)
                nport += 1
        hz3 += 1
    nmim = 0
    hz2 = 0
    for _ in range(1500):
        if nmim < 2:
            rnd(W * H)
            mo2 = obj[r]
            if mo2 == 38 or mo2 == 39 or mo2 == 41 or mo2 == 40:
                if roomid[r] >= 0 and roomid[r] != start_room:
                    if rtype[roomid[r]] < 10 and rtype[roomid[r]] != 4:
                        if loot[r] == 0 or loot[r] == 3 or loot[r] == 5 or loot[r] == 6:
                            mimic[r] = 1
                            nmim += 1
        hz2 += 1

# Every key item must be reachable from the front door (locked doors count as passable)
@no_refresh
def gen_check():
    global gc1, gok, gqh, gcur, gd4, gn, gn2, nd, gen_ok
    gr.clear()
    gc1 = 0
    for _ in range(W * H):
        gok = 0
        if tiles[gc1] >= 15 and (tiles[gc1] < 26 or tiles[gc1] > 30):
            if obj[gc1] <= 0 or obj[gc1] == 48 or obj[gc1] == 77 or obj[gc1] == 74:
                gok = 1
        if tiles[gc1] >= 27 and tiles[gc1] <= 29:
            gok = 1
        gr.append(gok)
        gc1 += 1
    gq.clear()
    gq.append(entry_idx)
    gr[entry_idx] = 2
    gqh = 0
    while gqh < len(gq):
        gcur = gq[gqh]
        gqh += 1
        gd4 = 0
        for _ in range(4):
            gn = gcur + 1
            if gd4 == 1:
                gn = gcur - 1
            elif gd4 == 2:
                gn = gcur + W
            elif gd4 == 3:
                gn = gcur - W
            if gr[gn] == 1:
                gr[gn] = 2
                gq.append(gn)
            gd4 += 1
    need.clear()
    need.append(idx_crowbar)
    need.append(fcands[0])
    need.append(idx_studykey)
    need.append(idx_vaultkey)
    need.append(idx_studysafe)
    need.append(idx_bigsafe)
    need.append(idx_vault)
    need.append(idx_coffin)
    need.append(idx_studydoor)
    need.append(idx_golddoor)
    need.append(idx_chamberdoor)
    gn2 = 0
    for _ in range(len(need)):
        nd = need[gn2]
        if gr[nd + 1] != 2 and gr[nd - 1] != 2 and gr[nd + W] != 2 and gr[nd - W] != 2:
            gen_ok = 0
        gn2 += 1
    if obj[idx_studysafe] != 42 or obj[idx_vault] != 60 or obj[idx_coffin] != 63:
        gen_ok = 0

@no_refresh
def link(la, lb):
    if lb == la + 1:
        dright[la] = 1
    elif lb == la - 1:
        dright[lb] = 1
    elif lb == la + RW:
        ddown[la] = 1
    else:
        ddown[lb] = 1

@no_refresh
def rvisit(vn_2, vd):
    if rdist[vn_2] == -1:
        rdist[vn_2] = vd
        rq.append(vn_2)

# Put furniture at interior position (a, b) of the current room
@no_refresh
def set_room(sroom):
    global froom, fx0, fy0, fsw, fsh
    froom = sroom
    fx0 = rox[sroom]
    fy0 = roy[sroom]
    fsw = (rww[sroom] - 1) / 8
    fsh = (rhh[sroom] - 1) / 6

# Furniture positions are given on a 9x7 layout and stretched to fit the real room
@no_refresh
def spot(a, b):
    global pidx
    pidx = (fy0 + round(b * fsh)) * W + fx0 + round(a * fsw)

@no_refresh
def put(a, b, code_2):
    global placed
    spot(a, b)
    placed = 0
    if obj[pidx] == 0 and roomid[pidx] == froom:
        obj[pidx] = code_2
        placed = 1
        if cont[code_2 - 1] == 1:
            roll(code_2)
            loot[pidx] = lt
            if code_2 == 38 or code_2 == 39 or code_2 == 41:
                if ft != 4 and ft != 10 and ft != 11 and ft != 0:
                    vkcands.append(pidx)
