# API reference

Every block, with how to write it in Python. The picture shows the block it becomes.

In the editor, hold the mouse over a name to see the same text, or press Ctrl+Space for a list of everything that fits.

## Events

### `@when_flag_clicked`

![The block](blocks/when_flag_clicked.svg)

Runs when the game starts.

```python
@when_flag_clicked
def start():
    go_to_xy(0, 0)
```

### `@when_key_pressed(key)`

![The block](blocks/when_key_pressed.svg)

Runs each time a key is pressed.

```python
@when_key_pressed("space")
def jump():
    change_y_by(40)
```

### `@when_this_sprite_clicked`

![The block](blocks/when_this_sprite_clicked.svg)

Runs when the player clicks this sprite. Only for sprites.

```python
@when_this_sprite_clicked
def clicked():
    say("Ouch!")
```

### `@when_stage_clicked`

![The block](blocks/when_stage_clicked.svg)

Runs when the player clicks the stage background. Only for the stage.

```python
@when_stage_clicked
def clicked():
    broadcast("pause")
```

### `@when_backdrop_switches_to(backdrop)`

![The block](blocks/when_backdrop_switches_to.svg)

Runs when the stage switches to a backdrop.

```python
@when_backdrop_switches_to("night")
def night():
    show()
```

### `@when_greater_than(what, value)`

![The block](blocks/when_greater_than.svg)

Runs when the timer or loudness goes above a value.

```python
@when_greater_than("timer", 60)
def out_of_time():
    broadcast("game over")
```

### `@when_i_receive(message)`

![The block](blocks/when_i_receive.svg)

Runs when a message is broadcast.

```python
@when_i_receive("game over")
def over():
    stop("all")
```

### `@when_i_start_as_clone`

![The block](blocks/when_i_start_as_clone.svg)

Runs in each new clone of this sprite. Only for sprites.

```python
@when_i_start_as_clone
def fall():
    show()
```

### `broadcast(message)`

![The block](blocks/broadcast.svg)

Sends a message. Every @when_i_receive script for it starts, and this script carries on.

```python
broadcast("game over")
```

### `broadcast_and_wait(message)`

![The block](blocks/broadcast_and_wait.svg)

Sends a message and waits until every script it started has finished.

```python
broadcast_and_wait("setup")
```

## Motion

### `move(steps)`

![The block](blocks/move.svg)

Moves the sprite forward in the direction it is facing. Only for sprites.

```python
move(10)
```

### `turn_right(degrees)`

![The block](blocks/turn_right.svg)

Turns the sprite clockwise. Only for sprites.

```python
turn_right(15)
```

### `turn_left(degrees)`

![The block](blocks/turn_left.svg)

Turns the sprite anticlockwise. Only for sprites.

```python
turn_left(15)
```

### `go_to(target)`

![The block](blocks/go_to.svg)

Jumps to another sprite, the mouse pointer, or a random position. Only for sprites.

```python
go_to(Player)
```

### `go_to_xy(x, y)`

![The block](blocks/go_to_xy.svg)

Jumps to a point on the stage. The centre is (0, 0); x runs from -240 to 240 and y from -180 to 180. Only for sprites.

```python
go_to_xy(0, 0)
```

### `glide_to(secs, target)`

![The block](blocks/glide_to.svg)

Slides smoothly to another sprite or the mouse pointer. Only for sprites.

```python
glide_to(1, "mouse-pointer")
```

### `glide_to_xy(secs, x, y)`

![The block](blocks/glide_to_xy.svg)

Slides smoothly to a point on the stage. Only for sprites.

```python
glide_to_xy(1, 100, 0)
```

### `point_in_direction(direction)`

![The block](blocks/point_in_direction.svg)

Turns to face a direction in degrees: 0 is up, 90 is right, 180 is down, -90 is left. Only for sprites.

```python
point_in_direction(90)
```

### `point_towards(target)`

![The block](blocks/point_towards.svg)

Turns to face another sprite or the mouse pointer. Only for sprites.

```python
point_towards(Enemy)
```

### `change_x_by(dx)`

![The block](blocks/change_x_by.svg)

Moves the sprite sideways. Only for sprites.

```python
change_x_by(10)
```

### `set_x_to(x)`

![The block](blocks/set_x_to.svg)

Sets the x position. Only for sprites.

```python
set_x_to(0)
```

### `change_y_by(dy)`

![The block](blocks/change_y_by.svg)

Moves the sprite up or down. Only for sprites.

