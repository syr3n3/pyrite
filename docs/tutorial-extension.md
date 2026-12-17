# Make an extension

Make a small extension with a library and a block, pack it, and use it in a project. It takes about 20 minutes. [Making extensions](extensions.md) has everything extensions can hold.

## The folder

Make a folder called `stars` anywhere, with this inside:

```
stars/
  extension.json
  libraries/
    stars.py
```

## The library

A library is a Pyrite module, written like any other. Put this in `libraries/stars.py`:

```python
# A sky full of twinkling stars, drawn with the pen behind everything else.
#
#     import stars
#
#     stars.scatter(60)
#     while True:
#         erase_all()
#         stars.draw()

star_x = []
star_y = []

# Puts this many stars in random places.
def scatter(count):
    star_x.clear()
    star_y.clear()
    for i in range(count):
        star_x.append(pick_random(-240, 240))
        star_y.append(pick_random(-180, 180))

# Draws every star, some brighter than others, and puts the sprite back where it was.
@no_refresh
def draw():
    x = x_position()
    y = y_position()
    pen_up()
    for i in range(len(star_x)):
        set_pen_size_to(pick_random(1, 3))
        go_to_xy(star_x[i], star_y[i])
        pen_down()
        pen_up()
    go_to_xy(x, y)
```

## The description

`extension.json` says what the extension is and what it adds:

```json
{
  "format": 1,
  "id": "stars",
  "name": "Stars",
  "version": "1.0.0",
  "author": "Your name",
  "description": "A sky full of twinkling stars.",
  "licence": "CC0-1.0",
  "libraries": ["libraries/stars.py"],
  "blocks": [
    { "function": "stars.scatter", "label": "scatter stars", "inputs": ["how many"] },
    { "function": "stars.draw", "label": "draw the stars", "inputs": [] }
  ]
}
```

Each block is for one of the library's functions. `label` is what the block says, and `inputs` names each value the function takes, in order.

## Pack it

An extension is a zip file ending in `.pyrext`. Open the `stars` folder, select everything in it, right-click and choose **Send to**, then **Compressed (zipped) folder**. Rename the zip to `stars.pyrext`. Zipping the `stars` folder itself works too.

## Try it

In Pyrite, open **Extensions** and click **Install from a file**. Pick `stars.pyrext`. If something is wrong, such as a block for a function the library doesn't have, Pyrite says what, and installs nothing.

Make a project from **Blank 2D** and give Pyro this script:

```python
import stars

@when_flag_clicked
def sky():
    stars.scatter(60)
    while True:
        erase_all()
        stars.draw()
```

Press F5. Switch to **Blocks**: the calls say "scatter stars" and "draw the stars", and the **Extensions** category has both blocks to drag in.

## Change it

Change the library, raise the version to `1.0.1`, zip it again and install it. Pyrite keeps the newest version and won't install an older one over it. Projects that use the extension keep a copy in their `extensions` folder, so they keep working on computers without it.

When it's ready, share the `.pyrext` file anywhere. [Making extensions](extensions.md) explains templates, ready-made scripts, palettes, tilesets, pictures and sounds.
