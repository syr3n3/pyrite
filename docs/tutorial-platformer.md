# Make a platformer

Start from the platformer template, change how it feels, redraw a level, and add one of your own. It takes about 30 minutes.

## Make the project

On the main page, click **New project**, pick **2D Platformer** and click **Next**. Choose whether there are coins and slimes, how many lives and levels, whether there is music, and how hard it is. **Art** offers the finished pictures, or plain outlines to draw over. Click **Create**.

Press F5. Run with the arrow keys or A and D, and jump with Space, W or the up arrow. Holding jump longer jumps higher. Reach the flag at the end of each level.

## Change how it feels

Open `hero.py`. The numbers at the top decide how the hero moves:

```python
RUN_SPEED = 4.5           # the fastest the hero runs
ACCELERATION = 0.9        # speed gained each frame a direction is held, on the ground
GRAVITY = 0.75            # pulls the hero down a little more every frame
JUMP_STRENGTH = 11.5      # speed upwards at the start of a jump
JUMP_CUT = 0.4            # letting go of jump on the way up keeps this much of the speed
COYOTE_FRAMES = 6         # a jump still works this many frames after running off an edge
JUMP_BUFFER_FRAMES = 6    # a jump pressed this many frames before landing happens on landing
```

Try `GRAVITY = 0.4` and `JUMP_STRENGTH = 9` for a jump on the moon, then press F5. Coyote frames and the jump buffer are why jumps feel fair: a jump pressed a moment too late or too early still happens. Set both to 0 to feel the difference.

`settings.py` holds the choices from when you made the project. Change `LIVES` or `DIFFICULTY` there at any time.

## Redraw a level

Open **Levels** in the Project panel and double-click **level-1**.

![The tilemap editor with the platformer's first level and its markers](screenshots/tilemap-light.png)

The map has three layers: **back** for bushes and flowers, **ground**, and **things** for checkpoints and the flag. Click **ground**, then the **ground** autotile group under **Tiles**, and paint a hill. Every cell picks its own grass edge or corner. Right click erases, so dig a pit too. The **bricks** group makes platforms the same way.

Spikes are a tile tagged `hazard`, so painting them anywhere makes that place hurt. The flag is tagged `goal` and the checkpoint `checkpoint`; the hero's script looks for those tags.

Coins and slimes are markers. Click **Markers**, pick **Item**, type `coin` in **Name for new markers**, and click where a coin goes. Pick **Enemy** and the name `slime` for slimes. The player marker is where the hero starts.

Press Ctrl+S and F5 to play your version.

## Add a level

Open the **+** menu and pick **Tilemap...**. Name it `level-6`, choose the **platformer** tileset, and make it 60 columns by 12 rows.

Paint the ground along the bottom rows, some platforms and gaps, and put the flag near the end on a layer above the ground. Add a player marker at the start.

The game plays `level-1`, `level-2` and so on, up to the number in `settings.py`. Change it to 6:

```python
LEVELS = 6
```

## Make it look like yours

The hero, slimes, coins and tiles are pixel art in the **Art** folder. Open `hero-run.pyart` and change the colours, or load another palette from the **Colours** panel to recolour everything at once. Saving updates the costumes and animations. [Draw and animate a character](tutorial-character.md) goes further.

## Share it

Open the **Build** menu and **Export for Scratch**, or as a web page or a Windows game. [Exporting](exporting.md) has the details.