```python
change_y_by(10)
```

### `set_y_to(y)`

![The block](blocks/set_y_to.svg)

Sets the y position. Only for sprites.

```python
set_y_to(0)
```

### `if_on_edge_bounce()`

![The block](blocks/if_on_edge_bounce.svg)

Turns around if the sprite is touching the edge of the stage. Only for sprites.

```python
if_on_edge_bounce()
```

### `set_rotation_style(style)`

![The block](blocks/set_rotation_style.svg)

Chooses how the sprite turns: "left-right", "don't rotate" or "all around". Only for sprites.

```python
set_rotation_style("left-right")
```

### `x_position()`

![The block](blocks/x_position.svg)

The sprite's x position. Only for sprites.

```python
say(x_position())
```

### `y_position()`

![The block](blocks/y_position.svg)

The sprite's y position. Only for sprites.

```python
say(y_position())
```

### `direction()`

![The block](blocks/direction.svg)

The direction the sprite faces, in degrees. Only for sprites.

```python
say(direction())
```

## Looks

### `say_for_secs(message, secs)`

![The block](blocks/say_for_secs.svg)

Shows a speech bubble, waits, then hides it. Only for sprites.

```python
say_for_secs("Hello!", 2)
```

### `say(message)`

![The block](blocks/say.svg)

Shows a speech bubble until the sprite says something else. say("") hides it. Only for sprites.

```python
say(f"Score: {score}")
```

### `think_for_secs(message, secs)`

![The block](blocks/think_for_secs.svg)

Shows a thought bubble, waits, then hides it. Only for sprites.

```python
think_for_secs("Hmm...", 2)
```

### `think(message)`

![The block](blocks/think.svg)

Shows a thought bubble. Only for sprites.

```python
think("Hmm...")
```

### `switch_costume_to(costume)`

![The block](blocks/switch_costume_to.svg)

Changes the costume. Give a costume name, or a number to pick by position (1 is the first costume). Only for sprites.

```python
switch_costume_to("walk1")
```

### `next_costume()`

![The block](blocks/next_costume.svg)

Moves to the next costume, wrapping around at the end. Only for sprites.

```python
next_costume()
```

### `switch_backdrop_to(backdrop)`

![The block](blocks/switch_backdrop_to.svg)

Changes the stage backdrop.

```python
switch_backdrop_to("night")
```

### `switch_backdrop_to_and_wait(backdrop)`

![The block](blocks/switch_backdrop_to_and_wait.svg)

Changes the backdrop and waits for every script it starts to finish. Only for the stage.

```python
switch_backdrop_to_and_wait("level2")
```

### `next_backdrop()`

![The block](blocks/next_backdrop.svg)

Moves to the next backdrop.

```python
next_backdrop()
```

### `change_size_by(change)`

![The block](blocks/change_size_by.svg)

Grows or shrinks the sprite by a percentage. Only for sprites.

```python
change_size_by(10)
```

### `set_size_to(size)`

![The block](blocks/set_size_to.svg)

Sets the size as a percentage of the costume. Scratch limits how big or small a sprite can get, based on its costume. Only for sprites.

```python
set_size_to(50)
```

### `change_effect_by(effect, change)`

![The block](blocks/change_effect_by.svg)

Changes a graphic effect: color, fisheye, whirl, pixelate, mosaic, brightness or ghost.

```python
change_effect_by("ghost", 10)
```

### `set_effect_to(effect, value)`

![The block](blocks/set_effect_to.svg)

Sets a graphic effect.

```python
set_effect_to("ghost", 50)
```

### `clear_graphic_effects()`

![The block](blocks/clear_graphic_effects.svg)

Removes all graphic effects.

```python
clear_graphic_effects()
```

### `show()`

![The block](blocks/show.svg)

Makes the sprite visible. Only for sprites.

```python
show()
```

### `hide()`

![The block](blocks/hide.svg)

Makes the sprite invisible. Hidden sprites still run their scripts. Only for sprites.

```python
hide()
```

### `go_to_layer(layer)`

![The block](blocks/go_to_layer.svg)

Moves the sprite in front of or behind all others. Only for sprites.

```python
go_to_layer("front")
```

### `go_layers(direction, layers)`

![The block](blocks/go_layers.svg)

Moves the sprite forward or backward through the layers. Only for sprites.

```python
go_layers("backward", 1)
```

### `costume_number()`

![The block](blocks/costume_number.svg)

