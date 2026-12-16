# pyrite: sprite=Game
# What else lives in the manor: watchers, pits, paintings.
import math

@no_refresh
def watcher_charge(wcm):
    global wa_st, wa_run, wa_face
    if wa_on == 1 and wa_st == 0:
        wa_st = 1
        wa_run = 0
        wa_face = 1
        start_sound("shriek")
        say_msg(wcm)

# Any noise within this many tiles of the Watcher sets it off
@no_refresh
def make_noise(nrad):
    if act == 1 and wa_on == 1 and wa_st == 0:
        if abs(math.floor(wa_x / 32) - math.floor(px / 32)) + abs(math.floor(wa_y / 32) - math.floor(py / 32)) <= nrad:
            watcher_charge("THE NOISE WOKE THE WATCHER!")

# A room or two away: reachable, 8-20 steps from you, and out of sight
@no_refresh
def spawn_near_room():
    global sp_ok, sp4, spr, spmax, spi, sp_x, sp_y
    bfs_from_player()
    sp_ok = 0
    sp4 = 0
    for _ in range(160):
        if sp_ok == 0:
            rnd(RW * RH)
            spr = r
            spmax = 26
            if sp4 > 80:
                spmax = 45
            if spr != cur_room and rtype[spr] < 10 and rtype[spr] != 4:
                spi = (roy[spr] + math.floor(rhh[spr] / 2)) * W + rox[spr] + math.floor(rww[spr] / 2)
                if wmap[spi] == 1 and seen[spi] == bfs_id and dist[spi] >= 8 and dist[spi] <= spmax and vis[spi] < vis_id:
                    sp_x = spi % W * 32 + 16
                    sp_y = math.floor(spi / W) * 32 + 16
                    sp_ok = 1
        sp4 += 1

@no_refresh
def spawn_far():
    global sp_ok, sp3, spr, spi, sp_x, sp_y
    sp_ok = 0
    sp3 = 0
    for _ in range(60):
        if sp_ok == 0:
            rnd(RW * RH)
            spr = r
            if spr != cur_room and rtype[spr] < 10 and rtype[spr] != 4:
                spi = (roy[spr] + math.floor(rhh[spr] / 2)) * W + rox[spr] + math.floor(rww[spr] / 2)
                if wmap[spi] == 1 and abs(spi % W - math.floor(px / 32)) + abs(math.floor(spi / W) - math.floor(py / 32)) > 10:
                    sp_x = spi % W * 32 + 16
                    sp_y = math.floor(spi / W) * 32 + 16
                    sp_ok = 1
        sp3 += 1

