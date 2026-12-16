# pyrite: sprite=Game
# The game from start to finish: the title, the manor, and how it ends.

# pyrite: sprite=Game
import math

@when_flag_clicked
def on_start():
    global playing
    hide()
    go_to_layer("front")
    setup_tables()
    playing = 0
    while True:
        title_screen()
        new_game()
        if menu_pick == 1:
            tutorial()
        else:
            intro_outside()
            make_manor()
            intro_inside()
            play()
            stop_all_sounds()
            if won == 1:
                escape_scene()
            else:
                death_scene()

@when_i_receive("ambience")
def on_ambience():
    while playing == 1:
        play_sound_until_done("ambience")

@when_i_receive("title music")
def on_title_music():
    while on_title == 1:
        play_sound_until_done("title_music")

@when_i_receive("death music")
def on_death_music():
    while death_on == 1:
        play_sound_until_done("death_music")
