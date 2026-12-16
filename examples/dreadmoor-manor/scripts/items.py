# pyrite: sprite=Game
# Picking things up, using them, and opening doors and furniture.
import math

@no_refresh
def say_msg(t):
    global msg, msgt
    msg = t
    msgt = 110

@no_refresh
def find_item(fit):
    global fslot, f1
    fslot = -1
    f1 = 0
    for _ in range(8):
        if bag[f1] == fit:
            fslot = f1
        f1 += 1

@no_refresh
def give(git):
    global gave, f3
    gave = 0
    f3 = 0
    for _ in range(8):
        if gave == 0:
            if bag[f3] == 0:
                bag[f3] = git
                gave = 1
        f3 += 1
    if gave == 1:
        say_msg(join("FOUND ", iname[git]))
        start_sound("pickup")
    else:
        say_msg("YOUR BACKPACK IS FULL (X TO DROP)")
        start_sound("locked")

# Rewards from safes, vaults and machines: if the bag is full they land on the floor
@no_refresh
def give_drop(git):
    ground_drop(git)
    if gd == -1:
        give(git)
    start_sound("pickup")

@no_refresh
def ground_drop(git):
    global gbase, gd, gbest, gr2, gr1, gc2, gsc, gy, gx, gc, gy2, gx2
    gbase = math.floor((py + 6) / 32) * W + math.floor(px / 32)
    gd = -1
    if dbase >= 0:
        gbest = 999
        gr2 = 0
        for _ in range(5):
            gr1 = 0
            for _ in range(5):
                gc2 = dbase + (gr2 - 2) * W + gr1 - 2
                if gc2 > 0 and gc2 < W * H:
                    if obj[gc2] == 0 and loot[gc2] == 0 and wmap[gc2] == 1:
                        gsc = abs(gc2 % W - gbase % W) + abs(math.floor(gc2 / W) - math.floor(gbase / W)) + (abs(gr2 - 2) + abs(gr1 - 2)) * 3
                        if gsc < gbest:
                            gbest = gsc
                            gd = gc2
                gr1 += 1
            gr2 += 1
        if gd >= 0:
            loot[gd] = git
            return
    if obj[gbase] == 0 and loot[gbase] == 0 and wmap[gbase] == 1:
        gd = gbase
    gy = 0
    for _ in range(3):
        gx = 0
        for _ in range(3):
            if gd == -1:
                gc = gbase + (gy - 1) * W + gx - 1
                if obj[gc] == 0 and loot[gc] == 0 and wmap[gc] == 1:
                    gd = gc
            gx += 1
        gy += 1
    if gd == -1:
        gy2 = 0
        for _ in range(5):
            gx2 = 0
            for _ in range(5):
                if gd == -1:
                    gc = gbase + (gy2 - 2) * W + gx2 - 2
                    if obj[gc] == 0 and loot[gc] == 0 and wmap[gc] == 1:
                        gd = gc
                gx2 += 1
            gy2 += 1
    if gd >= 0:
        loot[gd] = git

@no_refresh
def interact():
    global dbase, ptx, pty, ftx, fty, done, boss_now, sheep_on, sheep_t
    dbase = -1
    return_held()
    ptx = math.floor(px / 32)
    pty = math.floor((py + 6) / 32)
    ftx = ptx
    fty = pty
    if pdir == 0:
        fty = pty - 1
    elif pdir == 1:
        ftx = ptx + 1
    elif pdir == 2:
        fty = pty + 1
    else:
        ftx = ptx - 1
    done = 0
    if act == 2 and wdead == 0:
        if abs(wx - px) < 130 and abs(wy - (py + 4)) < 130 and ws == 1:
            done = 1
            find_item(15)
            if fslot >= 0:
                boss_now = 2
            else:
                say_msg("YOU NEED THE SILVER DAGGER")
        elif abs(wx - px) < 48 and abs(wy - (py + 4)) < 48:
            done = 1
            say_msg("HE'S AWAKE! GET HIM TO SLEEP FIRST")
    if act == 2 and done == 0:
        if sheep_on == 0 and abs(sheep_x - px) < 44 and abs(sheep_y - (py + 6)) < 44:
            done = 1
            sheep_on = 1
            start_sound("baa")
            say_msg("YOU LOOP A LEAD AROUND THE SHEEP")
        elif abs(grind_i % W * 32 + 16 - px) < 50 and abs(math.floor(grind_i / W) * 32 + 16 - (py + 6)) < 50:
            done = 1
            if sheep_on == 1:
                sheep_on = 2
                sheep_t = 420
                start_sound("grinder")
                grinder_scene()
                dbase = grind_i
                give_drop(17)
                dbase = -1
                say_msg("THE MACHINE SPITS OUT RAW MEAT")
            else:
                find_item(17)
                if fslot >= 0:
                    say_msg("DROP THE MEAT NEAR HIM (R)")
                else:
                    say_msg("A GRINDER. BRING IT SOMETHING...")
    try_tile(ftx, fty)
    try_tile(ptx, pty)
    try_tile(ptx, pty - 1)
    try_tile(ptx + 1, pty)
    try_tile(ptx, pty + 1)
    try_tile(ptx - 1, pty)
    if done == 0:
        say_msg("NOTHING TO SEARCH HERE")