@no_refresh
def update_threats():
    global ct, last_ct, pit_now, last_safe, balert, btimer, blurk, bmode, litok, wa_cd, wa_on, wa_x, wa_y, wa_st, wa_s, wa_hear, wa_life, wdd, wa_run, wdx4, wdy4, wdd4, hurt, hp, dcause, wpi, wtx7, wty7, wbest, wnext, wn, wni, wdx5, wdy5, wdd5, wsp, wa_face, plf, ply, plx, pli, pld, pl_i, pl_t, pa_i, pa_cd, pwy, pwx, r, pa_l, pa_f, pa_gone, pa_had, pcx7, pcy7, pdd, pins
    ct = math.floor((py + 6) / 32) * W + math.floor(px / 32)
    if ct != last_ct:
        last_ct = ct
        if obj[ct] == 74 and rugt[ct] == 1:
            pit_now = ct
        else:
            last_safe = ct
        if creak[ct] == 1 and sneaking == 0:
            start_sound("creak")
            jr_unlock(4)
            say_msg("THE FLOORBOARD CREAKS LOUDLY!")
            make_noise(999)
            if night_now == 1 and vdead == 0:
                balert = 240
                btimer = 0
                blurk = 0
                if bmode == 3:
                    bmode = 0
    litok = 0
    if light == 1 or night_now == 0:
        litok = 1
    if wa_on == 0:
        wa_cd -= 1
        if wa_cd <= 0:
            spawn_near_room()
            if sp_ok == 1:
                wa_on = 1
                wa_x = sp_x
                wa_y = sp_y
                wa_st = 0
                wa_s = 0
                wa_hear = 0
                wa_life = 1800
            else:
                wa_cd = 60
    elif wa_st == 0:
        wa_life -= 1
        if wa_life <= 0 and wa_s == 0:
            wa_on = 0
            wa_cd = 300
        vis_at(wa_x, wa_y)
        facing(wa_x, wa_y)
        wdd = math.sqrt((wa_x - px) * (wa_x - px) + (wa_y - py) * (wa_y - py))
        if vv == 1 and face_ok == 1 and wdd < 260 and (litok == 1 or wdd < 110):
            if wa_s == 0:
                start_sound("whisper")
            wa_s += 1
            if wa_s >= 30 + (3 - diff) * 4:
                watcher_charge("IT SAW YOU LOOKING!")
        elif wa_s > 0:
            wa_s -= 0.5
        if moving == 1 and sneaking == 0 and wdd < 150:
            wa_hear += 1
            if wa_hear > 25:
                watcher_charge("IT HEARD YOUR FOOTSTEPS!")
        elif wa_hear > 0:
            wa_hear -= 1
    else:
        wa_run += 1
        if wa_run % 15 == 1:
            bfs_from_player()
        wdx4 = px - wa_x
        wdy4 = py + 4 - wa_y
        wdd4 = math.sqrt(wdx4 * wdx4 + wdy4 * wdy4)
        if wdd4 < 24:
            start_sound("bite")
            hurt = 60
            if cheat_inv == 0:
                hp += 0 - (24 + nightn * 4)
            dcause = "TORN APART BY THE WATCHER"
            say_msg("THE PALE THING TEARS INTO YOU")
            wa_on = 0
            wa_cd = pick_random(900, 1500)
        elif wa_run > 360:
            wa_on = 0
            wa_cd = pick_random(600, 900)
        else:
            wpi = math.floor(wa_y / 32) * W + math.floor(wa_x / 32)
            wtx7 = px
            wty7 = py + 4
            if wdd4 > 40 and seen[wpi] == bfs_id:
                wbest = dist[wpi]
                wnext = wpi
                wn = 0
                for _ in range(4):
                    wni = wpi + 1
                    if wn == 1:
                        wni = wpi - 1
                    elif wn == 2:
                        wni = wpi + W
                    elif wn == 3:
                        wni = wpi - W
                    if seen[wni] == bfs_id and dist[wni] < wbest:
                        wbest = dist[wni]
                        wnext = wni
                    wn += 1
                if wnext != wpi:
                    wtx7 = wnext % W * 32 + 16
                    wty7 = math.floor(wnext / W) * 32 + 16
            wdx5 = wtx7 - wa_x
            wdy5 = wty7 - wa_y
            wdd5 = math.sqrt(wdx5 * wdx5 + wdy5 * wdy5)
            if wdd5 > 0.5:
                wsp = 4.6 + diff * 0.3
                if wdd5 < wsp:
                    wsp = wdd5
                wa_x += wdx5 / wdd5 * wsp
                wa_y += wdy5 / wdd5 * wsp
                if abs(wdx5) > 1:
                    wa_face = 1
                    if wdx5 < 0:
                        wa_face = -1
            if wa_run % 9 == 0:
                start_sound("footstep")
    plf = -1
    ply = vly
    for _ in range(vhy + 1 - vly):
        plx = vlx
        for _ in range(vhx + 1 - vlx):
            pli = ply * W + plx
            if ptr[pli] == 1 and vis[pli] >= vis_id:
                jr_unlock(2)
                if plf == -1:
                    facing(plx * 32 + 16, ply * 32 + 30)
                    pld = abs(plx * 32 + 16 - px) + abs(ply * 32 + 30 - py)
                    if face_ok == 1 and pld < 320 and (litok == 1 or pld < 120):
                        plf = pli
            plx += 1
        ply += 1
    if plf >= 0:
        if plf != pl_i:
            pl_i = plf
            pl_t = 0
            say_msg("KEEP YOUR LIGHT ON IT...")
        pl_t += 1
        if pl_t >= 300:
            ptr[pl_i] = 2
            if pl_i == pa_i:
                pa_i = -1
                pa_cd = pick_random(900, 1500)
            pl_i = -1
            pl_t = 0
            start_sound("seal_hum")
            say_msg("ITS EYES STOP FOLLOWING YOU. IT'S SAFE NOW")
    elif pl_t > 0:
        pl_t -= 0.5
    if night_now == 0 or nightn < 2 and diff < 2 and cheat_po == 0:
        if pa_i >= 0:
            pa_i = -1
    elif pa_i < 0:
        pa_cd -= 1
        if pa_cd <= 0:
            pa_cd = 30
            pwy = vly
            for _ in range(vhy + 1 - vly):
                pwx = vlx
                for _ in range(vhx + 1 - vlx):
                    r = pwy * W + pwx
                    if pa_i < 0 and ptr[r] == 1 and vis[r] >= vis_id and abs(pwx - math.floor(px / 32)) + abs(pwy - math.floor(py / 32)) < 8:
                        pa_i = r
                        pa_l = 0
                        pa_f = 0
                        pa_gone = 0
                        pa_had = 1
                        start_sound("whisper")
                        jr_unlock(2)
                        say_msg("A PORTRAIT IS WATCHING YOU. LIGHT IT!")
                    pwx += 1
                pwy += 1
    else:
        pcx7 = pa_i % W * 32 + 16
        pcy7 = math.floor(pa_i / W) * 32 + 30
        facing(pcx7, pcy7)
        pdd = math.sqrt((pcx7 - px) * (pcx7 - px) + (pcy7 - py) * (pcy7 - py))
        pins = 0
        if vis[pa_i] >= vis_id and pdd < 290:
            pins = 1
        if pins == 1:
            pa_had = 1
            pa_gone = 0
            if pa_f >= 3 and pdd < 100:
                start_sound("shriek")
                hurt = 60
                if cheat_inv == 0:
                    hp = 0
                dcause = "THE PORTRAIT TOOK YOU"
                say_msg("IT CAUGHT UP WITH YOU")
                pa_i = -1
        else:
            pa_gone += 1
            if pa_had == 1 and pa_gone >= 60:
                portrait_jump()

