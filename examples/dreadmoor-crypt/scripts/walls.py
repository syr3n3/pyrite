# pyrite: sprite=Game
# Draws the rooms: walls, floors and ceilings, seen through the doorways between them.
import math

# Pass 1 walks the sectors front to back through their portals (with per-column clipping) and
# RECORDS what to draw: wall stamps (real texture costumes), pen strokes and sprite stamps,
# Grouped by sector visit. Pass 2 replays the visits back to front, so nearer things always
# Cover farther ones: which is what lets whole costumes be stamped without cutting them.
@no_refresh
def render():
    global frame_id, rc, pcos, psin, qh, rv, ri
    frame_id += 1
    rc = 0
    for _ in range(NC):
        ctop[rc] = VT
        cbot[rc] = VB
        zbuf[rc] = 99999
        rc += 1
    pcos = math.cos(pang)
    psin = math.sin(pang)
    q_s.clear()
    q_l.clear()
    q_r.clear()
    ws_x.clear()
    ws_y.clear()
    ws_z.clear()
    ws_c.clear()
    ws_b.clear()
    pn_x.clear()
    pn_a.clear()
    pn_b.clear()
    pn_c.clear()
    sp_x.clear()
    sp_y.clear()
    sp_z.clear()
    sp_c.clear()
    sp_b.clear()
    sp_d.clear()
    v_ws.clear()
    v_pn.clear()
    v_sp.clear()
    q_s.append(psec)
    q_l.append(0)
    q_r.append(NC - 1)
    qh = 0
    while qh < len(q_s) and qh < 80:
        v_ws.append(len(ws_x))
        v_pn.append(len(pn_x))
        v_sp.append(len(sp_x))
        draw_sector(q_s[qh], q_l[qh], q_r[qh])
        qh += 1
    v_ws.append(len(ws_x))
    v_pn.append(len(pn_x))
    v_sp.append(len(sp_x))
    erase_all()
    set_pen_size_to(colw)
    rv = qh - 1
    while rv >= 0:
        ri = v_ws[rv]
        for _ in range(v_ws[rv + 1] - v_ws[rv]):
            switch_costume_to(ws_c[ri])
            set_size_to(ws_z[ri])
            set_effect_to("brightness", ws_b[ri])
            go_to_xy(ws_x[ri], ws_y[ri])
            stamp()
            ri += 1
        ri = v_pn[rv]
        for _ in range(v_pn[rv + 1] - v_pn[rv]):
            pen_seg(pn_x[ri], pn_a[ri], pn_b[ri], pn_c[ri])
            ri += 1
        ri = v_sp[rv]
        for _ in range(v_sp[rv + 1] - v_sp[rv]):
            switch_costume_to(sp_c[ri])
            set_size_to(sp_z[ri])
            set_effect_to("brightness", sp_b[ri])
            go_to_xy(sp_x[ri], sp_y[ri])
            stamp()
            ri += 1
        rv -= 1
    clear_graphic_effects()

@no_refresh
def pen_rec(rx, ra, rb, rcol):
    pn_x.append(rx)
    pn_a.append(ra)
    pn_b.append(rb)
    pn_c.append(rcol)

