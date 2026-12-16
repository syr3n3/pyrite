# pyrite: sprite=Game
# The title, the story, the results and the endings.
import math

def title_menu():
    global sel, mk, start, qn, l1, l2, k, quality
    setup_view()
    sel = 0
    mk = 1
    start = 0
    while start == 0:
        erase_all()
        switch_costume_to("big")
        go_to_xy(0, 0)
        switch_costume_to("title")
        set_size_to(100)
        stamp()
        qn = "LOW"
        if quality == 1:
            qn = "MEDIUM"
        elif quality == 2:
            qn = "HIGH"
        l1 = "START"
        l2 = join("QUALITY: ", qn)
        if sel == 0:
            l1 = "> START <"
        else:
            l2 = join(join("> QUALITY: ", qn), " <")
        draw_text(l1, 0 - len(l1) * 6 + 6, -20)
        draw_text(l2, 0 - len(l2) * 6 + 6, -44)
        draw_text("W/S MOVE  A/D TURN  Q/E STRAFE", -174, -88)
        draw_text("SPACE FIRE  R RELOAD  F OPEN", -162, -108)
        draw_text("1/2/3 WEAPON  L LANTERN", -132, -128)
        draw_text("LOW QUALITY RUNS BEST ON SCRATCH", -186, -160)
        k = 0
        if key_pressed("w") or key_pressed("up arrow") or key_pressed("s") or key_pressed("down arrow"):
            k = 1
        elif key_pressed("a") or key_pressed("left arrow") or key_pressed("d") or key_pressed("right arrow"):
            k = 2
        elif key_pressed("space") or key_pressed("enter"):
            k = 3
        if k != mk:
            mk = k
            if k == 1:
                sel = 1 - sel
                start_sound("pickup")
            elif k == 2 and sel == 1:
                quality = (quality + 1) % 3
                start_sound("pickup")
            elif k == 3:
                if sel == 0:
                    start = 1
                else:
                    quality = (quality + 1) % 3
                    start_sound("pickup")
    setup_view()

# A dark veil over everything already drawn; dop = how see-through it is (0 = solid black)
@no_refresh
def dim_screen(dop):
    switch_costume_to("big")
    go_to_xy(0, 0)
    switch_costume_to("dim")
    set_size_to(3200)
    set_effect_to("ghost", dop)
    stamp()
    clear_graphic_effects()
    set_size_to(100)

def wait_space():
    wait_until(not key_pressed("space"))
    wait_until(key_pressed("space"))
    wait_until(not key_pressed("space"))
    start_sound("pickup")

def story_screen():
    erase_all()
    dim_screen(0)
    draw_big("THE CRYPT", -105, 140)
    draw_text("IN DREADMOOR MANOR YOU DROVE A", -174, 86)
    draw_text("STAKE THROUGH THE VAMPIRE BUTLER.", -192, 64)
    draw_text("BUT HE WAS ONLY A SERVANT.", -150, 42)
    draw_text("HIS MASTER, THE FIRST VAMPIRE,", -174, 10)
    draw_text("SLEEPS EIGHT FLOORS BELOW", -144, -12)
    draw_text("IN THE CRYPTS UNDER THE HOUSE.", -174, -34)
    draw_text("LIGHT YOUR LANTERN. GO DOWN.", -162, -66)
    draw_text("END THE BLOODLINE.", -102, -88)
    draw_text("PRESS SPACE", -60, -140)
    wait_space()

def stat_line(sl_t, sl_v, sl_y):
    draw_text(sl_t, -150, sl_y)
    draw_text(sl_v, 150 - len(sl_v) * 12, sl_y)

def time_text(tf):
    global tsec, tsx, tt_str
    tsec = math.floor(tf / 30 / 1)
    tsx = tsec % 60
    if len(tsx) < 2:
        tsx = join(0, tsx)
    tt_str = join(join(math.floor(tsec / 60 / 1), ":"), tsx)

def level_done_screen():
    erase_all()
    dim_screen(0)
    draw_big(join(join("FLOOR ", lv + 1), " CLEARED"), 0 - len(join(join("FLOOR ", lv + 1), " CLEARED")) * 12 + 12, 110)
    time_text(lv_time)
    stat_line("TIME", tt_str, 40)
    stat_line("KILLS", join(join(kills, "/"), nkill), 14)
    stat_line("SECRETS", join(join(secrets, "/"), nsec), -12)
    stat_line("HEALTH", hp, -38)
    stat_line("LAMP OIL", math.floor(oil / 1), -64)
    draw_text("YOU GO DEEPER...", -96, -110)
    draw_text("PRESS SPACE", -60, -140)
    wait_space()

def death_screen():
    stop_all_sounds()
    render()
    dim_screen(45)
    draw_big("YOU DIED", -96, 60)
    draw_text("THE CRYPT CLAIMS ANOTHER.", -144, 0)
    draw_text("PRESS SPACE TO TRY AGAIN", -138, -60)
    wait_space()

def victory_screen():
    global rk
    stop_all_sounds()
    start_sound("win")
    erase_all()
    dim_screen(0)
    draw_big("VICTORY", -84, 140)
    draw_text("THE MASTER IS ASH.", -102, 96)
    draw_text("THE BLOODLINE OF DREADMOOR ENDS.", -186, 74)
    time_text(tot_time)
    stat_line("TOTAL TIME", tt_str, 30)
    stat_line("KILLS", join(join(tot_kills, "/"), tot_nkill), 4)
    stat_line("SECRETS", join(join(tot_sec, "/"), tot_nsec), -22)
    rk = "C"
    if tot_kills >= tot_nkill * 0.7:
        rk = "B"
    if tot_kills >= tot_nkill * 0.9 and tot_sec >= 3:
        rk = "A"
    if tot_kills >= tot_nkill and tot_sec >= tot_nsec and tot_time < 30 * 900:
        rk = "S"
    draw_text("RANK", -150, -60)
    draw_big(rk, 126, -60)
    draw_text("PRESS SPACE", -60, -140)
    wait_space()
