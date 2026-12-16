# pyrite: sprite=Game
# The second act: the courtyard and the werewolf in it.
import math

def act2_intro():
    global cutscene, skip, csf, pghost, ws, pdir, ldir, h4, wtimer, cs_title, cs_sub
    stop_all_sounds()
    cutscene = 1
    skip = 0
    csf = 0
    pghost = 0
    build_courtyard()
    ws = 2
    pdir = 2
    ldir = 4
    cs_hold("THE DOOR IS UNLOCKED. FRESH AIR...", 50)
    if skip == 0:
        start_sound("wolf_howl")
    h4 = 0
    for _ in range(80):
        if skip == 0:
            csf += 1
            cs_render("AN IRON FENCE. A HOWL IN THE DARK.")
            if h4 > 30:
                switch_costume_to("big")
                go_to_xy(wx - px, py - wy + 4)
                switch_costume_to("weyes2")
                set_size_to(100 + (h4 - 30))
                stamp()
                set_size_to(100)
        h4 += 1
    skip = 0
    ws = 4
    wtimer = 200
    cs_title = "ACT II"
    cs_sub = "THE COURTYARD"
    cs_hold("", 45)
    cs_title = ""
    cutscene = 0
    say_msg("HE'S HUNGRY... MAYBE FEED HIM SOMETHING")
    jr_unlock(6)

