# pyrite: sprite=Game
# How the vampire hunts: hearing, searching, and his powers.
import math

@no_refresh
def update_world():
    global clock_m, total_m, day, nstart, nend, night_now, dk, nightn, garlic, garlic_night, was_night, bt, was_bt, hunger, hp, dcause, charge, light, msgt, hurt, in_chamber, nroom, cur_room, playing, won
    clock_m += d_clock[diff]
    total_m += d_clock[diff]
    if act == 2:
        update_act2()
        return
    if clock_m >= 1440:
        clock_m -= 1440
        day += 1
    nstart = d_nstart[diff]
    nend = d_nend[diff]
    night_now = 0
    if clock_m >= nstart or clock_m < nend:
        night_now = 1
    if clock_m >= nstart or clock_m < nend - 60:
        dk = 1
    elif clock_m >= nstart - 120:
        dk = (clock_m - (nstart - 120)) / 120
    elif clock_m < nend + 60:
        dk = 1 - (clock_m - (nend - 60)) / 120
    else:
        dk = 0
    if night_now == 1 and was_night == 0:
        nightn += 1
        start_sound("night_bell")
        if vdead == 0:
            say_msg("NIGHT FALLS. HIS CHAMBER DOOR CREAKS...")
            wake_vampire()
    if night_now == 0 and was_night == 1:
        start_sound("dawn")
        refill()
        if vdead == 0:
            say_msg("DAWN! HE FLEES THE LIGHT AS A BAT")
            retreat_vampire()
        if garlic == 2 or garlic_night == 1:
            garlic = 0
            garlic_night = 0
    was_night = night_now
    bt = 0
    if night_now == 1 and clock_m < 60:
        bt = 1
    if bt == 1 and was_bt == 0:
        start_sound("bloodthirst")
        say_msg("THE BLOODTHIRST HOUR BEGINS!")
    if bt == 0 and was_bt == 1:
        say_msg("HIS HUNGER FADES... FOR NOW")
    was_bt = bt
    hunger += 0 - d_hunger[diff]
    if hunger <= 0:
        hunger = 0
        hp -= 0.04
        dcause = "STARVED IN THE DARK"
    if light == 1:
        charge -= 0.035
        if charge <= 0:
            charge = 0
            light = 0
            say_msg("YOUR FLASHLIGHT DIED")
    if msgt > 0:
        msgt -= 1
    if hurt > 0:
        hurt -= 1
    update_butler()
    in_chamber = 0
    if cur_room == chamber_room:
        in_chamber = 1
        if light == 1:
            light = 0
            say_msg("YOUR FLASHLIGHT FLICKERS AND DIES...")
    if act == 1:
        nroom = roomid[math.floor((py + 6) / 32) * W + math.floor(px / 32)]
        if nroom != cur_room:
            cur_room = nroom
            if msgt < 40 and nroom >= 0:
                say_msg(join("YOU ENTERED ", rname[rtype[cur_room]]))
    update_sketch()
    if act == 1:
        update_threats()
    if cheat_inv == 1:
        hp = maxhp
    if hp <= 0:
        hp = 0
        playing = 0
        won = 0

@no_refresh
def update_act2():
    global night_now, dk, bt, hunger, hp, dcause, charge, light, msgt, hurt, playing, won
    night_now = 1
    dk = 1
    bt = 0
    hunger += 0 - d_hunger[diff] * 0.6
    if hunger <= 0:
        hunger = 0
        hp -= 0.04
        dcause = "STARVED IN THE DARK"
    if light == 1:
        charge -= 0.035
        if charge <= 0:
            charge = 0
            light = 0
    if msgt > 0:
        msgt -= 1
    if hurt > 0:
        hurt -= 1
    update_wolf()
    update_sheep()
    if cheat_inv == 1:
        hp = maxhp
    if hp <= 0:
        hp = 0
        playing = 0
        won = 0

@no_refresh
def retreat_vampire():
    global bmode, bflee, blurk, bstun
    bmode = 6
    bflee = 0
    blurk = 0
    bstun = 0
    bfs_from(chamber_front)

@no_refresh
def wake_vampire():
    global bmode, btx, bty, bx, by, bstun
    bmode = 0
    btx = chamber_front % W
    bty = math.floor(chamber_front / W)
    bx = btx * 32 + 16
    by = bty * 32 + 16
    obj[idx_coffin] = 63
    bstun = 40
    start_sound("door_creak")