The number of the current costume (the first is 1). Only for sprites.

```python
say(costume_number())
```

### `costume_name()`

![The block](blocks/costume_name.svg)

The name of the current costume. Only for sprites.

```python
say(costume_name())
```

### `backdrop_number()`

![The block](blocks/backdrop_number.svg)

The number of the current backdrop.

```python
say(backdrop_number())
```

### `backdrop_name()`

![The block](blocks/backdrop_name.svg)

The name of the current backdrop.

```python
say(backdrop_name())
```

### `size()`

![The block](blocks/size.svg)

The sprite's size as a percentage. Only for sprites.

```python
say(size())
```

## Sound

### `play_sound_until_done(sound)`

![The block](blocks/play_sound_until_done.svg)

Plays a sound and waits for it to finish.

```python
play_sound_until_done("Meow")
```

### `start_sound(sound)`

![The block](blocks/start_sound.svg)

Starts a sound and carries on straight away.

```python
start_sound("laser")
```

### `stop_all_sounds()`

![The block](blocks/stop_all_sounds.svg)

Stops every sound that is playing.

```python
stop_all_sounds()
```

### `change_sound_effect_by(effect, value)`

![The block](blocks/change_sound_effect_by.svg)

Changes the pitch or left/right pan of sounds.

```python
change_sound_effect_by("pitch", 10)
```

### `set_sound_effect_to(effect, value)`

![The block](blocks/set_sound_effect_to.svg)

Sets the pitch or left/right pan of sounds.

```python
set_sound_effect_to("pan", -100)
```

### `clear_sound_effects()`

![The block](blocks/clear_sound_effects.svg)

Resets pitch and pan.

```python
clear_sound_effects()
```

### `change_volume_by(volume)`

![The block](blocks/change_volume_by.svg)

Makes sounds louder or quieter.

```python
change_volume_by(-10)
```

### `set_volume_to(volume)`

![The block](blocks/set_volume_to.svg)

Sets the volume from 0 to 100.

```python
set_volume_to(50)
```

### `volume()`

![The block](blocks/volume.svg)

The current volume.

```python
say(volume())
```

## Control

### `wait(seconds)`

![The block](blocks/wait.svg)

Pauses this script.

```python
wait(0.5)
```

### `wait_until(condition)`

![The block](blocks/wait_until.svg)

Pauses this script until the condition is true.

```python
wait_until(key_pressed("space"))
```

### `stop(option)`

![The block](blocks/stop.svg)

Stops "all" scripts, "this script", or "other scripts in sprite".

```python
stop("all")
```

### `create_clone_of(sprite)`

![The block](blocks/create_clone_of.svg)

Makes a copy of a sprite. The copy runs its @when_i_start_as_clone scripts.

```python
create_clone_of(Enemy)
```

### `delete_this_clone()`

![The block](blocks/delete_this_clone.svg)

Removes this clone. Does nothing in the original sprite. Only for sprites.

```python
delete_this_clone()
```

### `time.sleep(seconds)`

Waits, the same as wait().

```python
time.sleep(0.5)
```

## Sensing

### `touching(target)`

![The block](blocks/touching.svg)

True if the sprite touches another sprite, the mouse pointer or the edge. Only for sprites.

```python
if touching(Enemy):
```

### `touching_color(color)`

![The block](blocks/touching_color.svg)

True if the sprite touches a colour. Only for sprites.

```python
touching_color("#ff0000")
```

### `color_is_touching_color(color, other)`

![The block](blocks/color_is_touching_color.svg)

True if a colour on the sprite touches another colour. Only for sprites.

```python
color_is_touching_color("#ff0000", "#00ff00")
```

### `distance_to(target)`

![The block](blocks/distance_to.svg)

Distance to another sprite or the mouse pointer. Only for sprites.

```python
distance_to(Player)
```

### `ask_and_wait(question)`

![The block](blocks/ask_and_wait.svg)

Asks a question and waits. Read the reply with answer().

```python
ask_and_wait("Ready?")
```

### `answer()`

![The block](blocks/answer.svg)

The most recent reply to ask_and_wait().

```python
say(answer())
```

### `key_pressed(key)`

![The block](blocks/key_pressed.svg)

True while a key is held. Use a letter, digit, "space", "enter", "any" or an arrow such as "left arrow".

```python
if key_pressed("left arrow"):
```

### `mouse_down()`

![The block](blocks/mouse_down.svg)

True while the mouse button is held.

```python
if mouse_down():
```

