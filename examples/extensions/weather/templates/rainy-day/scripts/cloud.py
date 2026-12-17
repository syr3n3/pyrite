# pyrite: sprite=Cloud
# Drifts across the sky and rains. Click it to change rain to snow and back.
import weather

@when_flag_clicked
def start():
    weather.start_rain(80)
    while True:
        erase_all()
        weather.draw()
        change_x_by(1)
        if x_position() > 300:
            set_x_to(-300)

@when_this_sprite_clicked
def change_weather():
    if weather.is_raining():
        weather.start_snow(60)
    else:
        weather.start_rain(80)
