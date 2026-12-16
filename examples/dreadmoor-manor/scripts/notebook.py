# pyrite: sprite=Game
# What the player has seen, for the map they draw as they go.
import math

@no_refresh
def map_commit(mci):
    global mct, mcx, mcy, mbx0, mbx1, mby0, mby1
    mct = tiles[mci]
    if mct < 15 or mct >= 26 and mct <= 30 or obj[mci] == 65:
        mapped[mci] = 3
    else:
        mapped[mci] = 2
    mcx = mci % W
    mcy = math.floor(mci / W)
    if mcx < mbx0:
        mbx0 = mcx
    if mcx > mbx1:
        mbx1 = mcx
    if mcy < mby0:
        mby0 = mcy
    if mcy > mby1:
        mby1 = mcy

@no_refresh
def update_sketch():
    global skarea, sk_prev, sketch, skcap, sk1, sk_need, sky, skx, sky2, skx2
    skarea = -1
    if act == 1:
        skarea = cur_room
    if skarea != sk_prev:
        sk_prev = skarea
        sketch = 0
    skcap = 45
    if skarea >= 0:
        skcap = 240
        if rlab[skarea] == 1:
            skcap = 90
    if sketch < skcap and (sk_need == 1 or skcap == 240):
        sketch += 1
    sk1 = 90
    if skarea < 0:
        sk1 = 45
    if sketch >= sk1 and sk_need == 1:
        sk_need = 0
        if skarea >= 0:
            sky = roy[skarea] - 1
            for _ in range(roy[skarea] + rhh[skarea] + 1 - (roy[skarea] - 1)):
                skx = rox[skarea] - 1
                for _ in range(rox[skarea] + rww[skarea] + 1 - (rox[skarea] - 1)):
                    if mapped[sky * W + skx] == 1:
                        map_commit(sky * W + skx)
                    skx += 1
                sky += 1
        else:
            sky2 = vly
            for _ in range(vhy + 1 - vly):
                skx2 = vlx
                for _ in range(vhx + 1 - vlx):
                    if mapped[sky2 * W + skx2] == 1:
                        map_commit(sky2 * W + skx2)
                    skx2 += 1
                sky2 += 1
        start_sound("search")
        say_msg("YOU SKETCH IT ONTO YOUR MAP")
    if skarea >= 0 and sketch >= 240 and rlab[skarea] == 0:
        rlab[skarea] = 1
        sketch = 90
        start_sound("search")
        say_msg(join(join("YOU NOTE DOWN THE ", rlabel[rtype[skarea]]), " ON YOUR MAP"))