@no_refresh
def draw_sector(ds, dl, dr):
    global sf, sc, slt, sh0, sh1, sh2, sh3, fb1, fb2, fb3, cb1, cb2, cb3, dw, wax, way, wbx, wby, az, bz, atx, btx, ua, ub, tcl, sxa, sxb, c0_2, c1
    sf = sec_f[ds]
    sc = sec_c[ds]
    slt = sec_light[ds]
    if sec_seen[ds] != frame_id:
        sec_seen[ds] = frame_id
        sector_sprites(ds)
    slt = sec_light[ds] + dark
    if slt > 5:
        slt = 5
    sh0 = slt
    sh1 = slt + 1
    sh2 = slt + 2
    sh3 = slt + 3
    if sh1 > 5:
        sh1 = 5
    if sh2 > 5:
        sh2 = 5
    if sh3 > 5:
        sh3 = 5
    fb1 = HORIZ - (eye - sf) * FOC / 260
    fb2 = HORIZ - (eye - sf) * FOC / 520
    fb3 = HORIZ - (eye - sf) * FOC / 780
    cb1 = HORIZ + (sc - eye) * FOC / 260
    cb2 = HORIZ + (sc - eye) * FOC / 520
    cb3 = HORIZ + (sc - eye) * FOC / 780
    dw = sec_wf[ds]
    for _ in range(sec_wf[ds] + sec_wn[ds] - sec_wf[ds]):
        wax = vx[wall_a[dw]] - ppx
        way = vy[wall_a[dw]] - ppy
        wbx = vx[wall_b[dw]] - ppx
        wby = vy[wall_b[dw]] - ppy
        if (wbx - wax) * (0 - way) - (wby - way) * (0 - wax) > 0:
            az = wax * pcos + way * psin
            bz = wbx * pcos + wby * psin
            if az > 1 or bz > 1:
                atx = wax * psin - way * pcos
                btx = wbx * psin - wby * pcos
                ua = 0
                ub = wall_len[dw]
                if az < 1:
                    tcl = (1 - az) / (bz - az)
                    atx = atx + (btx - atx) * tcl
                    ua = ua + (ub - ua) * tcl
                    az = 1
                if bz < 1:
                    tcl = (1 - bz) / (az - bz)
                    btx = btx + (atx - btx) * tcl
                    ub = ub + (ua - ub) * tcl
                    bz = 1
                sxa = atx * FOC / az
                sxb = btx * FOC / bz
                if sxa > sxb:
                    c0_2 = math.floor(((sxb + 240) / colw - 0.5) / 1) + 1
                    c1 = math.floor(((sxa + 240) / colw - 0.5) / 1)
                    if c0_2 < dl:
                        c0_2 = dl
                    if c1 > dr:
                        c1 = dr
                    if c0_2 <= c1:
                        draw_wall(dw, ds, c0_2, c1, sxa, sxb, az, bz, ua, ub)
        dw += 1

