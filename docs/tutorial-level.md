# Build a level with tiles

Draw some tiles, make a level from them, and write a player who walks, jumps and climbs it. It takes about 30 minutes.

## Draw the tiles

Make a project from **Blank 2D**. Open the **+** menu and pick **Pixel art...**. Name it `tiles`, make it 64 by 16, and choose **No sprite, just pictures**.

That is room for four tiles of 16 by 16. Set **Drawn at** to **1×**, as the map makes the tiles bigger itself. Then draw, left to right:

1. Ground: brown, with a strip of grass on top.
2. A brick.
3. Spikes.
4. A ladder.

Press Ctrl+S. The picture is saved as `assets/art/tiles.png`.

## Make the map

Open **+** and pick **Tilemap...**. Name it `level`, pick `art/tiles.png` under **Picture of tiles**, set **Tile size** to 16, and make it 30 columns by 12 rows. Click **Create**.

![The tilemap editor with the platformer's first level and its markers](screenshots/tilemap-light.png)

## Say what the tiles do

Click **Tileset**. Click the ground and choose `solid` under **Tags**, then the brick `solid` too, the spikes `hazard` and the ladder `ladder`. A tag goes wherever its tile is painted.

![The tileset editor with the spikes picked](screenshots/tileset-light.png)

Ground looks better when its edges are drawn differently from its middle. An **autotile group** does that: draw a block of edge and corner pieces in your picture, 3 by 3, 4 by 4 or 8 by 6, and make a group from it here. Painting with the group then picks the right piece for every cell. The platformer template's tileset has all three, to copy from.

## Paint the level

Go back to the map. A new map has two layers: **background**, for things that are only for looks, and **art**, for the level itself. Click **art**, pick the ground and paint along the bottom rows with **Paint**, or drag a **Box**. Add some bricks to jump on, spikes in a gap, and a ladder up to a high ledge. Right click erases.

The **Collision** layer can mark cells solid or deadly whatever tile is there, and isn't drawn in the game.

Click **Markers**, pick **Player**, and click where the player starts. Press Ctrl+S.

## Play it

Replace Pyro's script with this:

```python
# pyrite: sprite=Pyro
# Walks with the arrow keys, jumps with up, climbs ladders, and starts again on spikes.
import tilemap

SPEED = 3
GRAVITY = 0.8
JUMP = 11
# Pyro's body, in steps.
WIDTH = 20
HEIGHT = 24

pyro_x = 0
pyro_y = 0
speed_y = 0

def fits(x, y):
    return not tilemap.is_blocked(x, y, WIDTH, HEIGHT)

@no_refresh
def walk_and_jump():
    global pyro_x, pyro_y, speed_y
    if key_pressed("right arrow") and fits(pyro_x + SPEED, pyro_y):
        pyro_x += SPEED
    if key_pressed("left arrow") and fits(pyro_x - SPEED, pyro_y):
        pyro_x -= SPEED
    if tilemap.is_ladder(pyro_x, pyro_y):
        speed_y = 0
        if key_pressed("up arrow") and fits(pyro_x, pyro_y + SPEED):
            pyro_y += SPEED
        if key_pressed("down arrow") and fits(pyro_x, pyro_y - SPEED):
            pyro_y -= SPEED
        return
    if key_pressed("up arrow") and not fits(pyro_x, pyro_y - 1):
        speed_y = JUMP
    speed_y -= GRAVITY
    # One step at a time, so Pyro stops right against floors and ceilings.
    step = 1 if speed_y > 0 else -1
    for i in range(round(abs(speed_y))):
        if fits(pyro_x, pyro_y + step):
            pyro_y += step
        else:
            speed_y = 0
            break

@when_flag_clicked
def play():
    global pyro_x, pyro_y
    tilemap.load("level")
    pyro_x = tilemap.start_x()
    pyro_y = tilemap.start_y()
    while True:
        walk_and_jump()
        if tilemap.is_hazard(pyro_x, pyro_y):
            pyro_x = tilemap.start_x()
            pyro_y = tilemap.start_y()
        erase_all()
        tilemap.look_at(pyro_x, pyro_y)
        tilemap.draw()
        tilemap.put_at(pyro_x, pyro_y)
```

Press F5. The camera follows Pyro once the level is wider than the stage.

- `tilemap.load()` loads a map by its name.
- `tilemap.is_blocked()` says whether a box would touch a solid tile, so movement can stop before it.
- `tilemap.is_hazard()` and `tilemap.is_ladder()` read the tags.
- `tilemap.draw()` stamps the tiles the camera sees, and `tilemap.put_at()` puts the sprite in the right place on the stage.

Markers for enemies and items are read with `tilemap.marker_count()`, `tilemap.marker_x()` and `tilemap.marker_y()`. The [API reference](api.md#tilemap) has every function, and the platformer template uses most of them.
