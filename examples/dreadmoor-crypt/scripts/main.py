# pyrite: sprite=Game
# The game from start to finish: eight levels, one after the other.

# pyrite: sprite=Game
import math

@when_flag_clicked
def on_start():
    global quality, playing, lv, tot_time, tot_kills, tot_nkill, tot_sec, tot_nsec
    hide()
    go_to_layer("front")
    quality = 0
    playing = 0
    broadcast("ambience")
    while True:
        title_menu()
        story_screen()
        new_game_stats()
        lv = 0
        while lv < 8:
            save_loadout()
            load_level()
            play_level()
            if won == 1:
                tot_time += lv_time
                tot_kills += kills
                tot_nkill += nkill
                tot_sec += secrets
                tot_nsec += nsec
                if lv < 7:
                    level_done_screen()
                lv += 1
            else:
                death_screen()
                restore_loadout()
        victory_screen()

@when_i_receive("ambience")
def on_ambience():
    while True:
        if playing == 1:
            play_sound_until_done("ambience")
        else:
            wait(0.2)
