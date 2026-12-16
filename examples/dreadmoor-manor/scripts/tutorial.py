# pyrite: sprite=Game
# A small manor that teaches the game.
import math

def build_tutorial():
    global W, H, t1, t2, trow, t3, tc, ti2, idx_studydoor, px, py, bx, by, btx, bty, tut_dresser, idx_bigsafe, t4, t5, map_w, map_h, mbx0, mby0, mbx1, mby1, vis_dirty, sketch, sk_prev, sk_need, code, act, cur_room, chamber_room, night_now, dk, in_chamber, vdead, bmode, bt, nightn, diff, garlic, hp, maxhp, hunger, charge, light, t6, sel, pdir, ldir
    W = 85
    H = 56
    tmap.clear()
    tmap.append("                           ")
    tmap.append(" ######################### ")
    tmap.append(" #........#.......#......# ")
    tmap.append(" #..r.....#..k....#..n...# ")
    tmap.append(" #...P....d.......S......# ")
    tmap.append(" #........#.......#...B..# ")
    tmap.append(" #........#.......#......# ")
    tmap.append(" ####d#################### ")
    tmap.append("    #,#                    ")
    tmap.append(" ####d######               ")
    tmap.append(" #.........#               ")
    tmap.append(" #.........#               ")
    tmap.append(" #....V....#               ")
    tmap.append(" #.........#               ")
    tmap.append(" ###########               ")
    tiles.clear()
    obj.clear()
    loot.clear()
    seen.clear()
    dist.clear()
    wmap.clear()
    vis.clear()
    mapped.clear()
    roomid.clear()
    t1 = 0
    for _ in range(W * H):
        tiles.append(1)
        obj.append(0)
        loot.append(0)
        seen.append(0)
        dist.append(0)
        wmap.append(0)
        vis.append(0)
        mapped.append(0)
        roomid.append(-1)
        t1 += 1
    t2 = 0
    for _ in range(len(tmap)):
        trow = tmap[t2]
        t3 = 0
        for _ in range(len(trow)):
            tc = letter_of(t3 + 1, trow)
            ti2 = t2 * W + t3
            if tc == "." or tc == "P" or tc == "V" or tc == "r" or tc == "k" or tc == "n" or tc == "B":
                tiles[ti2] = 15
            elif tc == ",":
                tiles[ti2] = 15 + 1
            elif tc == "d":
                tiles[ti2] = 25
            elif tc == "S":
                tiles[ti2] = 27
                idx_studydoor = ti2
            elif tc == "#":
                tiles[ti2] = 2
            if tc == "P":
                px = t3 * 32 + 16
                py = t2 * 32 + 10
            elif tc == "V":
                bx = t3 * 32 + 16
                by = t2 * 32 + 16
                btx = t3
                bty = t2
            elif tc == "r":
                obj[ti2] = 38
                loot[ti2] = 5
                tut_dresser = ti2
            elif tc == "k":
                obj[ti2] = 41
                loot[ti2] = 7
            elif tc == "n":
                obj[ti2] = 41
                loot[ti2] = 8
            elif tc == "B":
                obj[ti2] = 59
                idx_bigsafe = ti2
            t3 += 1
        t2 += 1
    t4 = W
    for _ in range(W * 16 - W):
        if tiles[t4] == 2 and tiles[t4 + W] >= 15 and tiles[t4 + W] <= 24:
            tiles[t4] = 4 + 2
        t4 += 1
    t5 = 0
    for _ in range(W * H):
        walkable(t5)
        wmap[t5] = wok
        t5 += 1
    mk_x.clear()
    mk_y.clear()
    mk_t.clear()
    map_w = 27
    map_h = 16
    mbx0 = 9999
    mby0 = 9999
    mbx1 = -1
    mby1 = -1
    rlab.clear()
    vents.clear()
    lamps.clear()
    vis_dirty = 1
    sketch = 0
    sk_prev = -2
    sk_need = 0
    code = 1000 + pick_random(0, 8999)
    act = 3
    cur_room = -1
    chamber_room = -99
    night_now = 1
    dk = 0.8
    in_chamber = 0
    vdead = 0
    bmode = 0
    bt = 0
    nightn = 1
    diff = 0
    garlic = 0
    hp = 100
    maxhp = 100
    hunger = 35
    charge = 100
    light = 0
    t6 = 0
    for _ in range(8):
        bag[t6] = 0
        t6 += 1
    bag[0] = 1
    sel = 0
    pdir = 2
    ldir = 4

def tutorial():
    global tut_on, playing, won, tstep, tmoved, tmapped, tdone, lpx, lpy, keypad_now, map_now, fight_now, bx, act
    build_tutorial()
    tut_on = 1
    playing = 1
    won = 0
    tstep = 0
    tmoved = 0
    tmapped = 0
    tdone = 0
    lpx = px
    lpy = py
    broadcast("ambience")
    start_sound("night_bell")
    say_msg("WELCOME TO THE TUTORIAL (ABOUT 3 MINUTES)")
    while tdone == 0:
        controls()
        tut_update()
        if keypad_now == 1:
            keypad_now = 0
            keypad()
        if map_now == 1:
            map_now = 0
            map_screen()
            tmapped = 1
        fight_now = 0
        if tstep == 10 and abs(bx - px) < 22 and abs(by - (py + 4)) < 24:
            fight()
            bx = -999
            tstep = 11
        if tstep == 11:
            tut_drill()
            tstep = 12
            wait_until(not key_pressed("space") and not mouse_down())
        if tdone == 0:
            render()
    playing = 0
    tut_on = 0
    act = 1
    stop_all_sounds()