@no_refresh
def build_courtyard():
    global act, y0, y1, x1, ci, y9, vis_id, vis_dirty, map_w, map_h, mbx0, mby0, mbx1, mby1, y2, crow, x2, cc, exit_idx, px, py, wtx, wty, sheep_hx, sheep_hy, grind_i, y3, wx, wy, sheep_x, sheep_y, sheep_on, meat_on, ws, wtimer, wdir, noise, wdead, wanim, pdir, cur_room, bfs_id
    act = 2
    if len(tiles) != W * H:
        tiles.clear()
        obj.clear()
        loot.clear()
        seen.clear()
        dist.clear()
        wmap.clear()
        y0 = 0
        for _ in range(W * H):
            tiles.append(0)
            obj.append(0)
            loot.append(0)
            seen.append(0)
            dist.append(0)
            wmap.append(0)
            y0 += 1
    y1 = 0
    for _ in range(H):
        x1 = 0
        for _ in range(W):
            ci = y1 * W + x1
            tiles[ci] = 1
            obj[ci] = 0
            loot[ci] = 0
            x1 += 1
        y1 += 1
    vis.clear()
    mapped.clear()
    y9 = 0
    for _ in range(W * H):
        vis.append(0)
        mapped.append(0)
        y9 += 1
    vis_id = 1
    vis_dirty = 1
    mk_x.clear()
    mk_y.clear()
    mk_t.clear()
    map_w = 48
    map_h = 37
    mbx0 = 9999
    mby0 = 9999
    mbx1 = -1
    mby1 = -1
    cyard.clear()
    cyard.append("MMMMMMMMMMMMMMMMMMMMMMDMMMMMMMMMMMMMMMMMMMMMMMMM")
    cyard.append("F..L..........,,,,,,,,P,,,,,,,,..........L.....F")
    cyard.append("F.............,.......,.......,................F")
    cyard.append("F..TT...HHHHH.,..S....,....S..,.HHHHH....TT....F")
    cyard.append("F..TT...H...H.,.......,.......,.H...H....TT....F")
    cyard.append("F.......H.C.H.,,,,,,,,O,,,,,,,,.H.C.H..........F")
    cyard.append("F.......H...H.,.......,.......,.H...H......B...F")
    cyard.append("F..B....HH.HH.,.......,.......,.HH.HH..........F")
    cyard.append("F.............,..HHHH.,.HHHH..,................F")
    cyard.append("F....T........,..H....,....H..,........T.......F")
    cyard.append("F....T....L...,..H..W.,....H..,...L....T.......F")
    cyard.append("F.............,..HHHH.,.HHHH..,................F")
    cyard.append("F,,,,,,,,,,,,,,,,,,,,,O,,,,,,,,,,,,,,,,,,,,,,,,F")
    cyard.append("F...HHHHHHH...,.......,.......,...HHHHHHH......F")
    cyard.append("F...H.....H...,..TT...,...TT..,...H.....H..B...F")
    cyard.append("F...H..C..H...,..TT...,...TT..,...H..C..H......F")
    cyard.append("F...H.....H...,.......,.......,...H.....H......F")
    cyard.append("F...HHH.HHH...,...S...,...S...,...HHH.HHH......F")
    cyard.append("F.............,.......,.......,................F")
    cyard.append("F..L....T.....,,,,,,,,,,,,,,,,,.....T.....L....F")
    cyard.append("F.......T.............,................T.......F")
    cyard.append("FHHHHHHHHHHHH.........,.........HHHHHHHHH......F")
    cyard.append("F........H..H....B....,....B....H..........X...F")
    cyard.append("F...Q....H..H.........,.........H.......TT.....F")
    cyard.append("F........H..H....L....,....L....H....C..TT.....F")
    cyard.append("FHHHH.HHHH..HHHHHHH...,...HHHHHHH..............F")
    cyard.append("F.....................,........................F")
    cyard.append("F.....T...............,...............T........F")
    cyard.append("F.....................,........................F")
    cyard.append("FFFFFFFFFFFFFFFFFFFFFFGFFFFFFFFFFFFFFFFFFFFFFFFF")
    cyard.append("..T.......T.....T.....,....T.......T......T.....")
    cyard.append("......T...........L...,...L..........T..........")
    cyard.append("...T........T.........,.........T.........T.....")
    cyard.append(".........T............,...............T.........")
    cyard.append("..T...........T.......,......T...........T......")
    cyard.append("......................,.........................")
    cyard.append("....T.......T.........,...........T.......T.....")
    lamps.clear()
    y2 = 0
    for _ in range(len(cyard)):
        crow = cyard[y2]
        x2 = 0
        for _ in range(len(crow)):
            cc = letter_of(x2 + 1, crow)
            ci = y2 * W + x2
            tiles[ci] = 23
            if cc == "M":
                tiles[ci] = 13
            elif cc == "D":
                tiles[ci] = 31
            elif cc == "F":
                tiles[ci] = 3
            elif cc == "G":
                tiles[ci] = 30
                exit_idx = ci
            elif cc == ",":
                tiles[ci] = 24
            elif cc == "P":
                tiles[ci] = 24
                px = x2 * 32 + 16
                py = y2 * 32 + 10
            elif cc == "W":
                wtx = x2
                wty = y2
            elif cc == "H":
                obj[ci] = 65
            elif cc == "T":
                obj[ci] = 66
            elif cc == "O":
                obj[ci] = 67
            elif cc == "S":
                obj[ci] = 68
            elif cc == "B":
                obj[ci] = 69
            elif cc == "C":
                obj[ci] = 70
                rnd(100)
                if r < 40:
                    loot[ci] = 3
                elif r < 70:
                    loot[ci] = 5
                else:
                    loot[ci] = 6
            elif cc == "Q":
                sheep_hx = x2 * 32 + 16
                sheep_hy = y2 * 32 + 16
            elif cc == "X":
                obj[ci] = 72
                grind_i = ci
            elif cc == "L":
                obj[ci] = 71
                lamps.append(ci)
            x2 += 1
        y2 += 1
    y3 = 0
    for _ in range(W * H):
        walkable(y3)
        wmap[y3] = wok
        y3 += 1
    wx = wtx * 32 + 16
    wy = wty * 32 + 16
    sheep_x = sheep_hx
    sheep_y = sheep_hy
    sheep_on = 0
    meat_on = 0
    ws = 0
    wtimer = 900
    wdir = 2
    noise = 0
    wdead = 0
    wanim = 0
    pdir = 2
    cur_room = -1
    bfs_id += 1

