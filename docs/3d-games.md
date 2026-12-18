# Making 3D games

Scratch has no 3D. Pyrite's `sector3d` library draws it anyway, with stamps and the pen, fast enough for scratch.mit.edu. Levels can have rooms of any shape, stairs, doors, secrets and enemies.

Start with the **3D Sector** template. It's a small game with everything on this page in it.

## The map editor

![The map editor](images/map.png)

Open a level under **Levels** in the Project panel. A level is a grid of cells. Each cell has a **material**, and `#` is solid rock.

- Choose a material on the right, then draw with **Paint** (B), **Draw a box** (R) or **Fill** (F). **Erase to rock** (E) takes cells away.
- The mouse wheel scrolls, Ctrl with the wheel zooms, and holding the middle button drags the map.
- Set the number of columns and rows at the top. The map grows on the right and at the bottom.
- The checks below the map say if something can't be reached or the player has no starting place.

## Materials

| Setting        | What it does                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Floor, Ceiling | Heights. A cell is 64 wide. The player can climb steps of 24 and needs 56 of headroom.                              |
| Wall texture   | Any image in `assets/textures`. It's scaled to 32 by 32 pixels.                                                     |
| Step texture   | For the front of a step up.                                                                                         |
| Colours, Light | Colours of floor and ceiling, and how bright the room is.                                                           |
| Door           | `normal` opens with a key press, `key` needs the key, `boss` needs the boss beaten, and `secret` looks like a wall. |
| Floor kind     | `spikes` and `crusher` hurt, `secret` counts as found, and `exit` ends the level.                                   |

## Things

**Things** (T) places the player, enemies, pickups and decorations. A thing's kind is any word you like. If the sprite has a costume with the same name, that's how it looks.

Your code decides what things do. They are in lists, side by side:

```python
for i in range(len(sector3d.sprite_kind)):
    if sector3d.sprite_kind[i] == "coin" and sector3d.player_distance(i) < 36:
        sector3d.remove_sprite(i)
        coins += 1
```

`key`, `boss` and `exit` have a meaning of their own in the level checks.

## The game loop

```python
# pyrite: sprite=Player
import sector3d

@when_flag_clicked
def play():
    hide()
    sector3d.load_level(1)
    while not sector3d.at_exit():
        if key_pressed("left arrow"):
            sector3d.turn_player(5)
        if key_pressed("right arrow"):
            sector3d.turn_player(-5)
        speed = 5 if key_pressed("up arrow") else 0
        sector3d.move_player(speed, 0)
        if key_pressed("space"):
            sector3d.open_door()
        sector3d.update_level()
        sector3d.render()
```

Draw your own things after `render()`, such as the health bar and the weapon. They end up on top.

## Enemies

`sector3d` has the parts: `can_see(i)`, `player_distance(i)`, `chase_player(i, speed)` and `aim()`, which finds what the player is pointing at. `scripts/enemies.py` in the template puts them together into an imp that waits, chases and bites.

## Try a place at once

Choose **Play from here** (P) and click a cell. The game starts there, so you don't have to walk through the whole level to test its last room.

## Keeping it fast

- Run `sector3d.set_view(-120, 80)` for 80 columns. More look better and cost more. 120 is fine in TurboWarp and in exported games.
- Small rooms are faster than one big hall, because walls hide what's behind them.
- Watch **Performance** while you play. The line shows how much time a frame has.
- Every wall texture becomes 160 costumes. The status bar shows how much they take. Four to eight textures are a good number.

## A bigger example

Crypt Run, in the examples, is a 3D game on `sector3d` with three levels, a revolver that has to be loaded, and three kinds of enemy, each in a few lines of `scripts/enemies.py`.
