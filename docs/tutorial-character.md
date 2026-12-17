# Draw and animate a character

Draw a character in the pixel art editor, give it a walk, and play it from code. It takes about 20 minutes.

## Start a drawing

Make a project from **Blank 2D**. Open the **+** menu in the Project panel and pick **Pixel art...**. Name it `pyro-walk`, make it 16 by 16, and choose **Pyro** under **Costumes for**.

![The art editor with the hero's run and the frame before showing faintly](screenshots/art-editor-light.png)

The drawing is big in the middle, with the tools above it:

- **Pencil** (B) draws with the first colour on the left button and the second on the right. X swaps them.
- **Fill** (G) fills an area, **Line** (L), **Rectangle** (R) and **Ellipse** (O) draw shapes, and **Eraser** (E) rubs out.
- **Mirror across** draws both halves of a face or body at once.

Draw your character standing, facing right, with its feet on the bottom row. A dark outline round it makes it stand out on any background.

## Make it walk

A walk needs a few frames. Under the drawing, click **Copy this frame** and move the legs a little: one forward, one back. Turn on **Show the frame before, faintly** to see the last frame behind the new one.

Make four frames: legs apart, legs passing, legs apart the other way, legs passing again. Click the play button under the drawing to watch it. **Shows for** sets how long each frame shows, in milliseconds; around 120 is a brisk walk.

Press Ctrl+S. Pyrite makes the costumes `pyro-walk-1` to `pyro-walk-4` for Pyro, and an animation called `pyro-walk`.

## Play it from code

Replace Pyro's script with this:

```python
# pyrite: sprite=Pyro
# Walks with the arrow keys, and only moves its legs while walking.

SPEED = 3

@when_flag_clicked
def walk():
    set_rotation_style("left-right")
    while True:
        if key_pressed("right arrow"):
            point_in_direction(90)
            change_x_by(SPEED)
            play_animation("pyro-walk")
        elif key_pressed("left arrow"):
            point_in_direction(-90)
            change_x_by(-SPEED)
            play_animation("pyro-walk")
        else:
            # Standing still: the first frame, and no more walking.
            set_animation_frame(0)
            stop_animation()
```

Press F5 and walk. `play_animation()` is safe to call every frame: when the animation is already playing it carries on.

## Animations that play once

Select Pyro and look at **Animations** in the Inspector. **Plays** says how an animation plays: **Loop**, **Once**, **Back and forth**, or **Manual**.

Draw a `pyro-wave` with three frames, set it to **Once**, and play it when Space is pressed. When it ends, Pyrite runs any `@when_animation_finished` for it:

```python
@when_key_pressed("space")
def wave():
    play_animation("pyro-wave")

@when_animation_finished("pyro-wave")
def waved():
    say_for_secs("Hello!", 1)
```

`animation_finished()` says the same thing inside a loop. **Manual** animations only change when a script calls `set_animation_frame()`, which suits things like a health bar or a jump that shows rising, peak and falling frames.

## Colours and size

The palette is in **Colours**, on the right. Click a colour and **Change** to change it everywhere it is used. **Load a palette** recolours the whole drawing to another palette, colour for colour, so the same character can come in other colours.

Each pixel you draw is 2 by 2 pixels on the stage, so the pictures stay sharp in Scratch. **Drawn at** changes that for this drawing, and **Build settings** for the whole project.