@no_refresh
def update_wolf():
    global wanim, wd, wspd, btimer, ws, wtimer, noise, meat_bfs, meat_on, tcx, tcy, ddx, ddy, dd, wx, wy, wi3, bestd, nbi, wtx, wty, wdir, hp, dcause, hurt, wk, lr
    if wdead == 1:
        return
    wanim += 1
    wd = abs(wx - px) + abs(wy - py)
    wspd = 0
    if ws == 0:
        wspd = 2.2 * d_bmul[diff]
        btimer -= 1
        if btimer <= 0:
            btimer = 20
            bfs_from_player()
        if wd > 190 and wd < 380 and pick_random(1, 400) == 1:
            ws = 2
            wtimer = 120
    elif ws == 1:
        wtimer -= 1
        if wd < 300:
            if moving == 1:
                if sneaking == 1:
                    noise += 0.3 * (1 + (300 - wd) / 300)
                else:
                    noise += 1.5 * (1 + (300 - wd) / 300)
            else:
                noise -= 1.2
        else:
            noise -= 2
        if noise < 0:
            noise = 0
        if wanim % 90 == 0 and wd < 400:
            start_sound("snore")
        if noise >= 100:
            ws = 3
            wtimer = 60
            noise = 0
            start_sound("wolf_roar")
            say_msg("YOU WOKE HIM UP!")
            bfs_from_player()
        elif wtimer <= 0:
            ws = 0
            wtimer = pick_random(900, 1300)
            noise = 0
            start_sound("wolf_growl")
            say_msg("HE WAKES UP... HUNGRY AGAIN")
    elif ws == 2:
        wtimer -= 1
        if wd < 140:
            ws = 3
            wtimer = 50
            start_sound("wolf_roar")
            say_msg("AMBUSH!")
        elif wtimer <= 0:
            ws = 0
            wtimer = pick_random(900, 1300)
    elif ws == 3:
        wspd = 3.8
        wtimer -= 1
        btimer -= 1
        if btimer <= 0:
            btimer = 10
            bfs_from_player()
        if wtimer <= 0:
            ws = 0
            wtimer = pick_random(900, 1300)
    elif ws == 4:
        wtimer -= 1
        if wtimer <= 0:
            ws = 0
            wtimer = pick_random(900, 1300)
    elif ws == 5:
        wspd = 3.2
        if bfs_id != meat_bfs:
            bfs_from(meat_i)
            meat_bfs = bfs_id
        if abs(wx - meat_x) < 22 and abs(wy - meat_y) < 22:
            ws = 6
            wtimer = 150
            start_sound("chomp")
            say_msg("HE TEARS INTO THE MEAT...")
    elif ws == 6:
        wtimer -= 1
        if wtimer % 40 == 0:
            start_sound("chomp")
        if wtimer <= 0:
            meat_on = 0
            ws = 7
            wtimer = 90
            say_msg("HE LOOKS... SLEEPY")
    elif ws == 7:
        wtimer -= 1
        if wtimer <= 0:
            ws = 1
            wtimer = 1800
            noise = 0
            start_sound("snore")
            say_msg("HE'S OUT COLD. SNEAK UP WITH THE DAGGER")
    if meat_on == 1 and ws != 5 and ws != 6 and ws != 7 and ws != 1:
        if abs(wx - meat_x) + abs(wy - meat_y) < 520:
            ws = 5
            meat_bfs = -1
            start_sound("wolf_growl")
            say_msg("HE SMELLS THE MEAT!")
    if wspd > 0:
        tcx = wtx * 32 + 16
        tcy = wty * 32 + 16
        ddx = tcx - wx
        ddy = tcy - wy
        dd = math.sqrt(ddx * ddx + ddy * ddy)
        if dd <= wspd:
            wx = tcx
            wy = tcy
            wi3 = wty * W + wtx
            if seen[wi3] == bfs_id:
                bestd = dist[wi3]
                nbi = wi3
                step_check(wi3 + 1)
                step_check(wi3 - 1)
                step_check(wi3 + W)
                step_check(wi3 - W)
                wtx = nbi % W
                wty = math.floor(nbi / W)
        else:
            wx += ddx / dd * wspd
            wy += ddy / dd * wspd
            if abs(ddx) > abs(ddy):
                if ddx > 0:
                    wdir = 1
                else:
                    wdir = 3
            elif ddy > 0:
                wdir = 2
            else:
                wdir = 0
    if ws != 1 and ws != 4 and ws < 5 and hurt == 0:
        if abs(wx - px) < 20 and abs(wy - (py + 4)) < 22:
            if cheat_oneshot == 1:
                hp = 0
            else:
                hp += 0 - (20 + diff * 4)
            dcause = "MAULED BY THE WEREWOLF"
            hurt = 90
            start_sound("wolf_growl")
            say_msg("THE WEREWOLF MAULS YOU!")
            ws = 4
            wtimer = 170
            bfs_from_player()
            wk = 0
            for _ in range(400):
                lr = pick_random(0, W * H - 1)
                if seen[lr] == bfs_id and dist[lr] >= 4 and dist[lr] <= 6:
                    wtx = lr % W
                    wty = math.floor(lr / W)
                wk += 1
            wx = wtx * 32 + 16
            wy = wty * 32 + 16