@no_refresh
def try_tile(tx, ty):
    global ti, dbase, to, tl, tt, done, go_act2, playing, won, vis_dirty, srl, charge, keypad_now, boss_now
    if done == 0:
        ti = ty * W + tx
        dbase = ti
        to = obj[ti]
        tl = loot[ti]
        tt = tiles[ti]
        if tt == 26:
            done = 1
            if vdead == 0:
                start_sound("seal_hum")
                say_msg("A RED POWER HOLDS THE DOOR SHUT")
            else:
                start_sound("door_creak")
                tiles[ti] = 31
                go_act2 = 1
        elif tt == 30:
            done = 1
            find_item(16)
            if fslot >= 0:
                start_sound("unlock")
                playing = 0
                won = 1
            else:
                start_sound("locked")
                say_msg("THE GATE IS LOCKED. HE HAS THE KEY")
        elif tt == 14:
            done = 1
            tiles[ti] = 25
            wmap[ti] = 1
            vis_dirty = 1
            if mapped[ti] == 3:
                mapped[ti] = 2
            start_sound("door_creak")
            say_msg("THE WALL SWINGS INWARD... A HIDDEN ROOM!")
            make_noise(10)
        elif to == 73:
            done = 1
            if tl == -1:
                say_msg("THE STRONGBOX IS EMPTY")
            else:
                loot[ti] = -1
                start_sound("unlock")
                srl = pick_random(1, 100)
                if srl <= 20:
                    give_drop(18)
                    say_msg("A SAINT'S RELIC! IT GLOWS WARMLY")
                elif srl <= 60:
                    give_drop(4)
                    say_msg("THE STRONGBOX HELD A MEDKIT")
                else:
                    give_drop(3)
                    give_drop(5)
                    say_msg("BANDAGES AND FOOD, LONG FORGOTTEN")
        elif act == 1 and mimic[ti] == 1:
            done = 1
            mimic_bite(ti)
        elif to == 74:
            done = 1
            jr_unlock(5)
            if rugt[ti] == 1:
                rugt[ti] = 0
                obj[ti] = 76
                wmap[ti] = 0
                start_sound("door_creak")
                say_msg("A PIT UNDER THE RUG! GOOD THING YOU CHECKED")
            else:
                obj[ti] = 75
                if pick_random(1, 100) <= 15:
                    give_drop(5 + pick_random(0, 1))
                    say_msg("SOMETHING WAS UNDER THE RUG")
                else:
                    say_msg("JUST AN OLD RUG")
        elif to == 75:
            done = 1
            say_msg("YOU ALREADY CHECKED UNDER THIS RUG")
        elif to == 76:
            done = 1
            say_msg("A DEEP, DARK PIT")
        elif tt == 27:
            done = 1
            open_door(ti, 7, "THE STUDY IS LOCKED. FIND ITS KEY", "THE STUDY DOOR UNLOCKS")
        elif tt == 28:
            done = 1
            open_door(ti, 9, "A GOLD-TRIMMED DOOR. IT'S LOCKED", "THE GOLD DOOR SWINGS OPEN")
        elif tt == 29:
            done = 1
            open_door(ti, 12, "BLACK IRON. HIS CHAMBER, SURELY", "HIS CHAMBER DOOR GROANS OPEN...")
        elif to == 48:
            done = 1
            find_item(1)
            if fslot >= 0:
                charge = 100
                start_sound("unlock")
                say_msg("FLASHLIGHT FULLY CHARGED")
            else:
                say_msg("AN OUTLET. NOTHING TO CHARGE")
        elif to == 59:
            done = 1
            if tl == -1:
                say_msg("THE HEAVY SAFE IS EMPTY")
            else:
                keypad_now = 1
        elif to == 60:
            done = 1
            find_item(10)
            if tl == -1:
                say_msg("THE VAULT IS EMPTY")
            elif fslot >= 0:
                bag[fslot] = 0
                loot[ti] = -1
                start_sound("unlock")
                give_drop(15)
                give_drop(12)
                say_msg("A DAGGER AND A BLACK KEY FALL OUT")
            else:
                start_sound("locked")
                say_msg("A STEEL VAULT. IT NEEDS A VAULT KEY")
        elif to == 62:
            done = 1
            find_item(15)
            if fslot >= 0:
                boss_now = 1
            else:
                say_msg("HE SLEEPS... YOU NEED SILVER")
        elif to == 63:
            done = 1
            if vdead == 1:
                say_msg("ONLY ASH REMAINS")
            else:
                say_msg("EMPTY. HE IS OUT HUNTING YOU")
        elif to > 0:
            if cont[to - 1] == 1:
                done = 1
                find_item(2)
                if tl == -1:
                    say_msg("ALREADY SEARCHED")
                elif to == 42 and fslot == -1:
                    start_sound("locked")
                    say_msg("A LOCKED SAFE. YOU NEED A CROWBAR")
                elif to == 42:
                    loot[ti] = -1
                    start_sound("unlock")
                    give_drop(11)
                    give_drop(8)
                    say_msg("HOLY WATER AND A NOTE FALL OUT")
                elif tl == 0:
                    start_sound("search")
                    say_msg("NOTHING USEFUL")
                    loot[ti] = -1
                else:
                    ground_drop(tl)
                    if gd >= 0:
                        loot[ti] = -1
                        start_sound("search")
                        say_msg(join(join("FOUND ", iname[tl]), "! IT FELL OUT"))
                    else:
                        give(tl)
                        if gave == 1:
                            loot[ti] = -1
        elif tl > 0:
            done = 1
            give(tl)
            if gave == 1:
                loot[ti] = 0

