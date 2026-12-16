# pyrite: sprite=Game
# One frame of play, the keys, and walking without going through walls.
import math

def play_level():
    global playing, tick, lv_time, won
    playing = 1
    while playing == 1:
        tick += 1
        lv_time += 1
        controls()
        update_enemies()
        update_orbs()
        update_world()
        render()
        draw_overlay()
        if hp <= 0:
            playing = 0
            start_sound("die")
        if sec_exit[psec] == 1:
            exit_walk()
            playing = 0
            won = 1

# The walk down the stairs at the end of a floor: you keep going down into the dark as it fades
def exit_walk():
    global xw, tick, xdx, xdy, xdd, xwant, xdiff, pang, mv_x, mv_y, mv_s, mv_r, ppx, ppy, psec, bob, eye
    start_sound("win")
    xw = 0
    while xw < 75:
        xw += 1
        tick += 1
        xdx = xm_x - ppx
        xdy = xm_y - ppy
        xdd = math.sqrt(xdx * xdx + xdy * xdy)
        if xdd > 4:
            xwant = math.atan(xdy / (xdx + 0.0001))
            if xdx < 0:
                xwant += 180
            xdiff = (xwant - pang + 540) % 360 - 180
            pang = (pang + xdiff * 0.2) % 360
            mv_x = ppx
            mv_y = ppy
            mv_s = psec
            mv_r = 4
            move_to(ppx + xdx / xdd * 2.6, ppy + xdy / xdd * 2.6)
            if mv_ok == 1:
                ppx = mv_nx
                ppy = mv_ny
                psec = mv_ns
        bob += 1
        eye = eye + (sec_f[psec] + 44 - eye) * 0.25
        if xw % 14 == 0:
            start_sound("step")
        render()
        draw_overlay()
        if xw > 25:
            dim_screen(100 - (xw - 25) * 2)
    erase_all()
    dim_screen(0)

@no_refresh
def controls():
    global turn, pang, fwd, side, mdx, mdy, bob, mv_x, mv_y, mv_s, mv_r, ppx, ppy, psec, pz, eye, weapon, wrel, wcool, wfire, hurt, msgt, fade, face_t, lmk, lant
    turn = 0
    if key_pressed("a") or key_pressed("left arrow"):
        turn = 1
    if key_pressed("d") or key_pressed("right arrow"):
        turn = -1
    pang = (pang + turn * 4.5) % 360
    fwd = 0
    side = 0
    if key_pressed("w") or key_pressed("up arrow"):
        fwd = 1
    if key_pressed("s") or key_pressed("down arrow"):
        fwd = -1
    if key_pressed("q"):
        side = 1
    if key_pressed("e"):
        side = -1
    mdx = (math.cos(pang) * fwd - math.sin(pang) * side) * 4.5
    mdy = (math.sin(pang) * fwd + math.cos(pang) * side) * 4.5
    if fwd != 0 or side != 0:
        bob += 1
        mv_x = ppx
        mv_y = ppy
        mv_s = psec
        mv_r = 16
        move_to(ppx + mdx, ppy + mdy)
        if mv_ok == 0:
            move_to(ppx + mdx, ppy)
        if mv_ok == 0:
            move_to(ppx, ppy + mdy)
        if mv_ok == 1:
            ppx = mv_nx
            ppy = mv_ny
            psec = mv_ns
    pz = sec_f[psec]
    eye = eye + (pz + 44 - eye) * 0.35
    if eye > sec_c[psec] - 6:
        eye = sec_c[psec] - 6
    if key_pressed("1") and weapon != 1:
        weapon = 1
        wrel = 0
    if key_pressed("2") and weapon != 2:
        weapon = 2
        wrel = 0
    if key_pressed("3") and has_sg == 1 and weapon != 3:
        weapon = 3
        wrel = 0
    if wcool > 0:
        wcool -= 1
    if wfire > 0:
        wfire -= 1
    if hurt > 0:
        hurt -= 1
    if msgt > 0:
        msgt -= 1
    if fade > 0:
        fade -= 1
    if face_t > 0:
        face_t -= 1
    weapon_tick()
    if key_pressed("space") and wcool == 0 and wrel == 0:
        attack()
    if key_pressed("r") and wrel == 0 and wcool == 0:
        start_reload()
    if key_pressed("l"):
        if lmk == 0:
            lmk = 1
            if lant == 1:
                lant = 0
                start_sound("lantern")
            elif oil > 0:
                lant = 1
                start_sound("lantern")
            else:
                show_msg("NO OIL LEFT IN THE LANTERN")
    else:
        lmk = 0
    if key_pressed("f"):
        use_door()
    pickup_items()

# Damage to the player; armour soaks up half of it while it lasts
@no_refresh
def hurt_player(hdm):
    global hsoak, armor, hp, hurt, face_t, face_k
    hsoak = 0
    if armor > 0:
        hsoak = math.floor(hdm / 2 / 1)
        if hsoak > armor:
            hsoak = armor
        armor += 0 - hsoak
    hp += 0 - (hdm - hsoak)
    hurt = 10
    face_t = 12
    face_k = 1
    start_sound("hurt")

