# pyrite: sprite=Game
# The keypad on the vault.
import math

def keypad():
    global entry, kdone, kprev, msgt, kk, kd, dropped_any, dbase, md
    return_held()
    entry = ""
    kdone = 0
    kprev = ""
    wait_until(not key_pressed("e"))
    while kdone == 0:
        draw_keypad()
        msgt = 0
        kk = ""
        kd = 0
        for _ in range(10):
            if key_pressed(kd):
                kk = kd
            kd += 1
        if key_pressed("x"):
            kk = "X"
        if key_pressed("e") or key_pressed("enter"):
            kk = "OK"
        if key_pressed("q"):
            kk = "Q"
        if mouse_down():
            kpad_hit(mouse_x(), mouse_y())
            kk = khit
        if kk != kprev:
            kprev = kk
            if kk == "Q":
                kdone = 1
            elif kk == "X":
                entry = ""
                start_sound("keypad_beep")
            elif kk == "OK":
                if entry == code:
                    kdone = 2
                else:
                    start_sound("keypad_error")
                    say_msg("WRONG CODE")
                    entry = ""
            elif kk != "":
                if len(entry) < 4:
                    entry = join(entry, kk)
                    start_sound("keypad_beep")
    if kdone == 2:
        start_sound("unlock")
        loot[idx_bigsafe] = -1
        dropped_any = 0
        dbase = idx_bigsafe
        give_drop(13)
        give_drop(9)
        if dropped_any == 0:
            say_msg("THE SAFE OPENS: A SILVER CROSS AND A GOLD KEY")
    md = 1

@no_refresh
def kpad_hit(kx, ky):
    global khit, kb, kbx, kby
    khit = ""
    kb = 0
    for _ in range(12):
        kbx = -60 + kb % 3 * 60
        kby = 40 - math.floor(kb / 3) * 34
        if abs(kx - kbx) < 26 and abs(ky - kby) < 16:
            khit = kpad_keys[kb]
        kb += 1

@no_refresh
def draw_keypad():
    global msgt, shown, kz, kb2, kbx, kby
    msgt = 0
    render()
    go_to_xy(0, 20)
    switch_costume_to("panel")
    stamp()
    draw_text("HEAVY SAFE - ENTER CODE", -138, 112)
    shown = entry
    kz = 0
    for _ in range(4 - len(entry)):
        shown = join(shown, "-")
        kz += 1
    draw_big(shown, -45, 78)
    kb2 = 0
    for _ in range(12):
        kbx = -60 + kb2 % 3 * 60
        kby = 40 - math.floor(kb2 / 3) * 34
        draw_text(kpad_keys[kb2], kbx - len(kpad_keys[kb2]) * 6 + 6, kby)
        kb2 += 1
    draw_text("NUMBERS/CLICK  X CLEAR  E OK  Q QUIT", -210, -82)
    draw_cursor()