@no_refresh
def bfs_from(src):
    global bfs_id, qh, qc, qd
    bfs_id += 1
    q.clear()
    seen[src] = bfs_id
    dist[src] = 0
    q.append(src)
    qh = 0
    while qh < len(q):
        qc = q[qh]
        qh += 1
        qd = dist[qc] + 1
        bfs_visit(qc + 1, qd)
        bfs_visit(qc - 1, qd)
        bfs_visit(qc + W, qd)
        bfs_visit(qc - W, qd)

@no_refresh
def refill():
    global f4
    f4 = 0
    for _ in range(W * H):
        if obj[f4] == 43:
            loot[f4] = 5
        elif obj[f4] == 46:
            rnd(100)
            if r < 65:
                loot[f4] = 3
            else:
                loot[f4] = 4
        f4 += 1

@no_refresh
def walkable(wi):
    global wok, wt, wo
    wok = 0
    wt = tiles[wi]
    if wt >= 15 and (wt < 26 or wt > 30):
        wo = obj[wi]
        if wo <= 0 or wo == 48 or wo == 77 or wo == 74 or wo == 75:
            wok = 1

@no_refresh
def update_butler():
    global bab, bmode, bstun, bspd, bdi4, hunting_ok, blurk, btimer, bdi, bmist, bdi2, acd, blunge, balert, tcx, tcy, ddx, ddy, dd, bx, by, bdir, banim, flee_stuck, bflee, lurk_after, hbt, fight_now
    if vdead == 1:
        return
    if bmode == 7:
        return
    if bmode == 8:
        bab -= 1
        if bab <= 0:
            bmode = 0
            bstun = 15
        return
    if bmode == 6:
        bspd = 3.6
        bdi4 = bty * W + btx
        if seen[bdi4] != bfs_id or bdi4 == chamber_front or abs(bx - px) > 280 or abs(by - py) > 220:
            bmode = 7
            obj[idx_coffin] = 62
            return
    hunting_ok = 0
    if night_now == 1 and blurk == 0 and bflee == 0 and garlic != 2 and bmode != 6:
        hunting_ok = 1
    if blurk > 0:
        blurk -= 1
    if bmode != 6:
        bspd = 0.55
    if night_now == 1:
        btimer -= 1
        if btimer <= 0:
            btimer = 20
            bfs_from_player()
    if hunting_ok == 1:
        bspd = (1.3 + nightn * 0.2) * d_bmul[diff]
        if bspd > d_bcap[diff] + (nightn - 1) * 0.12:
            bspd = d_bcap[diff] + (nightn - 1) * 0.12
        bdi = bty * W + btx
        if seen[bdi] == bfs_id:
            if dist[bdi] > 26:
                bspd = 1.3 * d_bmul[diff]
    if hunting_ok == 1:
        bmist += 1
        if bmist > 450 and bmode == 0:
            bmist = 0
            bdi2 = bty * W + btx
            if seen[bdi2] == bfs_id and dist[bdi2] > 40:
                mist_closer()
    if bmode == 0 and hunting_ok == 1 and bstun == 0 and blunge == 0:
        acd += 0 - (1 + bt)
        if acd <= 0:
            start_ability()
    update_ability()
    if bmode == 1:
        bspd = 3
    elif bmode >= 2 and bmode <= 5:
        bspd = 0
    if blunge > 0:
        blunge -= 1
        bspd = 3.4
    if hunting_ok == 1 and bt == 1:
        bspd = bspd * 1.35
    if balert > 0:
        balert -= 1
        if hunting_ok == 1:
            bspd = bspd * 1.25
    if bflee == 1:
        bspd = 3.3
    if bstun > 0:
        bstun -= 1
        bspd = 0
    if bspd > 0:
        tcx = btx * 32 + 16
        tcy = bty * 32 + 16
        ddx = tcx - bx
        ddy = tcy - by
        dd = math.sqrt(ddx * ddx + ddy * ddy)
        if dd <= bspd:
            bx = tcx
            by = tcy
            choose_next()
        else:
            bx += ddx / dd * bspd
            by += ddy / dd * bspd
            if abs(ddx) > abs(ddy):
                if ddx > 0:
                    bdir = 1
                else:
                    bdir = 3
            elif ddy > 0:
                bdir = 2
            else:
                bdir = 0
        banim += 1
    if bflee == 1:
        if abs(bx - px) > 200 or abs(by - py) > 170 or flee_stuck == 1:
            flee_stuck = 0
            bflee = 0
            blurk = 600
            if lurk_after > 0:
                blurk = lurk_after
                lurk_after = 0
            teleport_butler()
    if hunting_ok == 1 and bmode != 2 and bmode != 3:
        hbt += 1
        if hbt > 40:
            hbt = 0
            if abs(bx - px) < 260 and abs(by - py) < 200:
                start_sound("heartbeat")
    if hunting_ok == 1 and hurt == 0 and bstun == 0 and bmode <= 1:
        if abs(bx - px) < 20 and abs(by - (py + 4)) < 22:
            find_item(13)
            if garlic == 1 and cheat_oneshot == 0:
                fight_now = 2
            elif fslot >= 0 and cheat_oneshot == 0:
                fight_now = 3
            else:
                fight_now = 1