### `mouse_x()`

![The block](blocks/mouse_x.svg)

The mouse pointer's x position.

```python
go_to_xy(mouse_x(), mouse_y())
```

### `mouse_y()`

![The block](blocks/mouse_y.svg)

The mouse pointer's y position.

```python
go_to_xy(mouse_x(), mouse_y())
```

### `set_drag_mode(mode)`

![The block](blocks/set_drag_mode.svg)

Lets the player drag the sprite in the full-screen player. Only for sprites.

```python
set_drag_mode("draggable")
```

### `loudness()`

![The block](blocks/loudness.svg)

How loud the microphone is, from 0 to 100.

```python
say(loudness())
```

### `timer()`

![The block](blocks/timer.svg)

Seconds since the project started or the timer was reset.

```python
if timer() > 60:
```

### `reset_timer()`

![The block](blocks/reset_timer.svg)

Sets the timer back to 0.

```python
reset_timer()
```

### `attribute_of(property, target)`

![The block](blocks/attribute_of.svg)

Reads a property of another sprite or the stage. Pyrite also lets you write Player.x instead.

```python
attribute_of("x position", "Player")
```

### `current(unit)`

![The block](blocks/current.svg)

The current year, month, date, day of week, hour, minute or second.

```python
current("hour")
```

### `days_since_2000()`

![The block](blocks/days_since_2000.svg)

Days since 1 January 2000, with a fraction for the time of day.

```python
say(days_since_2000())
```

### `username()`

![The block](blocks/username.svg)

The viewer's Scratch username, or empty if they aren't signed in.

```python
say(username())
```

## Operators

### `join(first, second)`

![The block](blocks/join.svg)

Joins two pieces of text. In Python you can also write a + b or an f-string.

```python
join("high", "score")
```

### `letter_of(index, text)`

![The block](blocks/letter_of.svg)

One letter of some text, counting from 1 as Scratch does. In Python, text[0] is the first letter.

```python
letter_of(1, "apple")
```

### `pick_random(low, high)`

![The block](blocks/pick_random.svg)

A random number between low and high, including both. Whole numbers give whole results.

```python
pick_random(1, 6)
```

### `math.sqrt(x)`

Square root.

```python
math.sqrt(dx * dx + dy * dy)
```

### `math.sin(degrees)`

Sine. Takes degrees, like Scratch, not radians.

```python
math.sin(direction())
```

### `math.cos(degrees)`

Cosine. Takes degrees, like Scratch, not radians.

```python
math.cos(angle)
```

### `math.tan(degrees)`

Tangent. Takes degrees.

```python
math.tan(45)
```

### `math.asin(x)`

Inverse sine, in degrees.

```python
math.asin(0.5)
```

### `math.acos(x)`

Inverse cosine, in degrees.

```python
math.acos(0.5)
```

### `math.atan(x)`

Inverse tangent, in degrees.

```python
math.atan(1)
```

### `math.atan2(y, x)`

The angle in degrees from the x axis to the point (x, y), in the right quadrant. Scratch has no block for this, so Pyrite builds one.

```python
math.atan2(dy, dx)
```

### `math.floor(x)`

Rounds down.

```python
math.floor(x / 32)
```

### `math.ceil(x)`

Rounds up.

```python
math.ceil(hp / 10)
```

### `math.log(x)`

Natural logarithm.

```python
math.log(x)
```

### `math.log10(x)`

Logarithm base 10.

```python
math.log10(x)
```

### `math.exp(x)`

e to the power x.

```python
math.exp(x)
```

### `math.radians(degrees)`

Converts degrees to radians, for code ported from elsewhere.

```python
math.radians(180)
```

### `math.degrees(radians)`

Converts radians to degrees.

```python
math.degrees(math.pi)
```

### `math.fabs(x)`

The distance of x from zero, like abs().

```python
math.fabs(dx)
```

### `math.pow(x, y)`

x to the power y, the same as x ** y.

```python
math.pow(2, 10)
```

### `math.hypot(x, y)`

The length of the line from (0, 0) to (x, y).

```python
math.hypot(dx, dy)
```

### `math.pi`

The number pi.

```python
math.pi * r * r
```

### `math.e`

The number e.

```python
math.e ** x
```

### `math.inf`

Infinity, bigger than any number.

```python
best = math.inf
```

### `random.randrange(start, stop)`

A random whole number from start up to, but not including, stop. With one value, starts at 0.

```python
random.randrange(len(items))
```

