# User guide

Every part of Pyrite, one tool at a time. To make something from start to finish, follow one of the tutorials instead, starting with [Your first game](tutorial.md).

## The main page

![The main page, with templates and examples](images/hub.png)

**New project** starts a project from a template: Blank 2D, 2D Top-down, 2D Platformer or 3D Sector, and any that extensions add. Templates with choices ask them next, such as how many lives, whether there is music, and how hard the game is. The choices end up in `scripts/settings.py`, where they can be changed at any time.

**Examples** are finished games to play and take apart. **Learn** is this help. **Extensions** opens the [extensions window](#extensions).

## The editor

![The editor with code, the preview and the Inspector](images/editor.png)

- The **Project** panel on the left lists the stage and sprites, scripts, levels, art, music and assets. The **+** at the top adds sprites, scripts, pixel art, sprite sheets, tilemaps, sound effects and music. Right-click anything for what can be done with it.
- The middle shows the files you open, in tabs.
- **Preview** on the right runs the game. **Inspector** below it shows what is selected: a sprite's position, size, costumes and animations, or the stage's.
- The tabs at the bottom are **Problems**, **Output**, **Variables**, **Performance** and **Backpack**.

The buttons at the top right hide and show each panel. **Ctrl+Shift+P** finds any command by name, and **Ctrl+P** any file.

## Code and blocks

![Python and blocks side by side](images/split.png)

Scripts are Python. A script that starts with `# pyrite: sprite=Hero` belongs to that sprite, and `# pyrite: stage` to the stage. A script without one is a module other scripts can `import`.

The code editor completes names as you type, shows what a block does when you rest the mouse on it, and underlines mistakes as you make them. **Python**, **Split** and **Blocks** at the top choose how a script is shown. Blocks and Python are the same script: change either and the other follows. Drag blocks in from the categories on the left. **My Blocks** has your own functions, and **Extensions** the blocks extensions add.

## Sprites, costumes and sounds

Select a sprite to change it in the Inspector. Add costumes and sounds by right-clicking its **Costumes** or **Sounds**, or by dragging files onto it. Rename one with F2. Scripts use the names: `switch_costume_to("hero-run-1")`, `start_sound("jump")`.

## Animations

![An animation open in the Inspector](screenshots/animations-light.png)

A sprite's animations are in the Inspector. **Add an animation**, give it a name, and add frames from the sprite's costumes. **Frames per second** sets its speed, and **Plays** how:

- **Loop** goes back to the first frame after the last.
- **Once** stops on the last frame.
- **Back and forth** plays forwards, then backwards, then forwards again.
- **Manual** changes frame only when a script calls `set_animation_frame()`.

Scripts play them by name. Asking for the animation that is already playing lets it carry on, so it is safe to do every frame:

```python
if speed_x != 0:
    play_animation("run")
else:
    play_animation("idle")

@when_animation_finished("land")
def landed():
    play_animation("idle")
```

`animation_finished()`, `current_animation()` and `animation_frame()` say what is showing. Saving pixel art with more than one frame makes an animation for you.

## Pixel art

![The art editor with the hero's run and the frame before showing faintly](screenshots/art-editor-light.png)

**+**, then **Pixel art...**, makes a `.pyart` drawing. Choose a size, and under **Costumes for** the sprite it is for, or **No sprite, just pictures**.

- The tools are **Pencil** (B), **Eraser** (E), **Fill** (G), **Line** (L), **Rectangle** (R), **Ellipse** (O), **Select**, **Move** (V) and **Pick a colour**. Left click uses the first colour and right click the second; X swaps them.
- **Mirror across** and **Mirror down** draw both sides at once.
- Frames are along the bottom. **Add a frame**, **Copy this frame**, and set how long each shows. **Show the frame before, faintly** helps to draw movement.
- Layers are on the right, with their opacity. Hidden layers aren't saved into the pictures.
- The palette is on the right too. Click **Change** to change a colour everywhere it is used. **Load a palette** reads a `.gpl`, `.hex` or picture and recolours the drawing to it, colour for colour, and extensions can add palettes to choose from. New drawings use the Pyrite 32 palette.

Saving makes a picture for every frame in `assets/art`, the sprite's costumes, and an animation named after the drawing. Each pixel covers 2 by 2 pixels on the stage, so the pictures stay sharp; **Build settings** sets this for the project, from 1 to 4, and **Drawn at** for one drawing. To redraw a costume you already have, right-click it and choose **Edit as pixel art**.

The templates' characters and tiles are pixel art like this, in their `art` folder, ready to change.

## Sprite sheets

![The sprite sheet slicer with the grid found and one frame left out](screenshots/slicer-light.png)

**+**, then **Frames from a sprite sheet...**, or right-click a sprite's **Costumes** and **Slice a sprite sheet...**. Pyrite guesses the grid from the picture; change the frame size, margin and spacing if it guessed wrong, or give rows and columns. Click a frame to leave it out. Then make costumes, an animation, or a pixel art file from the frames that are left.

## Tilemaps

![The tilemap editor with the platformer's first level and its markers](screenshots/tilemap-light.png)

**+**, then **Tilemap...**, makes a map. Pick a tileset, or import a picture of tiles and choose their size, then the number of columns and rows.

- **Paint**, **Box**, **Fill**, **Erase** and **Pick up** work on the selected layer. Right click erases.
- **Layers** are drawn bottom to top, such as a background, the ground, and things in front. Add, rename, hide and reorder them on the right.
- **Collision** marks cells as solid, one-way, a hazard or a ladder, whatever tiles are there. It isn't drawn in the game.
- **Markers** say where the player starts and where enemies and items go. Pick the kind and type a name, such as "slime" or "coin".

![The tileset editor with the spikes picked](screenshots/tileset-light.png)

**Tileset** opens the tileset. Tag tiles to say what they do: `solid`, `one-way`, `hazard`, `ladder`, or a tag of your own, like `checkpoint`. A tagged tile does that wherever it is painted.

**Autotile groups** make painting edges automatic. A group is a block of tiles in the picture, in one of three layouts:

- **9 tiles**, 3 by 3: the corners, edges and middle of a box.
- **16 tiles**, 4 by 4: one for every mix of the four sides.
- **47 tiles**, 8 by 6: every mix of sides and corners, for ground with inside corners too.

Paint with a group and each cell picks the right piece from its neighbours. The platformer template has all three.

A game loads a map by name and asks about places on it:

```python
import tilemap

tilemap.load("level-1")
go_to_xy(tilemap.start_x(), tilemap.start_y())
if tilemap.is_hazard(x_position(), y_position() - 20):
    say("Ouch!")
```

`tilemap.draw()` stamps the tiles the camera sees, and `tilemap.look_at()` moves the camera. The [API reference](api.md#tilemap) has the rest, and [Build a level with tiles](tutorial-level.md) puts it together.

## Sound effects

![The sound effect maker on a power-up sound](screenshots/sounds-light.png)

**+**, then **Sound effect...**. Click a kind of sound, such as Jump, Coin or Explosion, and each click makes a new one of that kind. The sliders change its wave, pitch, slide, wobble, volume and length. **Add to** puts it on a sprite or the stage. The **Library** tab has 40 ready-made effects and 10 music loops.

## Music

![The music editor with the adventure loop](screenshots/music-light.png)

**+**, then **Music...**, makes a `.pysong`. Each song has up to 8 tracks, each played by one of 10 instruments or the drum kit. Click on the grid to add a note and drag to make it longer; **New notes** sets their length. **Tempo** and **Bars** set the speed and length, and **Loop** makes the end run smoothly into the start.

Every save writes the song as a sound in `assets/music`. Add it to a sprite and play it like any other sound. Everything the sound tools make is yours to use however you like (CC0).

## The backpack and ready-made scripts

![The backpack with a sprite, a costume and a script, beside the ready-made scripts](screenshots/backpack-light.png)

The **Backpack** tab holds things to use again in any project. Drag a sprite, script, costume or sound into it, or right-click one and choose **Put in backpack**. For a few lines of code, select them and right-click in the code editor. Drag something out onto the project, or click its **+**: a sprite comes with its costumes, sounds and scripts, costumes and sounds go to the selected sprite, and code goes in at the cursor.

Beside it are **ready-made scripts**: top-down and platformer movement, health and lives, coins and score, an enemy patrol, dialogue, a camera that follows the player, save codes and a title menu. The numbers that change how they feel are at the top of each. Movement and the patrol go on the selected sprite; the others are modules, used with `import`.

## Extensions

![The Extensions window with the Weather extension installed](screenshots/extensions-light.png)

Extensions add libraries, blocks, templates, ready-made scripts, palettes, tilesets, pictures and sounds. Open **Extensions** from the main page, or the puzzle piece at the top right of the editor, and **Install from a file**. The window lists what each one adds and where to find it, with **+** to add its pictures and sounds to the selected sprite.

Turn an extension off with **On in every project**, or **Remove** it. A project that uses an extension keeps a copy in its `extensions` folder, so it still opens and builds on other computers, and after the extension is removed. Extensions can't run JavaScript. To make one, see [Making extensions](extensions.md).

## 3D levels

![The map editor with a level made of rooms and doors](images/map.png)

Projects from **3D Sector** have `.map` levels under **Levels**. Pick a material on the left and draw with **Paint** or **Draw a box**; doors are materials too. Place enemies and pickups with **Things**. **Play from here** starts the game from the cell you click. [Making 3D games](3d-games.md) explains the rest.

## Running and checking

![The Problems tab pointing at a misspelled name](images/problems.png)

F5 runs the game in the Preview, and Shift+F5 stops it. **Problems** lists mistakes, often with a fix to click; double-click one to go there. While the game runs:

- **Output** shows what `print()` writes, and warnings, such as reading past the end of a list.
- **Variables** shows every value as it changes.
- **Performance** shows whether the game keeps up with its frame rate.

The bug button above the Preview turns these checks off, so big games run at full speed.

## Building and sharing

![The summary after an export, with the size of the game](images/export.png)

The **Build** menu exports the game for Scratch (`.sb3`), as one web page (`.html`), or as a Windows game (`.exe`). **Build settings** has the frame rate, the pixel art size, and Scratch's limits. [Exporting](exporting.md) explains each.

## Settings

![Settings, with the theme, sizes and updates](images/settings.png)

The gear at the top right has the theme, text sizes, and updates. Pyrite saves by itself a few seconds after you stop typing, and Ctrl+S saves now. If the computer crashes, Pyrite offers your work back next time.
