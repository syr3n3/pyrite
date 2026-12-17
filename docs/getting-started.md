# Getting started

In ten minutes you'll play a finished game, read how it works and change it.

## Install Pyrite

Open PowerShell (press Start, type `powershell`, press Enter), paste this line and press Enter:

```powershell
irm https://raw.githubusercontent.com/syr3n3/pyrite/main/install.ps1 | iex
```

Pyrite opens when it's done. Or download `Pyrite-Setup` from the [releases page](https://github.com/syr3n3/pyrite/releases/latest) and open it. Windows may say it doesn't know the program, because Pyrite isn't signed with a paid certificate. Choose **More info**, then **Run anyway**.

## Open Rocket Shooter

On the main page, choose **Examples** and open **Rocket Shooter**. Press **F5** and click the preview. Space starts the game.

W speeds up, S brakes, A and D turn, and Space fires.

## How it works

The game has four sprites, and each has its own script.

| Script      | What it does                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `game.py`   | Holds the score and whether a game is being played. It belongs to no sprite, so any script can `import game`. |
| `screen.py` | Writes the score and messages, and starts each game.                                                          |
| `rocket.py` | Flies the rocket.                                                                                             |
| `bullet.py` | Fires. Every shot is a clone.                                                                                 |
| `rock.py`   | Keeps three rocks in the air. Every rock is a clone too.                                                      |

`screen.py` starts a game by sending a message:

```python
broadcast("start")
```

The other sprites wait for it:

```python
@when_i_receive("start")
def fly():
    while game.playing:
        ...
```

That is how most Pyrite games are built: one sprite decides, and the others listen.

## Change it

Try these one at a time, and press F5 after each.

**A faster rocket.** In `rocket.py`, change `TOP_SPEED = 9` to `TOP_SPEED = 14`.

**More rocks.** In `rock.py`, change `range(3)` to `range(6)`.

**Two bullets at once.** In `bullet.py`, change the wait from `0.25` to `0.1`.

**More points for small rocks.** In `rock.py`, replace `game.hit_rock()` with this:

```python
game.hit_rock()
if size() < 85:
    game.hit_rock()
```

## Put it on Scratch

Choose **Build**, then **Export for Scratch**. On scratch.mit.edu, make a new project and choose File, then "Load from your computer". The game is now made of normal Scratch blocks, and you can share it like any project.

## What next

- The [tutorial](tutorial.md) shows the whole editor and makes a game from nothing.
- If you know Scratch, [From Scratch to Python](from-scratch.md) shows both side by side.
- The other project templates are small games to build on: a top-down game, a platformer and a 3D game.