@no_refresh
def choose_next():
    global bi, bestd, nbi, btx, bty, flee_stuck, f5, wdir, wn
    bi = bty * W + btx
    if bmode == 6 and seen[bi] == bfs_id:
        bestd = dist[bi]
        nbi = bi
        step_check(bi + 1)
        step_check(bi - 1)
        step_check(bi + W)
        step_check(bi - W)
        btx = nbi % W
        bty = math.floor(nbi / W)
    elif bflee == 1 and seen[bi] == bfs_id:
        bestd = dist[bi]
        nbi = bi
        step_far(bi + 1)
        step_far(bi - 1)
        step_far(bi + W)
        step_far(bi - W)
        if nbi == bi:
            flee_stuck = 1
        btx = nbi % W
        bty = math.floor(nbi / W)
    elif night_now == 1 and blurk == 0 and bflee == 0 and seen[bi] == bfs_id:
        bestd = dist[bi]
        nbi = bi
        step_check(bi + 1)
        step_check(bi - 1)
        step_check(bi + W)
        step_check(bi - W)
        btx = nbi % W
        bty = math.floor(nbi / W)
    else:
        f5 = 0
        for _ in range(4):
            rnd(4)
            wdir = r
            wn = bi
            if wdir == 0:
                wn = bi - W
            elif wdir == 1:
                wn = bi + 1
            elif wdir == 2:
                wn = bi + W
            else:
                wn = bi - 1
            if wmap[wn] == 1 and bi == bty * W + btx:
                btx = wn % W
                bty = math.floor(wn / W)
            f5 += 1

@no_refresh
def step_check(si2):
    global bestd, nbi
    if seen[si2] == bfs_id:
        if dist[si2] < bestd:
            bestd = dist[si2]
            nbi = si2

@no_refresh
def step_far(si3):
    global bestd, nbi
    if seen[si3] == bfs_id:
        if dist[si3] > bestd:
            bestd = dist[si3]
            nbi = si3

@no_refresh
def bfs_from_player():
    global bfs_id, s0, qh, qc, qd
    bfs_id += 1
    q.clear()
    s0 = math.floor((py + 6) / 32) * W + math.floor(px / 32)
    seen[s0] = bfs_id
    dist[s0] = 0
    q.append(s0)
    qh = 0
    while qh < len(q):
        qc = q[qh]
        qh += 1
        qd = dist[qc] + 1
        bfs_visit(qc + 1, qd)
        bfs_visit(qc - 1, qd)
        bfs_visit(qc + W, qd)
        bfs_visit(qc - W, qd)

@no_refresh
def bfs_visit(vi_2, vd2):
    if seen[vi_2] != bfs_id:
        if wmap[vi_2] == 1:
            seen[vi_2] = bfs_id
            dist[vi_2] = vd2
            q.append(vi_2)

@no_refresh
def start_ability():
    global acd, bdi3, bd, pickab, cheat_ab, bmode, bab
    acd = pick_random(420, 680) * d_abil[diff] * (1.1 - nightn * 0.1)
    if acd < 200:
        acd = 200
    bdi3 = bty * W + btx
    bd = 99
    if seen[bdi3] == bfs_id:
        bd = dist[bdi3]
    pickab = pick_random(0, 2)
    if bd >= 16 and len(vents) >= 2:
        pickab = 0
    elif bd < 4:
        pickab = -1
    elif pickab == 1 and bd < 7:
        pickab = 2
    if cheat_ab >= 0:
        pickab = cheat_ab
        cheat_ab = -1
    if pickab == -1:
        acd = 60
    if pickab == 0:
        bmode = 1
        bab = 220
        start_sound("bat_screech")
        say_msg("HE TURNS INTO A BAT!")
        if bd >= 12 and len(vents) >= 2:
            into_vent()
    elif pickab == 1:
        ab_lurk()
    elif pickab == 2:
        bmode = 4
        bab = 40
        start_sound("hellfire")
        say_msg("RED FLAMES SWALLOW HIM!")

