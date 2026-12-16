# pyrite: sprite=Bullet
# Space fires. Every shot is a clone that flies straight on until it hits something.
import game

@when_flag_clicked
def prepare():
    hide()

@when_i_receive("start")
def fire():
    while game.playing:
        if key_pressed("space"):
            create_clone_of("myself")
            start_sound("shoot")
            wait(0.25)

@when_i_start_as_clone
def shot():
    go_to("Rocket")
    point_in_direction(attribute_of("direction", "Rocket"))
    move(25)
    show()
    while game.playing and not touching("edge"):
        move(14)
        if touching("Rock"):
            # The rock has to see the bullet too, so it stays for one more moment.
            wait(0.05)
            delete_this_clone()
    delete_this_clone()