### `random.randint(a, b)`

A random whole number from a to b, including both.

```python
random.randint(1, 6)
```

### `random.random()`

A random number from 0 to 1.

```python
random.random()
```

### `random.uniform(a, b)`

A random number between a and b.

```python
random.uniform(-1, 1)
```

### `random.choice(list)`

A random item from a list.

```python
random.choice(names)
```

## Variables and lists

### `append(value)`

Adds an item to the end of the list.

```python
enemies.append(5)
```

### `extend([values])`

Adds several items, written out as a list.

```python
items.extend([1, 2, 3])
```

### `insert(position, value)`

Puts an item at a position, counting from 0, and moves the rest along.

```python
items.insert(0, "first")
```

### `pop(position)`

Removes an item and gives it back. Without a position, takes the last one.

```python
last = items.pop()
```

### `remove(value)`

Removes the first item equal to value.

```python
items.remove("key")
```

### `clear()`

Removes every item.

```python
items.clear()
```

### `index(value)`

The position of value in the list, counting from 0, or -1 if it is not there.

```python
items.index("key")
```

## Pen

### `erase_all()`

![The block](blocks/erase_all.svg)

Clears everything drawn with the pen and stamps.

```python
erase_all()
```

### `stamp()`

![The block](blocks/stamp.svg)

Draws a copy of the sprite's current look onto the stage. Only for sprites.

```python
stamp()
```

### `pen_down()`

![The block](blocks/pen_down.svg)

Starts drawing a line wherever the sprite moves. Only for sprites.

```python
pen_down()
```

### `pen_up()`

![The block](blocks/pen_up.svg)

Stops drawing. Only for sprites.

```python
pen_up()
```

### `set_pen_color_to(color)`

![The block](blocks/set_pen_color_to.svg)

Sets the pen colour. Accepts "#rrggbb", a colour name like "red", a number like 0xff8800, or any expression that makes one. Only for sprites.

```python
set_pen_color_to(0x33aa55)
```

### `change_pen_by(param, value)`

![The block](blocks/change_pen_by.svg)

Changes the pen colour, saturation, brightness or transparency. Only for sprites.

```python
change_pen_by("brightness", -10)
```

### `set_pen_to(param, value)`

![The block](blocks/set_pen_to.svg)

Sets the pen colour, saturation, brightness or transparency (0 to 100). Only for sprites.

```python
set_pen_to("transparency", 50)
```

### `change_pen_size_by(size)`

![The block](blocks/change_pen_size_by.svg)

Makes the pen thicker or thinner. Only for sprites.

```python
change_pen_size_by(1)
```

### `set_pen_size_to(size)`

![The block](blocks/set_pen_size_to.svg)

Sets how thick the pen draws. Only for sprites.

```python
set_pen_size_to(3)
```

## Animation

### `@when_animation_finished(animation)`

![The block](blocks/when_animation_finished.svg)

Runs when one of this sprite's animations that plays once reaches its last frame. Each clone runs it for its own animations. Only for sprites.

```python
@when_animation_finished("jump")
def landed():
    play_animation("idle")
```

### `play_animation(name)`

Plays one of this sprite's animations from its first frame. Asking for the animation that is already playing lets it carry on, so it is safe to call every frame.

```python
play_animation("run")
```

### `restart_animation()`

Starts the animation that is playing again from its first frame.

```python
restart_animation()
```

### `stop_animation()`

Stops the animation, leaving the sprite on the frame it was showing.

```python
stop_animation()
```

### `animation_finished()`

True once an animation that plays once has shown its last frame. Looping animations never finish.

```python
animation_finished()
```

### `current_animation()`

The name of the animation playing, or "" when there is none.

```python
current_animation()
```

### `animation_frame()`

The frame of the animation being shown, counting from 0.

```python
animation_frame()
```

### `set_animation_frame(frame)`

Shows a frame of the animation, counting from 0. For "manual" animations this is the only way they change; others carry on from there.

```python
set_animation_frame(0)
```

## Python

### `scratch_block(block, *values)`

A Scratch block that has no Python spelling, from an imported project. The first value describes the block and the rest fill it in.

```python
scratch_block("music_restForBeats BEATS=number", 0.25)
```

### `print(*values)`

Writes to the Output panel while you test the game. Exported games leave it out, or turn it into say() if you choose that in Build settings.

```python
print("x is", x)
```

### `len(value)`

How many items a list has, or how many letters some text has.