@no_refresh
def into_vent():
    global vbest, vpick, v1, vdd, btx, bty, bx, by, bmode, bab
    vbest = 9999
    vpick = -1
    v1 = 0
    for _ in range(len(vents)):
        vdd = abs(vents[v1] % W - btx) + abs(math.floor(vents[v1] / W) - bty)
        if vdd < vbest:
            vbest = vdd
            vpick = vents[v1]
        v1 += 1
    if vpick >= 0:
        btx = vpick % W
        bty = math.floor(vpick / W)
        bx = btx * 32 + 16
        by = bty * 32 + 16
        bmode = 2
        bab = 75
        start_sound("vent_crawl")
        say_msg("SOMETHING SKITTERS IN THE VENTS...")

@no_refresh
def out_of_vent():
    global vbest, vpick, v2, vv, btx, bty, bx, by, bmode, bab
    vbest = 9999
    vpick = -1
    v2 = 0
    for _ in range(len(vents)):
        vv = vents[v2]
        if seen[vv] == bfs_id and dist[vv] >= 5 and dist[vv] < vbest:
            vbest = dist[vv]
            vpick = vv
        v2 += 1
    if vpick == -1:
        vpick = vents[pick_random(0, len(vents) - 1)]
    btx = vpick % W
    bty = math.floor(vpick / W)
    bx = btx * 32 + 16
    by = bty * 32 + 16
    bmode = 1
    bab = 180
    start_sound("bat_screech")
    say_msg("A BAT BURSTS OUT OF A VENT!")

@no_refresh
def ab_lurk():
    global fdx, fdy, ptx2, pty2, ldone, f9, lr, ox, oy, fwd, side, btx, bty, bx, by, bmode, bab, acd
    fdx = 0
    fdy = 0
    if pdir == 0:
        fdy = -1
    elif pdir == 1:
        fdx = 1
    elif pdir == 2:
        fdy = 1
    else:
        fdx = -1
    ptx2 = math.floor(px / 32)
    pty2 = math.floor((py + 6) / 32)
    ldone = 0
    f9 = 0
    for _ in range(300):
        if ldone == 0:
            lr = pick_random(0, W * H - 1)
            if seen[lr] == bfs_id and dist[lr] >= 6 and dist[lr] <= 11:
                ox = lr % W - ptx2
                oy = math.floor(lr / W) - pty2
                fwd = ox * fdx + oy * fdy
                side = abs(ox * fdy) + abs(oy * fdx)
                if fwd >= 3 and side <= fwd:
                    btx = lr % W
                    bty = math.floor(lr / W)
                    bx = btx * 32 + 16
                    by = bty * 32 + 16
                    ldone = 1
        f9 += 1
    if ldone == 1:
        bmode = 3
        bab = 420
        say_msg("...IT'S TOO QUIET.")
    else:
        acd = 90

@no_refresh
def blink_dest():
    global fdx, fdy, ptx2, pty2, bdone, f10, lr, ox, oy, btx, bty, bx, by
    fdx = 0
    fdy = 0
    if pdir == 0:
        fdy = -1
    elif pdir == 1:
        fdx = 1
    elif pdir == 2:
        fdy = 1
    else:
        fdx = -1
    ptx2 = math.floor(px / 32)
    pty2 = math.floor((py + 6) / 32)
    bdone = 0
    f10 = 0
    for _ in range(500):
        if bdone == 0:
            lr = pick_random(0, W * H - 1)
            if seen[lr] == bfs_id and dist[lr] >= 3 and dist[lr] <= 8:
                ox = lr % W - ptx2
                oy = math.floor(lr / W) - pty2
                if ox * fdx + oy * fdy >= 2:
                    if tiles[lr] == 25 or f10 > 350:
                        btx = lr % W
                        bty = math.floor(lr / W)
                        bx = btx * 32 + 16
                        by = bty * 32 + 16
                        bdone = 1
        f10 += 1

