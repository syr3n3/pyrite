# Tutorial

This tour goes through all of Pyrite once, and makes a small game on the way. It takes about 20 minutes.

[Watch the video](images/tutorial.mp4)

## The main page

![The main page with recent projects and the form for a new one](images/hub.png)

Pyrite starts here, and the house button in the editor brings you back.

- **Projects** lists what you worked on last and makes new projects. Right-click a project to find its folder.
- **Examples** has three finished games. Opening one makes a copy, so you can't break anything.
- **Learn** has these pages.
- **What's new** says what changed in each version, and whether a newer one is ready.

![The examples, each with a picture](images/examples.png)

## Make a project

1. Choose **Blank 2D**.
2. Type `CoinCatcher` as the project name.
3. Press **Create project**.

A project is a normal folder with your scripts, pictures and sounds in it. You can put it on GitHub, copy it to another computer or send it to a friend.

## Find your way around

![The editor with the project panel, a script, the preview and the panel at the bottom](images/editor.png)

- **Project**, on the left, lists your sprites, scripts and files. Double-click one to open it. Right-click for more.
- **The middle** has what you opened, in tabs.
- **Preview**, on the right, is the game. Click it once so it gets the keyboard.
- **Inspector**, below the preview, changes the sprite you selected.
- **The bottom** has problems in your code, output, variables and speed.

Drag the line between two panels to resize them, and double-click it to put it back. The three buttons at the top right hide and show the panels. The mouse wheel scrolls whatever is under the mouse, and Ctrl with the wheel zooms blocks and maps.

Press **F5** to play. Pyro says hello, and the left and right arrow keys move it. Press **Shift+F5** to stop.

## Write some Python

Double-click `pyro.py` and replace everything in it with this:

```python
# pyrite: sprite=Pyro

SPEED = 5

@when_flag_clicked
def walk():
    while timer() < 30:
        if key_pressed("right arrow"):
            change_x_by(SPEED)
        if key_pressed("left arrow"):
            change_x_by(-SPEED)
        if key_pressed("up arrow"):
            change_y_by(SPEED)
        if key_pressed("down arrow"):
            change_y_by(-SPEED)
```

The first line says which sprite the script belongs to. `@when_flag_clicked` starts the function when the game starts. The loop runs once for every frame, 30 times a second, for 30 seconds.

Suggestions appear while you type. Enter takes one. Hold the mouse over any name to see what it does and which block it becomes.

![The block and explanation for change_x_by, shown under the mouse](images/hover.png)

Press F5 and walk around.

## See it as blocks

![The same script as blocks and Python, side by side](images/split.png)

Press **Split** above the script. The blocks and the Python are the same script, and you can change either one.

Try it. Change the `5` in the first block to `8` and watch the Python follow. Drag blocks in from the left, drag them around, and delete them with the Delete key. Ctrl+Z undoes both sides.

## Add a coin

1. Press **+** at the top of the Project panel and choose **Sprite...**
2. Call it `Coin` and press **Add**.

A sprite starts with a simple costume. To use your own picture, drag an image file from Explorer onto the sprite. Sounds work the same way.

Replace what's in `coin.py`:

```python
# pyrite: sprite=Coin
import random

score = 0

@when_flag_clicked
def play():
    global score
    show_variable("score")
    while timer() < 30:
        if touching("Pyro"):
            score += 1
            go_to_xy(random.randint(-200, 200), random.randint(-140, 140))
    say(f"Time's up! You caught {score}.")
```

Every script can read `score`. A function that changes it needs `global score` first, as in any Python.

Press F5 and catch some coins. You just made a game.

## Change a sprite without code

Click **Coin** in the Project panel. The Inspector shows its position, size, direction and costume. Set the size to 60 and play again.

## Draw your own sprites