@no_refresh
def tut_update():
    global msgt, hurt, charge, tmoved, lpx, lpy, tut1, tut2, bdx3, bdy3, bdd3, bx, by, banim, bdir, tdone
    if msgt > 0:
        msgt -= 1
    if hurt > 0:
        hurt -= 1
    charge = 100
    update_sketch()
    tmoved += abs(px - lpx) + abs(py - lpy)
    lpx = px
    lpy = py
    if tstep == 0:
        tut1 = "WALK AROUND WITH WASD"
        tut2 = "(OR THE JOYSTICK ON MOBILE)"
        if tmoved > 160:
            tut_next()
    elif tstep == 1:
        tut1 = "PRESS F FOR THE FLASHLIGHT"
        tut2 = "THE MOUSE AIMS IT"
        if light == 1:
            tut_next()
    elif tstep == 2:
        tut1 = "WALK UP TO THE DRESSER"
        tut2 = "AND PRESS E TO SEARCH IT"
        if loot[tut_dresser] == -1:
            tut_next()
    elif tstep == 3:
        tut1 = "IT FELL ON THE FLOOR!"
        tut2 = "CLICK IT, OR STAND ON IT + E"
        find_item(5)
        if fslot >= 0:
            tut_next()
    elif tstep == 4:
        tut1 = "THE ORANGE BAR IS HUNGER."
        tut2 = "CLICK THE FOOD SLOT, PRESS R"
        if hunger > 60:
            tut_next()
    elif tstep == 5:
        tut1 = "STAND STILL A MOMENT..."
        tut2 = "THE MAP BAR (TOP RIGHT) FILLS"
        if mapped[math.floor((py + 4) / 32) * W + math.floor(px / 32)] >= 2:
            tut_next()
    elif tstep == 6:
        tut1 = "PRESS M FOR YOUR MAP. TAP A"
        tut2 = "WORD + THE MAP. M TO CLOSE"
        if tmapped == 1:
            tut_next()
    elif tstep == 7:
        tut1 = "NEXT ROOM: SEARCH THE DESK"
        tut2 = "FOR A KEY. THEN E THE RED DOOR"
        if tiles[idx_studydoor] == 25:
            tut_next()
    elif tstep == 8:
        tut1 = "FIND THE NOTE, READ IT (R)"
        tut2 = "THEN E THE SAFE. TYPE THE CODE"
        if loot[idx_bigsafe] == -1:
            tut_next()
    elif tstep == 9:
        tut1 = "NOW THE HARD PART..."
        tut2 = "GO DOWN TO THE TRAINING HALL"
        if py > 9 * 32:
            tut_next()
            start_sound("vampire_hiss")
    elif tstep == 10:
        tut1 = "HE'S COMING FOR YOU!"
        tut2 = "LET HIM CATCH YOU. FIGHT BACK!"
        bdx3 = px - bx
        bdy3 = py + 4 - by
        bdd3 = math.sqrt(bdx3 * bdx3 + bdy3 * bdy3)
        if bdd3 > 1:
            bx += bdx3 / bdd3 * 1.4
            by += bdy3 / bdd3 * 1.4
        banim += 1
        if abs(bdx3) > abs(bdy3):
            if bdx3 > 0:
                bdir = 1
            else:
                bdir = 3
        elif bdy3 > 0:
            bdir = 2
        else:
            bdir = 0
    elif tstep == 12:
        tut1 = "THAT'S IT! NIGHTS ARE DEADLY"
        tut2 = "BITES SCAR. SPACE TO FINISH"
        if key_pressed("space") or mouse_down() and abs(mouse_y()) < 100:
            tdone = 1

@no_refresh
def tut_next():
    global tstep
    tstep += 1
    start_sound("unlock")

def tut_drill():
    global fbg, wpn, fr, showbar, e_idle, e_lunge, e_recoil, td1, ftext, td2
    fbg = 171
    wpn = 0
    fr = 0
    showbar = 0
    e_idle = 175
    e_lunge = 176
    e_recoil = 177
    get_ready("DRILL: READ AND REACT", "SOME ARE DODGES, SOME ARE ORDERS")
    td1 = 0
    for _ in range(4):
        swipe_round(100, 0)
        td1 += 1
    get_ready("DRILL: BREAK FREE", "SHAKE THE MOUSE OR MASH SPACE")
    shake_round("SHAKE HIM OFF!", 0.6)
    get_ready("DRILL: STRIKE", "CLICK WHEN THE ARROW HITS GREEN")
    timing_round(70, 4, "STRIKE ON GREEN!", 175)
    if res == 1:
        start_sound("fight_hit")
    ftext = "WELL DONE!"
    td2 = 0
    for _ in range(40):
        fr += 1
        fight_frame(173, 177, 30, 30, 0, 177)
        td2 += 1