@no_refresh
def mimic_bite(mti):
    global dbase, hurt, hp, dcause, mst, ms1
    dbase = mti
    jr_unlock(3)
    if bag[sel] == 2:
        mimic[mti] = 0
        loot[mti] = -1
        start_sound("fight_hit")
        ground_drop(3 + pick_random(0, 1) * 2)
        say_msg("YOU JAM THE CROWBAR IN. THE MIMIC DIES")
    else:
        start_sound("bite")
        make_noise(10)
        hurt = 40
        if cheat_inv == 0:
            hp += 0 - (15 + nightn * 3)
        dcause = "EATEN BY A MIMIC"
        mst = -1
        ms1 = 0
        for _ in range(8):
            if bag[ms1] == 3 or bag[ms1] == 4 or bag[ms1] == 5 or bag[ms1] == 6 or bag[ms1] == 14:
                mst = ms1
            ms1 += 1
        if mst >= 0:
            say_msg(join("IT BITES! IT SWALLOWED YOUR ", iname[bag[mst]]))
            bag[mst] = 0
        else:
            say_msg("THE FURNITURE BITES YOU!")

@no_refresh
def open_door(oi, okey, lockmsg, openmsg):
    global vis_dirty
    vis_dirty = 1
    make_noise(10)
    if mapped[oi] == 3:
        mapped[oi] = 2
    find_item(okey)
    if fslot >= 0:
        bag[fslot] = 0
        tiles[oi] = 25
        wmap[oi] = 1
        start_sound("unlock")
        say_msg(openmsg)
    else:
        start_sound("locked")
        say_msg(lockmsg)

@no_refresh
def toggle_light():
    global light
    find_item(1)
    if fslot == -1:
        say_msg("YOU DON'T HAVE A FLASHLIGHT")
    elif light == 1:
        light = 0
        start_sound("light_click")
    elif charge <= 0:
        say_msg("THE BATTERY IS DEAD")
    else:
        light = 1
        start_sound("light_click")