@no_refresh
def draw_wall(gw, gs, gc0, gc1, gsxa, gsxb, gaz, gbz, gua, gub):
    global izl, izr, uzl, uzr, gn, gtex, nf, nc, solid, gop_t, gop_b, sth, run_open, pend, nruns, gc, gxc, gt, giz, gz, gu, gsc, gyc, gyf, gsh, gtop, gbot, gyb, gyt, st_t, st_b, gucol, r_c1, r_top, r_bot, r_c0, r_u, r_sh, ntop, gyu, nbot, gyl
    izl = 1 / gbz
    izr = 1 / gaz
    uzl = gub / gbz
    uzr = gua / gaz
    gn = wall_n[gw]
    gtex = wall_t[gw]
    nf = 0
    nc = 0
    solid = 1
    if gn >= 0:
        nf = sec_f[gn]
        nc = sec_c[gn]
        gop_t = nc
        if sc < gop_t:
            gop_t = sc
        gop_b = nf
        if sf > gop_b:
            gop_b = sf
        if gop_t > gop_b:
            solid = 0
    sth = (sc - sf) / 32
    run_open = 0
    pend = 0
    nruns = 0
    gc = gc0
    for _ in range(gc1 + 1 - gc0):
        if ctop[gc] > cbot[gc]:
            gxc = (gc + 0.5) * colw - 240
            gt = (gxc - gsxb) / (gsxa - gsxb)
            giz = izl + (izr - izl) * gt
            gz = 1 / giz
            gu = (uzl + (uzr - uzl) * gt) * gz
            gsc = FOC * giz
            gyc = HORIZ + (sc - eye) * gsc
            gyf = HORIZ + (sf - eye) * gsc
            gsh = slt + math.floor(gz / 260)
            if gsh > 5:
                gsh = 5
            if gtex == 6:
                gsh = 0
            gtop = ctop[gc]
            gbot = cbot[gc]
            if gyc < gtop:
                gyb = gyc
                if gyb < gbot:
                    gyb = gbot
                flat_span(gxc, gtop, gyb, gs * 6, cb1, cb2, cb3, 1)
            if gyf > gbot:
                gyt = gyf
                if gyt > gtop:
                    gyt = gtop
                flat_span(gxc, gyt, gbot, gs * 6, fb1, fb2, fb3, 0)
            if solid == 1:
                st_t = gyc
                if st_t > gtop:
                    st_t = gtop
                st_b = gyf
                if st_b < gbot:
                    st_b = gbot
                if st_t > st_b:
                    col_st[gc] = st_t
                    col_sb[gc] = st_b
                    col_sc[gc] = gsc
                    col_u[gc] = gu
                    col_sh[gc] = gsh
                    gucol = math.floor(gu / 4) % 32
                    if run_open == 1 and gucol == r_u and gc == r_c1 + 1 and gsh == r_sh:
                        r_c1 = gc
                        if gyc > r_top:
                            r_top = gyc
                        if gyf < r_bot:
                            r_bot = gyf
                    else:
                        flush_run()
                        run_open = 1
                        r_c0 = gc
                        r_c1 = gc
                        r_u = gucol
                        r_sh = gsh
                        r_top = gyc
                        r_bot = gyf
                else:
                    flush_run()
                ctop[gc] = gbot - 1
                zbuf[gc] = gz
            else:
                ntop = gyc
                if ntop > gtop:
                    ntop = gtop
                if nc < sc:
                    gyu = HORIZ + (nc - eye) * gsc
                    if gyu < gbot:
                        gyu = gbot
                    if gyu > ntop:
                        gyu = ntop
                    if ntop > gyu:
                        wall_strip(gxc, ntop, gyu, sc, gsc, gtex, gu, gsh, 4, lodpx)
                    ntop = gyu
                nbot = gyf
                if nbot < gbot:
                    nbot = gbot
                if nf > sf:
                    gyl = HORIZ + (nf - eye) * gsc
                    if gyl > gtop:
                        gyl = gtop
                    if gyl > nbot:
                        wall_strip(gxc, gyl, nbot, nf, gsc, wall_lt[gw], gu, gsh, 4, lodpx)
                        nbot = gyl
                ctop[gc] = ntop
                cbot[gc] = nbot
                if ntop <= nbot:
                    zbuf[gc] = gz
        else:
            flush_run()
        gc += 1
    if solid == 1:
        flush_run()
        if pend == 1:
            wall_pen_cols(p_c0, p_c1)
    else:
        q_s.append(gn)
        q_l.append(gc0)
        q_r.append(gc1)

# Close the current run of columns that share one texel. Runs are emitted one step late so the
# First and last run of a wall can be drawn with the pen: a stamp may be slightly wider than its
# Run, and the pen keeps the wall's edges exact.
@no_refresh
def flush_run():
    global run_open, pend, nruns, p_c0, p_c1, p_u, p_sh, p_top, p_bot
    if run_open == 1:
        run_open = 0
        if pend == 1:
            if nruns == 1:
                wall_pen_cols(p_c0, p_c1)
            else:
                wall_stamp()
        pend = 1
        nruns += 1
        p_c0 = r_c0
        p_c1 = r_c1
        p_u = r_u
        p_sh = r_sh
        p_top = r_top
        p_bot = r_bot

@no_refresh
def wall_stamp():
    global sx0, sx1, shh, sok, srat, sk
    sx0 = p_c0 * colw - 240
    sx1 = (p_c1 + 1) * colw - 240
    shh = p_top - p_bot
    sok = 0
    if shh >= 40 and shh <= 536:
        srat = shh / ((sx1 - sx0) * 1.08)
        sk = -1
        if srat >= 85.3:
            sk = 0
        elif srat >= 42.7:
            sk = 1
        elif srat >= 21.3:
            sk = 2
        elif srat >= 10.7:
            sk = 3
        elif srat >= 5.33:
            sk = 4
        if sk >= 0:
            ws_x.append((sx0 + sx1) / 2)
            ws_y.append((p_top + p_bot) / 2)
            ws_z.append(shh / 2.56)
            ws_c.append(152 + (gtex * 32 + p_u) * 5 + sk)
            ws_b.append(br_tab[p_sh])
            sok = 1
    if sok == 0:
        wall_pen_cols(p_c0, p_c1)