```python
len(enemies)
```

### `abs(x)`

The distance of x from zero.

```python
abs(-3)
```

### `round(x)`

Rounds to the nearest whole number. Scratch rounds halves up (2.5 becomes 3), unlike Python.

```python
round(2.4)
```

### `int(x)`

Drops the fraction, rounding towards zero.

```python
int(3.9)
```

### `float(x)`

Scratch has one kind of number, so this returns x unchanged.

```python
float(answer())
```

### `str(x)`

Scratch converts values to text automatically, so this returns x unchanged.

```python
str(score)
```

### `min(a, b, ...)`

The smallest of the values.

```python
min(hp, 100)
```

### `max(a, b, ...)`

The largest of the values.

```python
max(0, hp - 10)
```

### `input(prompt)`

Asks a question and waits for the answer.

```python
name = input("Name?")
```

### `range(start, stop, step)`

Counts from start up to, but not including, stop. Use it in a for loop.

```python
for i in range(10):
```

### `costume(name)`

The number of one of this sprite's costumes, worked out when the game is built.

```python
switch_costume_to(costume("walk1") + frame)
```

### `load_list(path)`

Fills a list from a JSON, CSV or .npy file in assets/ when the game is built, without a block per item.

```python
LEVEL = load_list("assets/level1.json")
```

### `show_variable(name)`

Shows a variable monitor on the stage.

```python
show_variable("score")
```

### `hide_variable(name)`

Hides a variable monitor.

```python
hide_variable("score")
```

### `show_list(name)`

Shows a list monitor on the stage.

```python
show_list("inventory")
```

### `hide_list(name)`

Hides a list monitor.

```python
hide_list("inventory")
```

### `bool(x)`

True or False: whether x counts as true, the way an if would see it.

```python
alive = bool(hp)
```

### `list()`

An empty list. Only works on the right of an assignment, like items = list().

```python
items = list()
```

## Libraries

Python files that come with Pyrite. Write `import text` at the top of a script to use one. They are in the Project panel under Libraries, where you can read how they work.

### text

Writes text on the stage by stamping one costume per letter.

Pyrite adds the letter costumes to every sprite that imports this file, after the sprite's
own costumes. Stamps stay until erase_all(), so a game that redraws every frame draws its
text again each time too.

    import text

    text.draw_centered("GAME OVER", 0, 40)

| Function | What it does |
| --- | --- |
| `text.set_scale(new_scale)` | 1 is the normal size, 2 is twice as big. |
| `text.width(words)` | How wide the words will be, without the gap after the last letter. |
| `text.draw(words, x, y)` | x is the left edge of the first letter and y the middle of the line. |
| `text.draw_centered(words, x, y)` | x is the middle of the words. |
| `text.draw_right(words, x, y)` | x is the right edge of the last letter. |
| `text.draw_wrapped(words, x, y, max_width)` | Starts a new line where a word would go past max_width. Returns how many lines it took. |

### ui

Menus, buttons and bars, drawn with the pen and the text library.

    import ui

    ui.clear_menu()
    ui.add_item("Play")
    ui.add_item("How to play")
    choice = ui.choose(0, 20)

choose() waits for the player and gives the number of the item, counting from 0. It works
with the arrow keys or W and S, Space or Enter, and the mouse.

| Function | What it does |
| --- | --- |
| `ui.box(x, y, box_width, box_height, color)` | A filled box with its middle at (x, y). |
| `ui.bar(x, y, bar_width, bar_height, amount, color)` | How full something is, from 0 to 1, such as hp / 100. |
| `ui.mouse_over(x, y, box_width, box_height)` | Whether the mouse is over a box of this size with its middle at (x, y). |
| `ui.button(words, x, y, button_width)` | Draws a button. True in the frame the player clicks it. For several buttons on one screen, call end_frame() after the last one. |
| `ui.end_frame()` | Remembers whether the mouse is down, so one click presses one button. |
| `ui.clear_menu()` | Starts a new menu. |
| `ui.add_item(words)` | Adds a line to the menu, below the others. |
| `ui.menu_width()` | How wide the menu is, with room for its longest line. |
| `ui.draw_menu(x, y, chosen)` | Draws the menu without waiting. chosen is the number of the bright item. |
| `ui.item_under_mouse(x, y)` | Which item the mouse is on, or -1. |
| `ui.choose(x, y)` | Shows the menu with its first item at (x, y) and waits until one is chosen. |

### tilemap

