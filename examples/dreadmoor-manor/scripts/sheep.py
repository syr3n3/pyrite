# pyrite: sprite=Game
# The sheep, the grinder, and the arrow to the next goal.
import math

@no_refresh
def update_sheep():
    global sdx2, sdy2, sdd, smv, sheep_x, sheep_y, sheep_t, sheep_on
    if sheep_on == 1:
        sdx2 = px - sheep_x
        sdy2 = py + 6 - sheep_y
        sdd = math.sqrt(sdx2 * sdx2 + sdy2 * sdy2)
        if sdd > 30:
            smv = sdd - 30
            if smv > 3.2:
                smv = 3.2
            sheep_x += sdx2 / sdd * smv
            sheep_y += sdy2 / sdd * smv
        if sdd > 160:
            sheep_x = px - sdx2 / sdd * 30
            sheep_y = py + 6 - sdy2 / sdd * 30
        if pick_random(1, 500) == 1:
            start_sound("baa")
    elif sheep_on == 2:
        sheep_t -= 1
        if sheep_t <= 0:
            sheep_on = 0
            sheep_x = sheep_hx
            sheep_y = sheep_hy
    elif pick_random(1, 900) == 1 and abs(sheep_x - px) + abs(sheep_y - py) < 400:
        start_sound("baa")

def grinder_scene():
    global cutscene, gs1, csf, camshake
    cutscene = 1
    gs1 = 0
    for _ in range(60):
        csf += 1
        camshake = 2
        cs_render("THE MACHINE WHIRS...")
        gs1 += 1
    camshake = 0
    cutscene = 0

@no_refresh
def objective():
    global tgt, tname, have_crow, have_sk, have_vk
    tgt = -1
    tname = ""
    if act == 1:
        find_item(2)
        have_crow = fslot
        find_item(7)
        have_sk = fslot
        find_item(10)
        have_vk = fslot
        if vdead == 1:
            tgt = exit_idx
            tname = "THE FRONT DOOR"
        elif loot[idx_vault] != -1:
            if tiles[idx_golddoor] == 28:
                if loot[idx_bigsafe] != -1:
                    if loot[idx_studysafe] != -1:
                        if tiles[idx_studydoor] == 27 and have_sk == -1:
                            tgt = idx_studykey
                            tname = "THE STUDY KEY"
                        elif have_crow == -1:
                            tgt = idx_crowbar
                            tname = "A CROWBAR"
                        elif tiles[idx_studydoor] == 27:
                            tgt = idx_studydoor
                            tname = "THE STUDY"
                        else:
                            tgt = idx_studysafe
                            tname = "THE STUDY SAFE"
                    else:
                        tgt = idx_bigsafe
                        tname = "THE HEAVY SAFE"
                else:
                    tgt = idx_golddoor
                    tname = "THE GOLD DOOR"
            elif have_vk == -1:
                tgt = idx_vaultkey
                tname = "THE VAULT KEY"
            else:
                tgt = idx_vault
                tname = "THE VAULT"
        elif tiles[idx_chamberdoor] == 29:
            tgt = idx_chamberdoor
            tname = "HIS CHAMBER"
        else:
            tgt = idx_coffin
            tname = "THE COFFIN"
    else:
        find_item(17)
        if wdead == 0 and ws == 1:
            tgt = wty * W + wtx
            tname = "SNEAK UP ON HIM"
        elif wdead == 0 and fslot >= 0:
            tgt = wty * W + wtx
            tname = "DROP THE MEAT NEAR HIM"
        elif wdead == 0 and meat_on == 1:
            tgt = meat_i
            tname = "LURE HIM TO THE MEAT"
        elif wdead == 0 and sheep_on == 1:
            tgt = grind_i
            tname = "THE GRINDER"
        elif wdead == 0:
            tgt = math.floor(sheep_y / 32) * W + math.floor(sheep_x / 32)
            tname = "THE SHEEP PEN"
        else:
            find_item(16)
            if fslot == -1:
                tgt = wty * W + wtx
                tname = "THE GATE KEY"
            else:
                tgt = exit_idx
                tname = "THE GATE"

@no_refresh
def draw_waypoint():
    global adx, ady, aang
    objective()
    if tgt >= 0:
        adx = tgt % W * 32 + 16 - px
        ady = py - (math.floor(tgt / W) * 32 + 16)
        if ady == 0:
            ady = 0.01
        aang = math.atan(adx / ady)
        if ady < 0:
            aang += 180
        go_to_xy(math.sin(aang) * 120, math.cos(aang) * 120 - 4)
        point_in_direction(aang)
        switch_costume_to("wp_arrow")
        stamp()
        point_in_direction(90)
        draw_text(join("GOAL: ", tname), 0 - (len(tname) + 6) * 6 + 6, 128)
