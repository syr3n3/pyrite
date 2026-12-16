# pyrite: sprite=Game
# Which tiles the player can see from where they stand.
import math

# A tile is visible if a straight line from you to it isn't blocked by a wall,
# A locked door or a hedge. Walls touching a visible floor are visible too.
@no_refresh
def compute_vis():
    global vis_dirty, vis_id, vptx, vpty, pcx, pcy, vlx, vhx, vly, vhy, xy1, xx1, sk_need, vy, vx, vi, vt, vdx, vdy, vn, vok, vk, si, st, vy2, vx2, vi2, vnb, vny, vnx
    vis_dirty = 0
    vis_id += 1
    vptx = math.floor(px / 32)
    vpty = math.floor((py + 4) / 32)
    pcx = px / 32
    pcy = (py + 4) / 32
    vlx = vptx - 9
    vhx = vptx + 9
    vly = vpty - 7
    vhy = vpty + 7
    if vlx < 0:
        vlx = 0
    if vly < 0:
        vly = 0
    if vhx > W - 2:
        vhx = W - 2
    if vhy > H - 2:
        vhy = H - 2
    if cheat_xray == 1:
        xy1 = vly
        for _ in range(vhy + 1 - vly):
            xx1 = vlx
            for _ in range(vhx + 1 - vlx):
                vis[xy1 * W + xx1] = vis_id
                if mapped[xy1 * W + xx1] == 0:
                    mapped[xy1 * W + xx1] = 1
                    sk_need = 1
                xx1 += 1
            xy1 += 1
        return
    vy = vly
    for _ in range(vhy + 1 - vly):
        vx = vlx
        for _ in range(vhx + 1 - vlx):
            vi = vy * W + vx
            vt = tiles[vi]
            if not (vt < 15 or vt >= 26 and vt <= 30 or obj[vi] == 65):
                vdx = vx + 0.5 - pcx
                vdy = vy + 0.5 - pcy
                vn = abs(vdx)
                if abs(vdy) > vn:
                    vn = abs(vdy)
                vn = math.floor(vn * 2.5 / 1) + 1
                vok = 1
                vk = 1
                while vk < vn and vok == 1:
                    si = math.floor((pcy + vdy * vk / vn) / 1) * W + math.floor((pcx + vdx * vk / vn) / 1)
                    st = tiles[si]
                    if st < 15 or st >= 26 and st <= 30 or obj[si] == 65:
                        vok = 0
                    vk += 1
                if vok == 1:
                    vis[vi] = vis_id
                    if mapped[vi] == 0:
                        mapped[vi] = 1
                        sk_need = 1
            vx += 1
        vy += 1
    vy2 = vly
    for _ in range(vhy + 1 - vly):
        vx2 = vlx
        for _ in range(vhx + 1 - vlx):
            vi2 = vy2 * W + vx2
            if vis[vi2] != vis_id:
                vnb = 0
                vny = 0
                for _ in range(3):
                    vnx = 0
                    for _ in range(3):
                        if vis[vi2 + (vny - 1) * W + vnx - 1] == vis_id:
                            vnb = 1
                        vnx += 1
                    vny += 1
                if vnb == 1:
                    vis[vi2] = vis_id + 0.5
                    if mapped[vi2] == 0:
                        mapped[vi2] = 1
            vx2 += 1
        vy2 += 1

@no_refresh
def vis_at(vax_2, vay):
    global vv
    vv = 0
    if vis[math.floor(vay / 32) * W + math.floor(vax_2 / 32)] >= vis_id:
        vv = 1