Maps made of square tiles, drawn by stamping, with a camera that follows the player.

Maps drawn in the tilemap editor are loaded by name, with layers, tags and markers:

    import tilemap

    tilemap.load("level-1")
    x = tilemap.start_x()

Maps can also be written as rows of text, where every tile is one character. The sprite that draws the map needs a costume for each, named
"tile " and the character, such as "tile #". A space is an empty tile.

    import tilemap

    tilemap.begin(32)
    tilemap.add_row("########")
    tilemap.add_row("#      #")
    tilemap.add_row("########")
    tilemap.set_solid("#")

Positions are in steps, like the stage's, with (0, 0) at the bottom left corner of the map.
Scratch sees "a" and "A" as the same when comparing, so don't use both as tiles.

| Function | What it does |
| --- | --- |
| `tilemap.begin(size_of_tile)` | Starts a new map with tiles of this many steps. |
| `tilemap.add_row(row)` | Adds a row of tiles below the others. Every row should be as long as the first. |
| `tilemap.set_solid(which)` | Which tiles can't be walked through, written one after the other: "#~". |
| `tilemap.load(name)` | Loads a map made in the tilemap editor, by its file name without .tilemap.json. Returns False when there is no such map. |
| `tilemap.tag_at(x, y)` | The tag of the place: "solid", "one-way", "hazard", "ladder", a tag of your own, or "". |
| `tilemap.is_one_way(x, y)` | Whether the place is a platform that can be jumped up through and stood on. |
| `tilemap.is_hazard(x, y)` | Whether the place hurts, like spikes or lava. |
| `tilemap.is_ladder(x, y)` | Whether the place can be climbed. |
| `tilemap.tile_on(layer, x, y)` | The tile number on a layer under a place, or 0 for none. Tile numbers are the ones the tileset editor shows. Layers can be given by name or by number from 1. |
| `tilemap.set_tile(layer, x, y, tile)` | Changes a tile on a layer, 0 to take it away. Autotiles around it pick their piece again. |
| `tilemap.set_autotile(layer, x, y, group)` | Puts a piece of an autotile group on a layer, and lets it and the tiles around it pick the right piece. |
| `tilemap.marker_count(kind)` | How many markers of a kind the map has: "player", "enemy", "item" or "other". |
| `tilemap.marker_x(kind, n)` | Where the nth marker of a kind is, counting from 0. Markers sit in the middle of their cell. |
| `tilemap.marker_y(kind, n)` | The same for y. |
| `tilemap.marker_name(kind, n)` | What the nth marker of a kind was called in the editor, such as "slime". |
| `tilemap.start_x()` | Where the player starts: the first player marker, or the middle of the map. |
| `tilemap.start_y()` | The same for y. |
| `tilemap.width()` | How wide the whole map is, in steps. |
| `tilemap.height()` | How high the whole map is, in steps. |
| `tilemap.tile_at(x, y)` | The tile under a place, or a space off the map. On a loaded map, the tile number on the top layer, or 0. |
| `tilemap.set_tile_at(x, y, tile)` | Changes the tile under a place, to open a door or take away a coin. On a loaded map, the tile on the top layer. |
| `tilemap.is_solid(x, y)` | Everything off the map is solid, so nothing can leave it. |
| `tilemap.is_blocked(x, y, box_width, box_height)` | Whether a box of this size, with its middle at (x, y), touches a solid tile. Good for moving: try the new x and the new y separately, and walls can be slid along. |
| `tilemap.can_see(x1, y1, x2, y2)` | Whether there is no solid tile on the straight line between two places. |
| `tilemap.look_at(x, y)` | Points the camera at a place, without showing anything past the edges of the map. |
| `tilemap.screen_x(x)` | Where a place on the map is on the stage. |
| `tilemap.screen_y(y)` | The same for y. |
| `tilemap.put_at(x, y)` | Moves the sprite to a place on the map, or as far as Scratch lets it when that is off the stage. |
| `tilemap.draw()` | Stamps every tile that shows. The sprite's costume and size are put back afterwards. |

### save

Save codes: turns whole numbers into a short code players can write down, and back.

    import save

    save.begin()
    save.add(level)
    save.add(coins)
    say("Your code is " + save.finish())

    if save.load(answer()):
        level = save.take()
        coins = save.take()

Take the numbers out in the order they were added. A mistyped code is refused.