![The art editor with the hero's costume and a second frame](screenshots/art-editor-light.png)

Open the **+** menu in the Project panel and pick **Pixel art...**. Give the drawing a name and a size, and choose **Pyro** under **Costumes for**.

Draw with the pencil, or press L, R and O for lines, boxes and circles. Left click uses the first colour and right click the second. Add a frame below the picture to make an animation, and set how long each frame shows.

Press Ctrl+S. Every frame becomes a costume of Pyro, and the frames together become an animation with the drawing's name, so `play_animation("drawing")` plays it. To change a costume you already have, right-click it and choose **Edit as pixel art**.

Already have a sprite sheet? Right-click a sprite's **Costumes** and choose **Slice a sprite sheet...**. Pyrite guesses the grid from the picture. Click a frame to leave it out, then make costumes, an animation or a pixel art file from the rest.

![The sprite sheet slicer with the grid found and one frame left out](screenshots/slicer-light.png)

Each pixel you draw covers 2 by 2 pixels on the stage. **Build settings** has the size for the whole project, and the art editor's **Drawn at** changes it for one drawing.

## When something goes wrong

![The Problems tab pointing at a misspelled name](images/problems.png)

Misspell something on purpose, such as `chnge_x_by(SPEED)`. It's underlined, and **Problems** says what's wrong, often with a fix to click. Double-click a problem to go there.

While the game runs:

- **Output** shows what `print()` writes, and warnings such as reading past the end of a list.
- **Variables** shows every value as it changes.
- **Performance** shows whether the game keeps up with its frame rate.

The bug button above the preview turns the extra checks off. Big games then run at full speed.

## Use a library

Some code comes ready made. Add this to `coin.py`, below `import random`:

```python
import text
```

And put this inside the `while` loop:

```python
erase_all()
text.draw(f"TIME {round(30 - timer())}", -230, 165)
```

There are libraries for text, menus, tile maps, save codes, leaderboards and 3D. They are listed in the [API reference](api.md#libraries).

## Draw levels with tiles

![The tilemap editor with the platformer's first level and its markers](screenshots/tilemap-light.png)

Open the **+** menu and pick **Tilemap...**. Import a picture of tiles, choose their size, and how many columns and rows the map has.

Paint tiles from the palette on the right, or drag a box with R. The **Collision** layer marks cells as solid, one-way, a hazard or a ladder; nothing on it is drawn in the game. **Markers** say where the player starts and where enemies and items go.

Click **Tileset** to tag tiles, so a solid tile is solid wherever it's painted, and to make autotile groups. Painting with a group picks the right edge or corner piece for every cell.

![The tileset editor with tags on the ground and spikes](screenshots/tileset-light.png)

A game loads the map by name and asks it about places:

```python
import tilemap

tilemap.load("level-1")
go_to_xy(tilemap.start_x(), tilemap.start_y())
if tilemap.is_hazard(x_position(), y_position() - 20):
    say("Ouch!")
```

`tilemap.draw()` stamps the tiles the camera sees. The [API reference](api.md#tilemap) has the rest.

## Make sounds and music

![The sound effect maker on a power-up sound](screenshots/sounds-light.png)

Open the **+** menu and pick **Sound effect...**. Click a kind of sound, like Jump or Coin, and each click makes a new one of that kind. The sliders change its pitch, wobble, volume and tone. **Add to** puts it on a sprite or the stage. The **Library** tab has 40 ready-made effects and 10 music loops.

**Music...** makes a song in the music editor. Click on the grid to add notes and drag to make them longer. A drum track is a grid of hits. Each song has up to 8 tracks, played by 10 instruments and a drum kit.

![The music editor with the adventure loop](screenshots/music-light.png)

Every time you save, the song becomes a sound file. Click **Add as a sound** to give it to a sprite, and play it like any other sound:

```python
@when_flag_clicked
def music():
    while True:
        play_sound_until_done("adventure")
```

Everything the sound tools make, and everything in the library, is yours to use however you like (CC0).

## Keep things in the backpack

![The backpack with a sprite, a costume and a script, beside the ready-made scripts](screenshots/backpack-light.png)

The **Backpack** tab, at the bottom, holds things to use again in any of your projects. Drag a sprite, script, costume or sound into it from the project, or right-click one and choose **Put in backpack**. For a few lines of code, select them and right-click in the code editor.

To use something, drag it onto the project or click its **+**. A sprite comes with its costumes, sounds and scripts. Costumes and sounds go to the selected sprite, and code goes in where the cursor is.

Beside it are **ready-made scripts**: top-down and platformer movement, health and lives, coins and score, an enemy patrol, dialogue, a camera that follows the player, save codes and a title menu. The numbers that control how they feel are at the top of each one, ready to change. Movement and the patrol go on the selected sprite. The others are modules, which any script can use with `import`, like `import health`.

## Add extensions

![The Extensions window with the Weather extension installed](screenshots/extensions-light.png)

Extensions add libraries, blocks, templates, scripts, palettes, tilesets, pictures and sounds. Click **Extensions** on the main page, or the puzzle piece at the top right of the editor, then **Install from a file** and pick a `.pyrext` file. The window lists everything an extension adds and where to find it. Its blocks are in the **Extensions** category of the blocks view, and its templates are under **New project**.

Extensions never run JavaScript. To make your own, see [Making extensions](extensions.md).

## Make levels for a 3D game

![The map editor with a level made of rooms and doors](images/map.png)

Go back to the main page and make a project from **3D Sector**. Open `1-ember-keep.map` under **Levels**.

Pick a material on the left and draw with **Paint** or **Draw a box**. Doors are materials too. Place enemies and pickups with **Things**. Then choose **Play from here** and click a cell to start the game right there.

![The game running from the cell that was clicked](images/3d.png)

There is more in [Making 3D games](3d-games.md).

## Share your game

Open the **Build** menu.

- **Export for Scratch** makes an `.sb3` file. On scratch.mit.edu, make a project and choose File, then "Load from your computer".
- **Export web page** makes one `.html` file that plays in any browser.
- **Export Windows game** makes an `.exe` for people without Scratch or Pyrite.

![The summary after an export, with the size of the game](images/export.png)

[Exporting](exporting.md) explains the settings.

## Good to know

- Pyrite saves by itself a few seconds after you stop typing, and Ctrl+S saves now. If the computer crashes, it offers your work back next time.
- **Ctrl+Shift+P** finds any command by name, and **Ctrl+P** any file.
- Ctrl and **+** makes everything larger.
- Pyrite updates itself from GitHub. When a new version is ready, a button at the bottom offers to restart. It also installs when you close Pyrite. You can switch this off in Settings.

![Settings, with the theme, sizes and updates](images/settings.png)

Next, read [Getting started](getting-started.md) to take a finished game apart, or look things up in [The Pyrite language](language.md).
