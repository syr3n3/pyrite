# Plan for Pyrite 0.2

The goal of this round: every tool needed to make a game, in one place, and everything exports cleanly to Scratch (`.sb3`), a web page and a Windows program. Decisions made on the way go in [decisions.md](decisions.md), and what's left at the end goes in [roadmap.md](roadmap.md).

Work happens in this order. Each step ends with lint, typecheck, unit tests and app tests passing, and small commits pushed to `main`. No release is made; the owner runs `npm.cmd run release minor` after trying it.

## 1. Templates: fixed physics, a setup wizard, proof that levels can be finished

- The platformer gets variable jump height (letting go of jump early cuts the rise), coyote time and jump buffering. Every movement number is a named variable at the top of `hero.py`: `RUN_SPEED`, `ACCELERATION`, `FRICTION`, `GRAVITY`, `JUMP_STRENGTH`, `JUMP_CUT`, `MAX_FALL`, `COYOTE_FRAMES`, `JUMP_BUFFER_FRAMES`.
- Templates gain options, chosen in a wizard after picking the template:
  - Platformer: coins, lives (1–9), enemies, levels (1–5), music, difficulty, art style.
  - Top-down: coins and keys, enemies, rooms (1–5), music, difficulty, art style.
  - 3D: enemies, levels (1–3), music, difficulty, art style.
  - Blank: no wizard.
- Options are applied by the template, not by rewriting code: a generated `settings.py` holds the choices as constants that the template's scripts read, so the code stays readable and the options can be changed later by editing one file. Levels the user didn't pick are left out of the level list. Art style picks which folder the costumes are copied from.
- Proof: a solver in the tests replays the hero's exact movement rules to find a route through each level, and the bot then plays the real compiled game in the Scratch VM along that route and must reach the flag (or the exit, for top-down) on every level, at every difficulty.

## 2. Animation system

- Each sprite's `sprite.json` can hold named animations: frames (costume names), frames per second, and a mode: loop, once, ping-pong or manual.
- Python: `play_animation(name)`, `stop_animation()`, `animation_finished()`, `current_animation()`, `animation_frame()`, `set_animation_frame(n)`, and the event `@when_animation_finished("jump")`. Matching blocks in an Animation category.
- Compiling: when a sprite has animations, the compiler adds one hidden script to it (and so to its clones) that switches costumes by the clock and counts finished animations, which each clone's `@when_animation_finished` scripts wait on. Manual animations are never advanced by it; `set_animation_frame` picks their frame. Nothing needs a Scratch extension.
- An Animations panel in the sprite inspector: add, rename, reorder frames, speed, mode, and a live preview.

## 3. Art editor

- Opens `art/*.pyart` files: a JSON document with size, palette, layers and frames, each cell a run-length-encoded palette index list. PNG costumes can be opened too, as one layer.
- Tools: pencil, eraser, fill, line, rectangle, ellipse, select and move, horizontal and vertical mirror drawing, colour picker. Palette panel with swappable palettes (load `.gpl`, `.hex` or a PNG strip; the built-in Pyrite 32). Layers with visibility and opacity. Zoom, grid, undo and redo.
- Animation timeline: frames, per-frame duration, onion skin, play preview.
- Saving writes flattened costumes, enlarged by the project's pixel scale (1×, 2×, 3× or 4×, a project setting, default 2×) with nearest-neighbour scaling so Scratch never blurs them. A multi-frame file can make an animation in one go.

## 4. Sprite sheet slicer

- Imports a PNG and splits it by cell size or by rows and columns, with margin and spacing, over a preview grid. Frames can be picked and turned into costumes, an animation or a `.pyart` file.

## 5. Tilemap editor

- Tilesets: an image plus tile size (8, 16, 24, 32 or 48), with per-tile tags: solid, one-way, hazard, ladder, or custom names. Autotile groups in 9-tile, 16-tile or 47-tile blob layout.
- Maps (`levels/*.tilemap.json`): a background layer, one or more art layers, a collision layer drawn as invisible solid, one-way, hazard and ladder cells, and markers (player start, enemies, items).
- Painting with an autotile group picks the right piece for every cell as you draw. The game can do the same when it changes a tile.
- Compiling: the map becomes lists in the project. The `tilemap` library gains `load(name)`, `is_solid(x, y)`, `is_one_way`, `is_hazard`, `is_ladder`, `tag_at`, `tile_at(layer, x, y)`, `set_tile(layer, x, y, tile)`, and stamps only the tiles on screen. Old maps made of text rows keep working.

## 6. Sound and music

- Sound effect generator: jump, coin, hit, explosion, laser, power-up, blip and random presets; sliders for wave, pitch, slide, vibrato, envelope, noise, and a randomise button.
- Music editor: up to 8 tracks, piano roll for tunes, step grid for drums, tempo, loop, 10 built-in synthesised instruments plus a drum kit. Songs are `music/*.pysong` files and are rendered to WAV (22 kHz mono) when saved, so they sound the same everywhere.
- A library of about 40 effects and 10 loops, all made with these tools and released as CC0.
- One click adds a result to the open sprite or the stage.

## 7. Backpack and ready-made scripts

- A backpack shared by all projects, stored in the user's settings folder: code, scripts, whole sprites, pictures, sounds and blocks. Items go into a project by dragging or with an Add button.
- Built-in scripts: top-down movement, platformer movement and physics, health and lives, coins and score, enemy patrol, dialogue, camera follow, save codes, menus. Each is compiled and run in the tests.

## 8. Extensions

- A `.pyrext` file is a zip with `extension.json` (name, id, version, author, description, licence, what it adds), Python libraries, block definitions tied to Python functions, templates, scripts, palettes, tilesets, pictures and sounds. No JavaScript runs in Pyrite or in the exported game.
- Extensions manager: install from file, enable, disable, update by installing a newer file, remove, and a list of everything each one adds.
- A project keeps a copy of each extension it uses, so it opens elsewhere.
- An example extension in `examples/extensions/` and a test that builds, installs and compiles it.

## 9. Art pass

- One style: a Pyrite 32 palette, one art pixel per 2×2 screen pixels, a dark coloured outline on characters, enemies, pickups and exposed tile edges, light from the top left.
- One hero for the 2D templates with idle, run, jump (squat, rise, peak, fall), land, hurt and death, and four-direction walking for top-down. Enemies walk with a readable cycle, coins spin. Feet stay on the ground line and pivots sit at the feet.
- Tiles line up on the grid and tile without seams; autotile sets in all three layouts. A plain outline style for people to draw over.
- The art is drawn as `.pyart` files in `resources/art`, and `npm run art` turns them into the templates' pictures. Checked with contact sheets and in-game screenshots until it reads clearly.

## 10. Documentation

- Help gets three sections: User guide (every tool), Tutorials (first platformer, music, drawing and animating a character, a tilemap level, an extension), and Extension developers (building, testing, packaging, sharing, full reference, the example).
- Screenshots of every new editor in both themes. The tutorial video is recorded again with the new art.

## Checks for every step

- Lint, format, typecheck, unit tests and app tests pass before each commit.
- Every template and option set is exported to `.sb3`, loaded in the Scratch VM and run, and checked against Scratch's limits (5 MB project file, 10 MB per asset).
- New editors get app tests, axe accessibility checks and screenshots in both themes.