# You stepped on a rug that hides a pit
def pit_fall(pft):
    global hurt, hp, dcause, pghost, ptries, pout, mprev2, pmeter, ptime, ppress, px, py, last_ct, vis_dirty
    make_noise(14)
    obj[pft] = 76
    rugt[pft] = 0
    wmap[pft] = 1
    jr_unlock(5)
    start_sound("door_slam")
    hurt = 40
    if cheat_inv == 0:
        hp += 0 - (10 + nightn * 2)
    dcause = "STUCK IN A PIT UNDER A RUG"
    pghost = 100
    ptries = 0
    pout = 0
    mprev2 = 1
    while pout == 0 and hp > 0:
        ptries += 1
        pmeter = ptries * 8
        ptime = 150
        while ptime > 0 and pout == 0:
            ptime -= 1
            ppress = 0
            if key_pressed("space") or key_pressed("e") or mouse_down():
                if mprev2 == 0:
                    ppress = 1
                mprev2 = 1
            else:
                mprev2 = 0
            if ppress == 1:
                pmeter += 7
            pmeter -= 1.1
            if pmeter < 0:
                pmeter = 0
            if pmeter >= 100:
                pout = 1
            render()
            draw_pit(pmeter, ptime)
        if pout == 0:
            start_sound("fight_miss")
            hurt = 30
            if cheat_inv == 0:
                hp += 0 - (6 + nightn * 2 + ptries * 2)
            say_msg("YOU SLIP BACK DOWN!")
    pghost = 0
    wmap[pft] = 0
    if hp > 0:
        px = last_safe % W * 32 + 16
        py = math.floor(last_safe / W) * 32 + 10
        last_ct = last_safe
        vis_dirty = 1
        start_sound("pickup")
        say_msg("YOU CLAW YOUR WAY OUT OF THE PIT")

@no_refresh
def draw_pit(pm, pt):
    set_pen_size_to(70)
    set_pen_color_to("#0a0406")
    go_to_xy(-200, 30)
    pen_down()
    go_to_xy(200, 30)
    pen_up()
    draw_text("YOU FELL INTO A PIT!", -114, 52)
    draw_text("MASH SPACE (OR TAP) TO CLIMB OUT", -186, 30)
    set_pen_size_to(12)
    set_pen_color_to("#2a1010")
    go_to_xy(-150, 8)
    pen_down()
    go_to_xy(150, 8)
    pen_up()
    set_pen_color_to("#c9a24a")
    go_to_xy(-150, 8)
    pen_down()
    go_to_xy(-150 + pm * 3, 8)
    pen_up()
    set_pen_size_to(3)
    set_pen_color_to("#a01020")
    go_to_xy(-150, -2)
    pen_down()
    go_to_xy(-150 + pt * 2, -2)
    pen_up()

@no_refresh
def jr_unlock(jk_2):
    if jr_seen[jk_2] == 0:
        jr_seen[jk_2] = 1
        start_sound("search")
        say_msg(join(join("NEW JOURNAL ENTRY: ", jr_title[jk_2]), " (M)"))

@no_refresh
def port_ok(pc):
    global pok
    pok = 0
    if pc > W and pc < W * H - W:
        if tiles[pc] >= 4 and tiles[pc] < 13 and ptr[pc] == 0:
            if tiles[pc + W] >= 15 and tiles[pc + W] <= 24 and tiles[pc - W] < 15:
                if tiles[pc - 1] < 15 and tiles[pc + 1] < 15:
                    pok = 1

# An ignored portrait leaves its frame and turns up on a wall ahead of you, out of sight
@no_refresh
def portrait_jump():
    global pjx, pjy, pjd, pj1, pjc, pq2, pok, pa_i, pa_f, pa_had, pa_gone
    pjx = math.floor(px / 32) + ldx[ldir] * 5
    pjy = math.floor((py + 4) / 32) + ldy[ldir] * 5
    pjd = -1
    pj1 = 0
    for _ in range(120):
        if pjd == -1:
            pjc = (math.floor(pjy / 1) + pick_random(-5, 5)) * W + math.floor(pjx / 1) + pick_random(-5, 5)
            port_ok(pjc)
            if pok == 1:
                pq2 = 0
                for _ in range(7):
                    if ptr[pjc + pq2 - 3] > 0:
                        pok = 0
                    pq2 += 1
            if pok == 1 and vis[pjc] < vis_id:
                pjd = pjc
        pj1 += 1
    if pjd >= 0:
        ptr[pa_i] = 3
        ptr[pjd] = 1
        pa_i = pjd
        pa_f += 1
        pa_had = 0
        pa_gone = 0
        start_sound("scrape")
        if pa_f >= 3:
            say_msg("IT HAS FOLLOWED YOU 3 TIMES. DON'T GO NEAR IT")
        else:
            say_msg(join(join("A FRAME IS EMPTY... IT FOLLOWED YOU (", pa_f), "/3)"))