@no_refresh
def wall_pen_cols(pc0, pc1):
    global pc
    pc = pc0
    for _ in range(pc1 + 1 - pc0):
        wall_strip((pc + 0.5) * colw - 240, col_st[pc], col_sb[pc], sc, col_sc[pc], gtex, col_u[pc], col_sh[pc], sth, lodpx * 3)
        pc += 1

# A floor or ceiling span, darker with distance (bands at 260/520/780 units)
@no_refresh
def flat_span(fx, fyt, fyb, fbase, fk1, fk2, fk3, fceil):
    if fceil == 1:
        fseg(fx, fyt, fyb, fk1, 9999, sec_cc[fbase + sh0])
        fseg(fx, fyt, fyb, fk2, fk1, sec_cc[fbase + sh1])
        fseg(fx, fyt, fyb, fk3, fk2, sec_cc[fbase + sh2])
        fseg(fx, fyt, fyb, -9999, fk3, sec_cc[fbase + sh3])
    else:
        fseg(fx, fyt, fyb, -9999, fk1, sec_fc[fbase + sh0])
        fseg(fx, fyt, fyb, fk1, fk2, sec_fc[fbase + sh1])
        fseg(fx, fyt, fyb, fk2, fk3, sec_fc[fbase + sh2])
        fseg(fx, fyt, fyb, fk3, 9999, sec_fc[fbase + sh3])

# Record the part of [fb_, ft_] that lies inside [lo_, hi_]
@no_refresh
def fseg(sx, ft, fb, lo, hi, scol):
    global s_hi, s_lo
    s_hi = ft
    if s_hi > hi:
        s_hi = hi
    s_lo = fb
    if s_lo < lo:
        s_lo = lo
    if s_hi > s_lo:
        pen_rec(sx, s_hi, s_lo, scol)

# One pen-textured wall column from screen y wt_ down to wb_; texel row 0 sits at height whanch,
# Each texel row is wth world units tall
@no_refresh
def wall_strip(wx, wt, wb, whanch, wsc, wtx, wu, wsh, wth, wlod):
    global ucol, tbase, texh, wv, wy, wguard, wk, wcol, wk2, wyn
    ucol = math.floor(wu / 4) % 32
    tbase = ((wtx * 6 + wsh) * 32 + ucol) * 32
    texh = wth * wsc
    if texh < wlod:
        pen_rec(wx, wt, wb, txavg[(wtx * 6 + wsh) * 32 + ucol])
    else:
        wv = (whanch - (eye + (wt - HORIZ) / wsc)) / wth
        wy = wt
        wguard = 0
        while wy > wb and wguard < 48:
            wguard += 1
            wk = math.floor(wv / 1)
            wcol = tx[tbase + wk % 32]
            wk2 = wk + 1
            while tx[tbase + wk2 % 32] == wcol and wk2 < wk + 32:
                wk2 += 1
            wyn = HORIZ + (whanch - wk2 * wth - eye) * wsc
            if wyn < wb:
                wyn = wb
            pen_rec(wx, wy, wyn, wcol)
            wy = wyn
            wv = wk2

# A vertical stroke one column wide from y1 down to y2
@no_refresh
def pen_seg(px, y1, y2, pcol):
    set_pen_color_to(pcol)
    if y1 - y2 > colw:
        go_to_xy(px, y1 - hw2)
        pen_down()
        go_to_xy(px, y2 + hw2)
        pen_up()
    else:
        go_to_xy(px, (y1 + y2) / 2)
        pen_down()
        pen_up()
