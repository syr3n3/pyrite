# pyrite: sprite=Game
# The leaderboard, packed into the digits of a cloud variable.
import math

@no_refresh
def encode_name(en):
    global enc, name_len, e1, ch2, ci2, e2
    enc = ""
    name_len = 0
    e1 = 0
    for _ in range(len(en)):
        if name_len < 12:
            ch2 = letter_of(e1 + 1, en)
            ci2 = -1
            e2 = 0
            for _ in range(38):
                if letter_of(e2 + 1, CHU) == ch2:
                    ci2 = e2
                e2 += 1
            if ci2 >= 0:
                enc = join(enc, ci2 + 10)
                name_len += 1
        e1 += 1

@no_refresh
def load_board():
    global bstr, bp, l1, lsc, lnl, lnm, l2
    lb_score.clear()
    lb_name.clear()
    bstr = board
    if len(bstr) > 7:
        if letter_of(1, bstr) == 1:
            bp = 1
            l1 = 0
            for _ in range(5):
                if bp + 7 <= len(bstr):
                    substr(bstr, bp, 5)
                    lsc = math.floor(sub_r)
                    substr(bstr, bp + 5, 2)
                    lnl = math.floor(sub_r)
                    bp += 7
                    lnm = ""
                    l2 = 0
                    for _ in range(lnl):
                        substr(bstr, bp + l2 * 2, 2)
                        lnm = join(lnm, letter_of(math.floor(sub_r) - 10 + 1, CHU))
                        l2 += 1
                    bp += lnl * 2
                    if lnl > 0:
                        lb_score.append(lsc)
                        lb_name.append(lnm)
                l1 += 1

@no_refresh
def save_board():
    global bout, s1, psc, board
    bout = 1
    s1 = 0
    for _ in range(len(lb_score)):
        if s1 < 5:
            pad(lb_score[s1], 5)
            psc = padr
            encode_name(lb_name[s1])
            pad(name_len, 2)
            bout = join(join(join(bout, psc), padr), enc)
        s1 += 1
    board = bout

@no_refresh
def submit_score():
    global myname, m3, submit_state, found, m4, ipos, m5, rank
    load_board()
    encode_name(username())
    myname = ""
    m3 = 0
    for _ in range(name_len):
        substr(enc, m3 * 2, 2)
        myname = join(myname, letter_of(math.floor(sub_r) - 10 + 1, CHU))
        m3 += 1
    if cheated == 1:
        submit_state = 4
    elif myname == "":
        submit_state = 2
    else:
        found = -1
        m4 = 0
        for _ in range(len(lb_name)):
            if lb_name[m4] == myname:
                found = m4
            m4 += 1
        submit_state = 0
        if found >= 0:
            if lb_score[found] >= score:
                submit_state = 3
            else:
                del lb_score[found]
                del lb_name[found]
        if submit_state == 0:
            ipos = len(lb_score)
            m5 = 0
            for _ in range(len(lb_score)):
                if score > lb_score[m5] and ipos == len(lb_score):
                    ipos = m5
                m5 += 1
            if ipos < 5:
                lb_score.insert(ipos, score)
                lb_name.insert(ipos, myname)
                while len(lb_score) > 5:
                    del lb_score[-1]
                    del lb_name[-1]
                save_board()
                submit_state = 1
                rank = ipos + 1
            else:
                submit_state = 5

@no_refresh
def draw_board(top):
    global b1
    draw_text("TOP ESCAPES", -66, top)
    if len(lb_score) == 0:
        draw_text("NO ESCAPES YET. BE THE FIRST.", -174, top - 24)
    b1 = 0
    for _ in range(len(lb_score)):
        draw_text(join(join(b1 + 1, " "), lb_name[b1]), -150, top - 22 - b1 * 20)
        draw_text(lb_score[b1], 150 - len(lb_score[b1]) * 12, top - 22 - b1 * 20)
        b1 += 1