@no_refresh
def use_item():
    global it, hp, hunger, charge, garlic, garlic_night, maxhp
    it = bag[sel]
    if it == 0:
        say_msg("THAT SLOT IS EMPTY")
    elif it == 1:
        toggle_light()
    elif it == 2:
        say_msg("PRESS E ON A LOCKED SAFE")
    elif it == 3:
        if hp >= maxhp:
            say_msg("YOU ARE NOT HURT")
        else:
            hp += 25
            if hp > maxhp:
                hp = maxhp
            bag[sel] = 0
            start_sound("heal")
            say_msg("YOU WRAP YOUR WOUNDS")
    elif it == 4:
        if hp >= maxhp:
            say_msg("YOU ARE NOT HURT")
        else:
            hp += 60
            if hp > maxhp:
                hp = maxhp
            bag[sel] = 0
            start_sound("heal")
            say_msg("PATCHED UP. THE BITE SCARS REMAIN")
    elif it == 5:
        hunger += 45
        if hunger > 100:
            hunger = 100
        bag[sel] = 0
        start_sound("eat")
        say_msg("YOU EAT. NOT BAD.")
    elif it == 6:
        find_item(1)
        if fslot == -1:
            say_msg("NOTHING TO PUT THIS IN")
        else:
            charge += 50
            if charge > 100:
                charge = 100
            bag[sel] = 0
            start_sound("light_click")
            say_msg("FLASHLIGHT RECHARGED")
    elif it == 14:
        garlic = 1
        garlic_night = night_now
        bag[sel] = 0
        start_sound("eat")
        say_msg("YOU REEK OF GARLIC. HE WON'T LIKE IT")
    elif it == 8:
        say_msg(join("THE NOTE READS: ", code))
    elif it == 13:
        say_msg(join(join("IT REPELS HIM. ", cross_uses), " USES LEFT"))
    elif it == 11:
        say_msg("IT WILL HELP YOU WIN A FIGHT")
    elif it == 15:
        say_msg("USE IT ON HIM WHILE HE SLEEPS (E)")
    elif it == 17:
        drop_meat()
    elif it == 18:
        maxhp = 100
        hp = 100
        bag[sel] = 0
        start_sound("heal")
        say_msg("HOLY LIGHT. YOUR SCARS FADE AWAY")
    else:
        say_msg("A KEY. PRESS E ON ITS DOOR")

@no_refresh
def drop_item():
    global dbase, it, light
    dbase = -1
    it = bag[sel]
    if it == 0:
        say_msg("THAT SLOT IS EMPTY")
    elif it == 17 and act == 2:
        drop_meat()
    else:
        ground_drop(it)
        if gd >= 0:
            bag[sel] = 0
            if it == 1:
                find_item(1)
                if fslot == -1:
                    light = 0
            if it >= 7 and it != 11 and it != 14 and it != 17:
                say_msg("DROPPED. YOU MIGHT NEED THAT...")
            else:
                say_msg(join("DROPPED ", iname[it]))
        else:
            say_msg("NO ROOM TO DROP IT HERE")

@no_refresh
def drop_meat():
    global meat_on, meat_x, meat_y, meat_i
    if act != 2:
        say_msg("KEEP IT FOR THE COURTYARD")
    elif meat_on == 1:
        say_msg("THERE'S ALREADY MEAT ON THE GROUND")
    else:
        bag[sel] = 0
        meat_on = 1
        meat_x = px
        meat_y = py + 8
        meat_i = math.floor((py + 8) / 32) * W + math.floor(px / 32)
        start_sound("chomp")
        say_msg("YOU DROP THE RAW MEAT")

@no_refresh
def facing(fx, fy):
    global fdx2, fdy2, fdd2, face_ok
    fdx2 = fx - px
    fdy2 = fy - (py + 4)
    fdd2 = math.sqrt(fdx2 * fdx2 + fdy2 * fdy2)
    face_ok = 0
    if fdd2 > 0:
        if (fdx2 * ldx[ldir] + fdy2 * ldy[ldir]) / fdd2 > 0.8:
            face_ok = 1
