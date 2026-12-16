# pyrite: sprite=Bullet


@when_flag_clicked
def gun():
    hide()
    while True:
        if key_pressed("space"):
            create_clone_of("myself")
            wait(0.25)


@when_i_start_as_clone
def shot():
    go_to("Rocket")
    point_in_direction(attribute_of("direction", "Rocket"))
    move(25)
    show()
    while not touching("edge"):
        move(14)
        if touching("Rock"):
            wait(0.05)
            delete_this_clone()
    delete_this_clone()


@when_i_receive("game over")
def stop_bullets():
    stop("other scripts in sprite")