@no_refresh
def update_ability():
    global bmode, bab, blunge, bstun
    if bmode >= 1 and bmode <= 5:
        if night_now == 0 or bflee == 1 or garlic == 2 or blurk > 0:
            bmode = 0
    if bmode == 1:
        bab -= 1
        if bab <= 0:
            bmode = 0
    elif bmode == 2:
        bab -= 1
        if bab <= 0:
            out_of_vent()
    elif bmode == 3:
        bab -= 1
        if abs(bx - px) < 84 and abs(by - py) < 84:
            bmode = 0
            blunge = 45
            start_sound("grab")
            say_msg("HE WAS WAITING FOR YOU!")
        elif bab <= 0:
            bmode = 0
    elif bmode == 4:
        bab -= 1
        if bab <= 0:
            blink_dest()
            bmode = 5
            bab = 34
            start_sound("hellfire")
            say_msg("HE STEPS OUT OF THE FLAMES - RUN!")
    elif bmode == 5:
        bab -= 1
        if bab <= 0:
            bmode = 0
            bstun = 18

@no_refresh
def knock_back():
    global bmode, kdone, f8, btx, bty, bx, by
    if bmode != 7:
        bmode = 0
    bfs_from_player()
    kdone = 0
    f8 = 0
    for _ in range(400):
        if kdone == 0:
            rnd(W * H)
            if seen[r] == bfs_id and dist[r] >= 4 and dist[r] <= 6:
                btx = r % W
                bty = math.floor(r / W)
                bx = btx * 32 + 16
                by = bty * 32 + 16
                kdone = 1
        f8 += 1

# Shove him back a couple of tiles (away from you) instead of teleporting him
@no_refresh
def shove_back(sdist):
    global sdx5, sdy5, sdd5, sdone, sh5, sst, sti, btx, bty, bx, by
    sdx5 = bx - px
    sdy5 = by - (py + 4)
    sdd5 = math.sqrt(sdx5 * sdx5 + sdy5 * sdy5)
    if sdd5 < 1:
        sdx5 = 0 - ldx[ldir]
        sdy5 = 0 - ldy[ldir]
        sdd5 = 1
    sdx5 = sdx5 / sdd5
    sdy5 = sdy5 / sdd5
    sdone = 0
    sh5 = 0
    for _ in range(sdist):
        if sdone == 0:
            sst = sdist - sh5
            sti = math.floor((by + sdy5 * sst * 32) / 32) * W + math.floor((bx + sdx5 * sst * 32) / 32)
            if wmap[sti] == 1:
                btx = sti % W
                bty = math.floor(sti / W)
                bx = btx * 32 + 16
                by = bty * 32 + 16
                sdone = 1
        sh5 += 1

@no_refresh
def mist_closer():
    global mdone, f7, btx, bty, bx, by
    mdone = 0
    f7 = 0
    for _ in range(300):
        if mdone == 0:
            rnd(W * H)
            if seen[r] == bfs_id and dist[r] >= 22 and dist[r] <= 32:
                btx = r % W
                bty = math.floor(r / W)
                bx = btx * 32 + 16
                by = bty * 32 + 16
                mdone = 1
        f7 += 1
    if mdone == 1:
        say_msg("YOU HEAR WINGS FLAPPING NEARBY...")

@no_refresh
def teleport_butler():
    global bmode, tr, f6, tbest, tyy, txx, tti, tsc, btx, bty, bx, by
    bmode = 0
    tr = 0
    f6 = 0
    for _ in range(10):
        rnd(RW * RH)
        if r != cur_room and r != chamber_room and r != study_room and r != treasury_room:
            tr = r
        f6 += 1
    tbest = 999
    tyy = 0
    for _ in range(rhh[tr]):
        txx = 0
        for _ in range(rww[tr]):
            tti = (roy[tr] + tyy) * W + rox[tr] + txx
            if wmap[tti] == 1 and roomid[tti] == tr:
                tsc = abs(txx - math.floor(rww[tr] / 2)) + abs(tyy - math.floor(rhh[tr] / 2))
                if tsc < tbest:
                    tbest = tsc
                    btx = rox[tr] + txx
                    bty = roy[tr] + tyy
            txx += 1
        tyy += 1
    bx = btx * 32 + 16
    by = bty * 32 + 16