| Function | What it does |
| --- | --- |
| `save.begin()` | Starts a new code. |
| `save.add(number)` | Adds a whole number, which may be negative. |
| `save.finish()` | The finished code, in groups of four letters. |
| `save.load(code)` | Reads a code. False if it isn't one that finish() made. |
| `save.take()` | The next number of a loaded code, or 0 when there are none left. |

### leaderboard

A table of the best scores, shared between players through one cloud variable.

    import leaderboard

    place = leaderboard.submit(score)
    leaderboard.draw(0, 100)

Cloud variables work on scratch.mit.edu for signed-in players with the Scratcher status, and
in exported games when sharing is on in Build settings. Anyone can change a cloud variable, so
don't rely on the scores being honest.

| Function | What it does |
| --- | --- |
| `leaderboard.submit_as(name, score)` | Enters a score under a name. Gives the place it got, from 1, or 0 if it isn't in the table. A player has one entry, their best. |
| `leaderboard.submit(score)` | Enters a score for the player. Players who aren't signed in have no name, so they get 0. |
| `leaderboard.draw(x, y)` | Draws the table with its first line at y and its middle at x. |

### sector3d

Draws 3D levels made in the map editor, and moves things around in them.

Give one hidden sprite this script. Pyrite adds the wall costumes to it when the game is built,
from the images in assets/textures/ and the levels in levels/.

    import sector3d

    @when_flag_clicked
    def start():
        hide()
        sector3d.load_level(1)
        while True:
            sector3d.move_player(4, 0)
            sector3d.update_level()
            sector3d.render()

Distances are in world units. A map cell is 64 across, and the player is about 50 tall.
Angles are in degrees, with 0 facing east and 90 facing north. That is the way sin() and
cos() count, not the way sprite directions do.

How it draws: a level is a set of flat-sided rooms called sectors, each with its own floor and
ceiling height. Sectors that touch are joined by portals. Every frame starts in the player's
sector and goes out through the portals it can see, noting down each wall, floor and sprite.
Then everything is drawn from far to near, so near things cover far ones. A whole costume can
be stamped that way without ever having to cut part of it off.

| Function | What it does |
| --- | --- |
| `sector3d.load_level(number)` | Starts a level. They count from 1, in the order of their file names. |
| `sector3d.level_count()` | How many levels the game has. |
| `sector3d.level_name()` | The name of the level being played. |
| `sector3d.set_view(bottom, how_many_columns)` | Sets where the picture ends and how many columns it has. Fewer columns are faster but blockier: 80 runs well on scratch.mit.edu, and 120 or 160 look sharper in TurboWarp. |
| `sector3d.update_level()` | Moves doors and crushers, and notices spikes and secrets. Call it once a frame. |
| `sector3d.at_exit()` | Whether the player is standing on the exit. |
| `sector3d.open_door()` | Opens a door within reach. Gives "opened", "locked" when it needs the key, "sealed" when the boss has to be beaten first, or "" when there is no closed door here. |
| `sector3d.distance_between(x1, y1, x2, y2)` | How far apart two places are. |
| `sector3d.move_to(s, x, y, radius)` | Tries to move a body from sector s to (x, y). When it fits, moved_x, moved_y and moved_sector say where it is now. |
| `sector3d.move_player(forward, left)` | Moves the player relative to the way they face, sliding along walls. Call it every frame, with 0 and 0 to stand still, so the view keeps gliding to the height of the floor. |
| `sector3d.turn_player(degrees)` | Turns the player. Positive numbers turn left. |
| `sector3d.line_of_sight(s, x1, y1, z1, x2, y2, z2)` | Whether nothing is in the way between two places. The first is in sector s. |
| `sector3d.add_sprite(kind, x, y)` | Adds something to the level and gives its number. It's drawn with the costume that has the same name as its kind. Gives -1 when the place is inside a wall. |
| `sector3d.remove_sprite(i)` | The other sprites keep their numbers, so this is safe inside a loop over them. |
| `sector3d.player_distance(i)` | How far sprite i is from the player. |
| `sector3d.can_see(i)` | Whether sprite i and the player can see each other. |
| `sector3d.move_sprite(i, dx, dy, radius)` | Moves a sprite, going round things in its way. False when it's stuck. |
| `sector3d.chase_player(i, speed)` | Moves sprite i towards the player. False when it is stuck. |
| `sector3d.aim()` | The nearest sprite in the middle of the view with sprite_target on, or -1. Walls block it. |
| `sector3d.render()` | Draws the level as the player sees it. Draw the HUD after it, on top. |
