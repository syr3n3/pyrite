# pyrite: sprite=Game
# What stands in each kind of room, and what is hidden in it.

@no_refresh
def roll(code_2):
    global lt
    rnd(100)
    lt = 0
    if code_2 == 38 or code_2 == 39:
        if r < 5:
            lt = 3
        elif r < 15:
            lt = 6
        elif r < 23:
            lt = 1
        elif r < 31:
            lt = 5
        elif r < 33:
            lt = 14
    elif code_2 == 40:
        if r < 7:
            lt = 6
        elif r < 8:
            lt = 3
    elif code_2 == 41:
        if r < 20:
            lt = 6
        elif r < 24:
            lt = 3
        elif r < 31:
            lt = 1
    elif code_2 == 43:
        if r < 60:
            lt = 5
    elif code_2 == 45:
        if r < 28:
            lt = 5
        elif r < 52:
            lt = 2
        elif r < 62:
            lt = 6
        elif r < 66:
            lt = 14
    elif code_2 == 46:
        if r < 25:
            lt = 3
        elif r < 33:
            lt = 4
    elif code_2 == 49:
        if r < 40:
            lt = 2
        else:
            lt = 6
    elif code_2 == 57:
        if r < 12:
            lt = 3

@no_refresh
def furnish(room):
    global ft, fpos, bxo, h6, idx_studysafe, h7, idx_vault, idx_coffin, cand1, cand2
    set_room(room)
    ft = rtype[room]
    if ft == 0:
        put(0, 0, 54)
        put(8, 0, 53)
        put(2, 0, 38)
        if placed == 1:
            fcands.append(pidx)
        put(6, 0, 38)
        if placed == 1:
            fcands.append(pidx)
        put(0, 6, 53)
        put(8, 6, 53)
        put(4, 0, 52)
    elif ft == 1:
        put(1, 0, 53)
        put(4, 0, 54)
        put(7, 0, 58)
        put(0, 6, 58)
        put(8, 6, 53)
        rnd(100)
        if r < 25:
            rnd(9)
            fpos = r
            rnd(3)
            spot(fpos, 2 + r)
            if roomid[pidx] == room and obj[pidx] == 0:
                loot[pidx] = 5 + fpos % 2
    elif ft == 2:
        rnd(2)
        bxo = 1 + r * 6
        put(bxo, 0, 36)
        if placed == 1:
            if roomid[pidx + W] == room and obj[pidx + W] == 0:
                obj[pidx + W] = 37
            else:
                obj[pidx] = 0
        put(4, 0, 38)
        if placed == 1:
            gcands.append(pidx)
        put(8 - bxo + 1, 0, 39)
        if placed == 1:
            gcands.append(pidx)
        put(8, 6, 53)
        put(0, 6, 58)
    elif ft == 3:
        h6 = 0
        for _ in range(9):
            if h6 != 4:
                put(h6, 0, 40)
                if placed == 1:
                    lcands.append(pidx)
            h6 += 1
        put(0, 3, 40)
        put(8, 3, 40)
        put(4, 4, 41)
        put(4, 5, 51)
    elif ft == 4:
        put(1, 0, 40)
        put(2, 0, 40)
        put(4, 0, 42)
        if placed == 0:
            put(6, 0, 42)
        idx_studysafe = pidx
        loot[pidx] = 8
        put(7, 0, 40)
        put(4, 3, 41)
        put(4, 4, 51)
        put(8, 6, 53)
    elif ft == 5:
        put(0, 0, 45)
        put(1, 0, 44)
        put(2, 0, 45)
        put(3, 0, 43)
        put(5, 0, 45)
        put(6, 0, 43)
        put(7, 0, 44)
        put(8, 0, 45)
        put(3, 4, 50)
        put(4, 4, 50)
        put(5, 4, 50)
    elif ft == 6:
        put(2, 0, 46)
        put(4, 0, 46)
        put(6, 0, 46)
        put(8, 0, 57)
        put(0, 2, 47)
        put(0, 4, 47)
        put(8, 3, 47)
        put(8, 5, 47)
    elif ft == 7:
        put(4, 0, 48)
        if placed == 0:
            put(6, 0, 48)
        put(1, 0, 49)
        if placed == 1:
            tcands.append(pidx)
        put(7, 0, 49)
        if placed == 1:
            tcands.append(pidx)
        put(0, 6, 45)
    elif ft == 8:
        h7 = 2
        for _ in range(5):
            put(h7, 3, 50)
            put(h7, 2, 51)
            put(h7, 4, 51)
            h7 += 1
        put(0, 0, 38)
        put(8, 0, 38)
        put(4, 0, 58)
        put(8, 6, 55)
    elif ft == 9:
        put(1, 0, 56)
        put(4, 0, 57)
        put(7, 0, 53)
    elif ft == 10:
        put(4, 3, 60)
        idx_vault = pidx
        loot[pidx] = 15
        put(1, 0, 58)
        put(7, 0, 58)
        put(0, 6, 53)
        put(8, 6, 53)
    elif ft == 11:
        put(4, 3, 63)
        idx_coffin = pidx
        put(2, 2, 64)
        cand1 = pidx
        put(6, 2, 64)
        cand2 = pidx
    else:
        put(1, 0, 58)
        put(7, 0, 58)
        put(0, 6, 53)
        put(8, 6, 53)
        put(4, 6, 52)
