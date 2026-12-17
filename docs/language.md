# The Pyrite language

Pyrite is Python, with the parts that Scratch has no way to run left out. This page has every rule. If you use something that isn't supported, the editor says so and suggests what to write instead.

## Scripts and their owners

The first line of a script says what it belongs to:

```python
# pyrite: sprite=Player
```

```python
# pyrite: stage
```

A sprite can have any number of scripts. They share their functions.

A script without such a line is a **module**. It belongs to nobody, and others use it with `import`. A module called `game.py` is used like this:

```python
import game

@when_flag_clicked
def start():
    game.coins = 0
```

Modules are the place for things several sprites need. Their names keep the module's name in front, so `game.coins` and `shop.coins` are different variables.

## Events

A function with an event above it runs when that event happens.

```python
# pyrite: sprite=Player

@when_flag_clicked
def start():
    show()

@when_key_pressed("space")
def jump():
    change_y_by(40)
```

Several functions can wait for the same event. They run side by side, as in Scratch. [All events](api.md#events) are in the API reference.

## Variables

A name at the top of a script is a variable for the whole project. It starts with that value every time the game starts.

```python
score = 0
name = "Pyro"
enemies = []
```

There are three special kinds:

```python
# Every sprite and every clone has its own.
hp: Local[int] = 3

# Shared between players over the internet. Numbers only, 10 in a project.
best: Cloud[int] = 0

# Keeps its value when the game starts again, as Scratch variables do.
coins: Saved[int] = 0
```

Inside a function, `global` comes before changing a project variable:

```python
def add_points(n):
    global score
    score += n
```

Names that are only used inside a function belong to it. Other functions can't see them.

Two things are different from Python, because of how Scratch works:

- **Locals are shared between runs of the same function.** If two clones run the same function at once and it waits in the middle, give each clone its own copy with `Local` at the top of the script.
- **A function that calls itself shares its locals with the inner call.** Its inputs are safe. Pyrite warns about this.

## Numbers, text and True

Scratch has numbers and text, and changes one into the other when needed. So `"5" + 1` would be 6 in Scratch. In Pyrite, `+` joins when one side is text, as you'd expect. Use `int()` or `float()` when text should count as a number.

`True` and `False` work everywhere. As in Python, 0, empty text and empty lists count as false.

Text in f-strings can be rounded: `f"{speed:.1f}"`.

Comparing text ignores capitals, because Scratch does. `"A" == "a"` is true.

## Lists

```python
items = ["key", "lamp"]

@when_flag_clicked
def start():
    items.append("rope")
    items.insert(0, "map")
    items.remove("lamp")
    say(items[0])
```

**Lists count from 0**, as in Python. Scratch counts from 1, so Pyrite adds one for you. You'll see that in the exported blocks. `items[-1]` is the last item.

These work: `append`, `insert`, `pop`, `remove`, `clear`, `index`, `extend` with a list written out, `len()`, `in`, `del items[0]`, and `for item in items:`.

Lists can't hold other lists. For a grid, use one long list and work out the place: `grid[row * width + column]`.

`load_list("assets/data/levels.csv")` at the top of a script fills a list from a CSV, JSON or `.npy` file when the game is built.

## Functions

```python
def distance_to(x, y):
    dx = x - x_position()
    dy = y - y_position()
    return math.sqrt(dx * dx + dy * dy)
```

Functions become custom blocks. They take inputs and can `return` something. Inputs have no default values, and they are passed in order, not by name.

Scratch can't hand a list to a function, so use the list's own name inside it. Every function can read every project list.

### `@no_refresh`

Scratch shows the screen again after each turn of a loop that moves or draws something. That is what makes a game loop run once a frame. When a function has a lot to do, put `@no_refresh` above it, and all of it happens at once:

```python
@no_refresh
def draw_map():
    for i in range(100):
        go_to_xy(i * 4 - 200, 0)
        stamp()
```

Don't use it for a loop that waits for something. The game would freeze, because nothing else can happen until the function ends.

### The game loop

```python
while True:
    move_player()
    draw_map()
```

You don't need `wait()` at the end. A loop that moves or draws waits for the next frame by itself, and `wait(0)` would make the game run at half speed.

## Loops and choices

`if`, `elif`, `else`, `while`, `for`, `break`, `continue` and `return` work as in Python. So does `x if test else y`.

`range()` takes one, two or three numbers. A `for` can also go through a list or the letters of a text.

Both sides of `and` and `or` are always worked out. In Python the second side can be skipped, so this needs care:

```python
# Reads items[0] even when the list is empty. Scratch gives "" then, and nothing breaks.
if len(items) > 0 and items[0] == "key":
    use_key()
```

## Maths

`math` and `random` have what Scratch can do: `sqrt`, `floor`, `ceil`, `sin`, `cos`, `tan`, `atan2`, `hypot`, `randint`, `uniform`, `choice` and more.

**Angles are in degrees**, as everywhere in Scratch. `math.sin(90)` is 1.

`round(2.5)` is 3. Python would say 2.

## Other sprites

Write a sprite's name to read from it or tell it what to do:

```python
if Enemy.x > 0:
    Enemy.hide()
    Enemy.say("You found me!")
```

You can also call a function from the other sprite's script: `Enemy.take_damage(5)`. Pyrite turns that into a message, and your script waits until the other sprite is done. Clones hear it too.

`Stage` works in the same way.

## Clones

```python
# pyrite: sprite=Enemy

speed: Local[int] = 2

@when_flag_clicked
def start():
    hide()
    for i in range(5):
        create_clone_of("myself")

@when_i_start_as_clone
def live():
    show()
    while True:
        move(speed)
        if touching("edge"):
            delete_this_clone()
```

## Animations

An animation is a named run of a sprite's costumes. Add one in the **Animations** part of the Inspector: pick its frames, how many frames a second it plays, and how it plays: round and round, once, back and forth, or only when a script moves it on.

```python
# pyrite: sprite=Hero

@when_flag_clicked
def start():
    while True:
        if key_pressed("right arrow"):
            play_animation("run")
        else:
            play_animation("idle")

@when_key_pressed("space")
def jump():
    play_animation("jump")

@when_animation_finished("jump")
def landed():
    play_animation("idle")
```

`play_animation()` doesn't start again when that animation is already playing, so it can go in a loop like this. Every clone plays its own animations, and `@when_animation_finished` runs in the clone whose animation finished. Animations keep time by the clock, so they play at the same speed when the game slows down. See [Animation](api.md#animation) for every function.

## What Pyrite leaves out

| Python                          | Write this instead                                                |
| ------------------------------- | ----------------------------------------------------------------- |
| `class`                         | Modules, and lists side by side: `enemy_x`, `enemy_hp`            |
| Dictionaries                    | Two lists, one for keys and one for values                        |
| `a, b = b, a`                   | One line for each variable                                        |
| `items[1:3]`                    | A loop over the places you need                                   |
| `[x * 2 for x in items]`        | A loop with `append()`                                            |
| `try`                           | An `if` that checks first                                         |
| `with`, `lambda`, `yield`       | Plain functions                                                   |
| Other modules, such as `pygame` | The [API reference](api.md) and the [libraries](api.md#libraries) |

## Blocks without a Python name

Imported projects can have blocks that Pyrite has no name for, such as those of the Music extension. They look like this, and work as before:

```python
scratch_block("music_restForBeats BEATS=number", 0.25)
```