@no_refresh
def move_to(tx_2, ty):
    global mv_ok, mv_ns, mw, mn, mw2, mn2, mv_nx, mv_ny
    mv_ok = 0
    mv_ns = -1
    in_sector(mv_s, tx_2, ty)
    if ins == 1:
        mv_ns = mv_s
    else:
        mw = sec_wf[mv_s]
        for _ in range(sec_wf[mv_s] + sec_wn[mv_s] - sec_wf[mv_s]):
            mn = wall_n[mw]
            if mn >= 0 and mv_ns < 0:
                in_sector(mn, tx_2, ty)
                if ins == 1:
                    mv_ns = mn
            mw += 1
    if mv_ns < 0:
        return
    if sec_f[mv_ns] - sec_f[mv_s] > 24:
        return
    if mv_ns != mv_s and sec_c[mv_ns] - sec_f[mv_ns] < 56:
        return
    mv_ok = 1
    wall_clear(mv_ns, tx_2, ty)
    if wc_ok == 1:
        mw2 = sec_wf[mv_ns]
        for _ in range(sec_wf[mv_ns] + sec_wn[mv_ns] - sec_wf[mv_ns]):
            mn2 = wall_n[mw2]
            if mn2 >= 0 and wc_ok == 1:
                wall_clear(mn2, tx_2, ty)
            mw2 += 1
    if wc_ok == 0:
        mv_ok = 0
    mv_nx = tx_2
    mv_ny = ty

# Wc_ok = 0 if (cx_, cy_) is within mv_r of a wall in sector ws_ that blocks a body standing on floor sec_f[mv_ns]
@no_refresh
def wall_clear(ws, cx, cy):
    global wc_ok, cw, cn, blocks, ax, ay, bx, by, ex, ey, el, tt, dx, dy
    wc_ok = 1
    cw = sec_wf[ws]
    for _ in range(sec_wf[ws] + sec_wn[ws] - sec_wf[ws]):
        if wc_ok == 1:
            cn = wall_n[cw]
            blocks = 1
            if cn >= 0:
                if sec_f[cn] - sec_f[mv_ns] <= 24 and sec_c[cn] - sec_f[cn] >= 56 and sec_f[ws] - sec_f[mv_ns] <= 24 and sec_c[ws] - sec_f[ws] >= 56:
                    blocks = 0
            if blocks == 1:
                ax = vx[wall_a[cw]]
                ay = vy[wall_a[cw]]
                bx = vx[wall_b[cw]]
                by = vy[wall_b[cw]]
                ex = bx - ax
                ey = by - ay
                el = ex * ex + ey * ey
                tt = ((cx - ax) * ex + (cy - ay) * ey) / el
                if tt < 0:
                    tt = 0
                if tt > 1:
                    tt = 1
                dx = cx - (ax + ex * tt)
                dy = cy - (ay + ey * tt)
                if dx * dx + dy * dy < mv_r * mv_r:
                    wc_ok = 0
        cw += 1

@no_refresh
def in_sector(is_2, ix, iy):
    global ins, iw, iax, iay
    ins = 1
    iw = sec_wf[is_2]
    for _ in range(sec_wf[is_2] + sec_wn[is_2] - sec_wf[is_2]):
        if ins == 1:
            iax = vx[wall_a[iw]]
            iay = vy[wall_a[iw]]
            if (vx[wall_b[iw]] - iax) * (iy - iay) - (vy[wall_b[iw]] - iay) * (ix - iax) < 0:
                ins = 0
        iw += 1

# Line of sight from (lx0, ly0, lz0) in sector ls to (lx1, ly1, lz1): los = 1 if clear
@no_refresh
def line_of_sight(ls, lx0, ly0, lz0, lx1, ly1, lz1):
    global los, lcur, lt, lsteps, ldone, lbest, lbw, lw, lax, lay, lex, ley, ldx, ldy, lden, lta, ltb, lnx, lzh
    los = 0
    lcur = ls
    lt = 0
    lsteps = 0
    ldone = 0
    while ldone == 0 and lsteps < 24:
        lsteps += 1
        lbest = 2
        lbw = -1
        lw = sec_wf[lcur]
        for _ in range(sec_wf[lcur] + sec_wn[lcur] - sec_wf[lcur]):
            lax = vx[wall_a[lw]]
            lay = vy[wall_a[lw]]
            lex = vx[wall_b[lw]] - lax
            ley = vy[wall_b[lw]] - lay
            ldx = lx1 - lx0
            ldy = ly1 - ly0
            lden = ldx * ley - ldy * lex
            if lden > 0.0001 or lden < -0.0001:
                lta = ((lax - lx0) * ley - (lay - ly0) * lex) / lden
                ltb = ((lax - lx0) * ldy - (lay - ly0) * ldx) / lden
                if lta > lt + 0.0001 and lta < lbest and ltb >= 0 and ltb <= 1:
                    lbest = lta
                    lbw = lw
            lw += 1
        if lbw < 0 or lbest >= 1:
            los = 1
            ldone = 1
        else:
            lnx = wall_n[lbw]
            if lnx < 0:
                ldone = 1
            else:
                lzh = lz0 + (lz1 - lz0) * lbest
                if lzh <= sec_f[lnx] or lzh >= sec_c[lnx] or lzh <= sec_f[lcur] or lzh >= sec_c[lcur]:
                    ldone = 1
                else:
                    lcur = lnx
                    lt = lbest
