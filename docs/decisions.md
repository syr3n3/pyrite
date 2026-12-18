# Decisions

Calls made while building Pyrite that someone reading the code might wonder about. Newest at the bottom.

## TypeScript 6.0, not 7

TypeScript 7 (the native port) is out, but typescript-eslint supports `<6.1`. Lint in CI matters more than compile speed here, so the repo pins `typescript@~6.0`. Revisit when typescript-eslint supports 7.

## React 18

The brief asks for React 18. React 19 is current; nothing in Pyrite needs it, and Blockly and Monaco wrappers are tested most against 18.

## One window, two views

The Hub and the Editor are two views of one `BrowserWindow` rather than two windows. Opening a project swaps the view; closing it returns to the Hub. It keeps window-state persistence, the title bar and IPC simple, and it is how VS Code's welcome page and Godot's project manager feel to the user anyway.

## Native caption buttons through the window controls overlay

The window is frameless (`titleBarStyle: 'hidden'`) with Electron's `titleBarOverlay`. Windows draws the minimise, maximise and close buttons in our colours, and we repaint them when the theme changes. Hand-drawn HTML buttons cannot show the Windows 11 Snap Layouts flyout on the maximise button, so the overlay gives correct snap behaviour for free.

## Typed IPC contract

All main/renderer calls go through one interface in `src/shared/ipc.ts`. The preload exposes a two-method bridge (`invoke`, `on`), and the main process registers handlers through a typed `handle()` helper. Adding a channel means adding one line to the interface; the compiler then flags both ends until they agree.

## Resizable regions instead of full drag-to-dock

The editor layout has fixed regions (project tree, editors, bottom panel, preview, inspector) with resizable splitters whose sizes persist per user. True drag-anywhere docking is a large feature that few people use day to day; it's tracked in the roadmap.

## Plain `tsc -p` per environment

There are separate tsconfigs (Node side, renderer, end-to-end tests, the compiler, and the compiler's tests), each checked with `tsc -p`, instead of project references with `tsc -b`. Project references need `composite`, which fights with path aliases into another package's source. A few short checks are simpler and just as strict. The compiler's own config has no Node or DOM types, so it can't accidentally depend on either; only its tests get Node types.

## Real Python scoping

The reference compiler made every variable global. Pyrite follows Python: a name assigned inside a function is local to it unless the function says `global name`. Locals become "for this sprite only" variables named `function.name`, so clones get their own copy and two functions can both have an `i`. Assigning to a local that hides a global is legal Python but usually a mistake, so it gets a warning.

All script files attached to sprites or the stage share one namespace for globals, which become stage variables. That's what lets one sprite read the `score` another sprite changes. Imported modules keep their own namespace (`mod.NAME`). A global created only by a `global x` statement, with no top-level assignment, is visible to every file in the namespace, as it would be in Python once the function has run.

## Top-level code runs in a boot step

Top-level statements (`speed = 4`, `LEVEL = load_list(...)`) run when the game starts, before any green-flag script, and in every file. The stage's green-flag script runs the stage's and modules' top-level code, then broadcasts `__pyrite_init` and waits while each sprite runs its own, then broadcasts `__pyrite_start`. When a project has any top-level code, `@when_flag_clicked` scripts compile to "when I receive `__pyrite_start`". Projects without top-level code keep plain green-flag hats, so simple games compile to exactly what someone would build by hand.

Literal values are also written into project.json as the variable's starting value, so the variable monitor shows the right number before the game first runs.

## Return values, break and continue

Scratch custom blocks can't return values and loops have no break. A function that returns stores the value in a sprite variable `function.return`, and a call used as a value runs as a statement first, with the expression reading that variable. When an expression contains several such calls, earlier results are copied to temporaries (`function.tmp#N`) so evaluation order matches Python. `break` and `continue` set flag variables. The loop checks the break flag in its exit condition, and the statements after a possible jump are wrapped in "if no flag is set". A return on a function's last line compiles to nothing; earlier ones become "stop this script", which in a custom block returns to the caller.

Recursion works for inputs, since each call gets its own, but not for locals, because Scratch has no call stack. A function that calls itself and has locals gets a warning that explains this. Proper stack frames are on the roadmap.

## Parity with the reference means same block structure

The rocket port in `packages/compiler/test/fixtures/rocket` is checked against the reference's golden `Rocket Shooter.sb3` by rendering both projects' scripts to text and comparing them per sprite. Variable names are compared by base name, because Pyrite qualifies locals (`fly.speed`) where the reference made them global (`speed`). The port adds `global score, rock_speed` where the reference relied on everything being global; that's the one intended source difference.

## math, random and time are built in

These three modules are compiled directly to blocks rather than loaded from files, and are available whether or not the file imports them. `import random` is accepted and binds nothing. `from random import randint` and `import math as m` are errors with a hint, because supporting aliases would mean every call site has to check what a name refers to, for little benefit.

## Sprite files live with their sprite

A sprite's costumes and sounds are stored in its own folder (`sprites/Player/costumes/`, `sprites/Player/sounds/`), and `sprite.json` refers to them by project-relative path. Copying or deleting a sprite folder then copies or deletes everything that belongs to it. `assets/` is for files shared between sprites, data files and anything else; a costume entry can point there too, because the paths are project-relative.

## Sprite folders are the source of truth for which sprites exist

The manifest's `spriteOrder` only orders sprites. A folder under `sprites/` with a `sprite.json` is a sprite even if the manifest doesn't list it, which is what you want after a git merge or copying a sprite folder in from another project. Unlisted sprites are drawn on top. Listed names with no folder are dropped.

## Migrations see the whole project

A format migration receives every JSON file of the project (manifest, stage, sprites) and returns them all, since format changes often move data between files. Before a migrated project is written back, the old files are copied to `build/format-N-backup/`, which is git-ignored with the rest of `build/`.

## Saving: explicit, automatic, and journalled

Scripts save on Ctrl+S, and automatically after the delay in Settings (5 seconds by default; 0 turns it off). Independently, every unsaved buffer is copied to a recovery journal in `%APPDATA%/Pyrite/recovery` 1.5 seconds after typing stops, so a crash or power cut loses almost nothing even with autosave off. Saving a file deletes its journal entry, and entries older than the file on disk are ignored, so the recovery prompt only appears when there is really something to recover.

Inspector changes (sprite position, project settings) save within half a second regardless of the autosave setting. They're small, they aren't "documents" in the way scripts are, and nobody expects to press Ctrl+S after dragging a slider.

## Telling our writes from other programs'

The file watcher reports changes made by other programs, such as a git checkout or another editor. Before Pyrite writes a file it records a hash of the new content, and a change event whose file still has that hash is ignored. Timestamps or "ignore for N ms" windows are unreliable on Windows, where one write can fire several events over a few hundred milliseconds. A file changed outside Pyrite reloads silently if it has no unsaved edits here; otherwise the editor shows both options and changes nothing until the user picks one.

## Templates are code

Templates are functions that return the files of a new project, rather than folders copied from disk. The name, title, stage size and frame rate go straight into the generated files, the template is type-checked, and a test compiles the starter script so a template can't ship with code that doesn't build.

## Files without a header are modules

A `.py` file whose first lines have no `# pyrite: sprite=...` or `# pyrite: stage` header is a shared module, importable by its file name (`import helpers` for `scripts/helpers.py`). It's the same rule the compiler already used for owners, so there is nothing extra to configure, and moving a function into a module is just cutting and pasting into a file without a header.

## One canonical layout

`formatSource` prints code with 4-space indents, normalised spacing and quotes, only the parentheses that change meaning, and exactly one blank line around top-level functions. The brief asks for one blank line rather than PEP 8's two; generated code from the blocks view uses the same printer, so the two views never fight over layout. Inside functions the author's own blank lines are kept (at most one in a row), and comments stay attached to the code they were next to. A file with syntax errors is never formatted: the parser skips broken statements, so printing the tree would delete code.

## The editor's brain runs in a worker

Diagnostics come from the real compiler, not a separate linter, so the Problems panel shows exactly what a build would complain about. Compiling on every keystroke would make typing stutter on big projects, so the compiler and the language service (completion, hover, signatures, definitions, references, rename, quick fixes, formatting) run in a Web Worker. Problems are recomputed 250 ms after typing stops; every other query first sends the worker the latest text, so answers never lag behind the screen.

The language service builds its own symbol index from syntax trees rather than reusing the compiler's internals. It has to answer questions while the file under the cursor is broken, which the compiler, rightly, isn't designed for. When the current text doesn't parse, it falls back to the last version that did to work out which function the cursor is in.

## Monaco, trimmed and loaded on demand

Monaco is bundled (no CDN) and imported feature by feature, with no other languages, which keeps it to about 3.6 MB minified. It loads the first time a file is opened, so the Hub still starts instantly. One editor instance is reused across tabs with a model per file, so undo history, cursor and scroll position survive switching tabs. Every script has a model even when closed, so a rename or "find references" can show and change files that aren't open; changes made that way become unsaved edits on those files like any other.

Monaco takes Tab for indentation. Keyboard users leave the editor with Ctrl+M (Monaco's tab-trapping toggle) followed by Tab, which the accessibility notes document.

## Block pictures are drawn by the compiler package

Hover cards show the Scratch block for an API call. The picture is a small SVG drawn from the API table's label, category and shape, not a screenshot or Scratch's own renderer, so it needs no browser and the docs pages can use it too. It's approximate (fixed text metrics, simplified notches) but recognisable, and it can never go out of date with the table.

## Trigonometry in degrees

`math.sin` and friends use degrees, like Scratch, and the first trig call in each file adds an info note saying so. Converting radians on every call would make games slower and the generated blocks harder to read, and Pyrite code is written for Scratch's coordinate system anyway. `math.radians()` and `math.degrees()` exist for porting.

## The preview runs in its own frame

Play builds the `.sb3` in the main process (assets are read from disk and named by their MD5, as Scratch does) and hands it to a preview page in an iframe running TurboWarp's scaffolding. TurboWarp compiles projects to JavaScript with `eval`, so that frame gets a Content Security Policy that allows it, and the editor page keeps one that doesn't. The frame has no preload and no IPC bridge; it only talks to the editor through `postMessage`, so a game can't reach the file system. Unsaved script edits and inspector changes go into the build, so Play always runs what's on screen.

The editor treats the game as running from Play until Stop. Scratch's own "project stopped" event fires whenever no scripts are running, but key-press and click hats still work then, so it would show a live game as stopped. Stop also halts the frame loop, so the last frame stays on the stage.

## Runtime checks use the interpreter

Scratch never reports errors: reading past the end of a list gives an empty value, and switching to a missing costume does nothing. With runtime checks on (the bug button on the Preview panel, on by default), the preview turns off TurboWarp's compiler and wraps the list and costume blocks so these cases are reported in Output with a link to the line, using the block-to-source map the compiler emits. The interpreter is slower, so heavy games can switch checks off to run at full speed. A `no_refresh` function that holds a frame for over a second is reported either way, since that's the classic frozen-game bug.

## Performance panel

The panel shows frame rate, script time per frame against the frame budget, clone count and running scripts, plus a 30-second graph. Pen strokes and stamps per frame aren't shown: TurboWarp doesn't count them, and counting them would mean patching the renderer.

## Originals stay in assets/, conversion happens at build time

Importing copies the file as it is into `assets/images`, `assets/sounds` or `assets/data`. Bitmaps become Scratch's double-resolution PNGs only when the project is built (with `sharp`, cached by content), so switching pixel-art mode on or off never loses quality and git only sees the original. Sounds are the exception: OGG isn't something Scratch can play and waveforms need decoding anyway, so sounds are converted on import to 44.1 kHz mono WAV, unless the MP3 was smaller. Editing an MP3 writes a WAV beside it and leaves the MP3 alone.

Animated GIFs use their first frame, as the brief asks.

## Data files

`load_list()` reads JSON lists, CSV and little-endian `.npy` arrays. Scratch lists are flat, so nested rows are joined end to end; index with `row * width + column`. CSV cells become numbers only when they'd print back the same way, so `007` stays text. The editor and the build share one decoder, so Problems reports a broken file before Play does.

## The Inspector shows variables, code declares them

Globals and sprite variables are listed with their starting values and jump to the line that sets them, but they aren't edited in the Inspector. Two places to set the same value would fight, and the Python file is meant to be the whole truth. "Add a list from a file" follows the same rule: it writes a `load_list()` line into the script.

## Renaming and deleting

Renaming a sprite moves its folder, updates the owner line in its scripts and repoints any costume stored in that folder. Mentions of the old name in other sprites' code aren't rewritten; they show up in Problems. Deleting moves files to the Recycle Bin rather than erasing them.

## Blocks are a view of the Python

Python is converted to Blockly's JSON by code in `packages/compiler/src/blocks` that doesn't depend on Blockly, so it can be tested without a window. Every conversion is turned back into Python and compared before it's shown. Anything that doesn't come back exactly, or has no block, becomes a Python block holding the text. `tests/fuzz.ts` writes random scripts from the grammar to check this, through a real Blockly workspace; set `PYRITE_FUZZ` to run more of them.

Going from blocks to Python ends in the same formatter as Format Document. The first block edit therefore also tidies the layout of a script that was never formatted.

## Order on the canvas is order in the file

Stacks are written top to bottom, then left to right. When Python changes, only the stacks that differ are rebuilt; a new one goes under the stack before it. Positions are saved in `scripts/.layout/`, keyed by function name, along with blocks left lying loose, which aren't part of the program (as in Scratch).

## `global` lines are added for you in blocks

Scratch variables need no declaration inside a script, and Python ones do. A "set" block for a project variable adds the `global` line. Assignments that were local in the Python stay local.

## One undo history

Blockly's own undo is off. Ctrl+Z in either view undoes the Python, and the blocks follow.

## Long scripts

A 4,600-line script takes about 10 seconds to open as blocks, in slices that keep the window responsive. After that, edits only touch the stack that changed. Splitting a game into several scripts avoids the wait.

## Commanding another sprite

`Player.go_to_xy(0, 0)`, `Player.x = 10`, `Player.var("hp", 50)` and calls to a function defined in Player's own scripts all work the same way. The sender broadcasts an internal message and waits, and the compiler adds a script to Player that carries the command out. `Stage` can be commanded too.

- **One message per call.** Scratch restarts a script that is sent the same message twice in one frame. With one message per command, two scripts hurting the player in the same frame would count once. The first call uses `__px:Player:move`, the next `__px:Player:move#2`. One case remains: several clones running the same line in the same frame share a message, and the last one wins. A global list or variable is the way to collect from clones.
- **Values written out go straight into the receiving script.** Only values that have to be worked out are passed in globals.
- **Clones answer too**, as with any Scratch broadcast, so `Enemy.hide()` hides every Enemy. Reading `Enemy.x` gives the original's. `Enemy.x += 10` is sent as "change x by", so each clone moves from where it is.
- **Inside `@no_refresh` the sender doesn't wait**, because the other sprite can't run until the function ends and waiting would freeze the game. The compiler warns about this.

## Variable scopes

`hp: Local[int] = 100` is "for this sprite only" and `best: Cloud[int] = 0` is a cloud variable. Both are ordinary Python annotations, so other Python tools still read the file. Cloud variables are limited to ten, and to numbers of 256 digits at most. Only values written in the code can be checked against that.

## Exporting

- **Where files go.** The save dialog starts in the project's `build/` folder, which git ignores and Pyrite doesn't list. Nothing else in the project is touched.
- **Reproducible .sb3 files.** Every zip entry has the same fixed date, so the same project always gives the same bytes.
- **TurboWarp settings travel with the .sb3**, in the stage comment TurboWarp itself uses (`_twconfig_`). Opening the file there gives the right frame rate, stage size and limits.
- **The Windows player is downloaded, not shipped.** It is the 92 MB Electron build `@turbowarp/packager` was made for, so it would more than double the size of Pyrite's installer for something many people won't use. It's checked against a fixed SHA-256 and kept in Pyrite's data folder. The packager is pinned to an exact version for the same reason: its API and player change together.
- **The .exe gets the game's icon and name** through `resedit`, which the packager leaves as Electron's.
- **Cloud variables stay on the player's computer by default.** The packager would connect every game to TurboWarp's public server. Sharing is a build setting, and turning it on makes a random id for the game.

## Generator scripts need permission

`generators/*.py` are ordinary programs, so a project downloaded from someone else could do anything with them. They run only when started from the Build menu, or before exports for projects allowed in Build settings. That permission is kept in Pyrite's settings and not in the project, so a project can't grant it to itself. Files starting with `_` are treated as helpers.

## Variables that keep their value

An ordinary global is set to its starting value on every green flag, as a Python reader would expect. Scratch itself never does that: variables keep whatever they held. `coins: Saved[int] = 0` gives the Scratch behaviour, and so does every `Cloud` variable, since resetting a shared high score would defeat its purpose. Imported projects declare all their variables as `Saved`, so they behave as they did in Scratch.

## `scratch_block` and `@scratch_hat`

Scratch blocks with no Python spelling, such as the Music extension's, are written as a call that describes the block and lists its values. They come from imported projects. They're ordinary calls, so they format, show as blocks and export like everything else.

## Importing .sb3 files

- **It's a new project.** The import goes into a new folder in the default project folder, and the .sb3 isn't touched. A name that is taken gets a number.
- **Same behaviour first, then readable.** The code does what the blocks did. `packages/compiler/test/decompile.test.ts` turns the three reference games into Python and back and compares every script block by block. Only differences with no effect are allowed, such as `x + 1 + 1` becoming `x + 2`.
- **Adding stays adding.** Scratch's `+` always adds, and Python's joins text. Where a value might be text, the import writes `float(...)` around it.
- **Names.** Scratch names can be any text, so "high score!" becomes `high_score`. If the variable is shown on the stage, players still see the old name.
- **Nothing is dropped silently.** Blocks from extensions Scratch doesn't have leave a `# Not imported` comment where they were. Those, missing files and renamed sprites are listed after the import. Scratch skips such blocks too when the extension isn't there.
- **Scripts with no event** become functions that nothing calls. Loose reporter blocks are left out.
- **Long lists** go to `assets/data/` and are read with `load_list`.

Not carried over: the music tempo, video settings and text-to-speech language a project was saved with.

## Monitors

What is shown on the stage from the start is stored in `stage/stage.json` under `monitors`, and refers to variables by their Python name. If the variable is renamed or removed in the code, its monitor is left out of the build.

Scratch can only show what the project file already lists. So `show_variable` and `show_list` add a hidden monitor for what they show, unless there is one already.

## Libraries

`libraries/*.py` is ordinary Pyrite Python, compiled into the games that import it with every name prefixed (`text.draw`), so nothing can collide. A module of the project's own with the same name hides the library. Go to definition opens a library read-only.

- **Costumes come with the library.** `text` stamps one costume per letter and `tilemap` needs one the size of the stage. They're added when the game is built, only to sprites that import the library, after the sprite's own costumes so costume numbers don't change. The font is stored as rows of pixels in `src/shared/libraries/font.ts` and turned into SVG, which stays sharp at any size.
- **Positions for text** are the left edge, middle or right edge of the words, rather than the middle of the first letter as in the reference games.
- **`save` codes are for whole numbers.** Four bits go in each letter, with a checksum so typing mistakes are refused. They use no I, O, 0 or 1.
- **`leaderboard` keeps 7 places.** That is what fits in the 256 digits of one cloud variable with 6 digit scores and 12 letter names.

A script can set and change a module's variables (`tilemap.camera_x += 4`), as in Python.

## Running games in tests

`tests/vm.ts` loads the VM that ships inside `@turbowarp/scaffolding` under Node, with a stand-in renderer that records stamps. Tests therefore run the same VM as the preview and exported games, without another copy of it.

## 3D levels and `sector3d`

- **Maps are grids of cells cut into rooms.** Cells with the same material that form a rectangle become one sector, and doors and level changes are the edges between them. That keeps what has to be drawn each frame small enough for Scratch, and it's simple to edit.
- **Levels are text files.** A `.map` can be read, compared and merged like a script. The map editor works on that text, so saving, autosave and recovery are the same as for scripts.
- **Wall textures are used at 32 by 32** and others are resized. Each texture makes 160 costumes: 32 columns in 5 widths, because Scratch can't stretch a costume in one direction. The status bar shows how many there are and what they cost.
- **Problems in a level are warnings.** A half-finished level is worth walking around in, so it still builds.
- **Play from here** changes a list in the built game and nothing in the project.

## Starter templates are project folders

`resources/templates/<id>/` holds complete projects that are copied and renamed. They can be opened and worked on in Pyrite itself. `scripts/template-art.mjs` draws their art and makes their sounds.

## Updates

The first plan was a link to new versions that people had to switch on. It's now automatic, because a program that stays old on most computers is worse than one that asks GitHub a question. `electron-updater` reads the project's GitHub Releases, downloads in the background and installs when Pyrite closes or on request. It can be switched off in Settings, and nothing but the request for the newest version is sent. The portable version can't replace itself, so it shows a link.

## The installer

- **For one person by default**, so it needs no administrator. Installing for everyone is a choice on the first page.
- **The app is one archive**, apart from the image library, which Windows has to load from a normal file. Packages that are built into the window are development dependencies, so they aren't shipped twice.
- **Uninstalling** removes the program, its file type and downloaded updates. Projects stay, and so do preferences, for when somebody installs it again.

## The tutorial video

A script records it from the real app, with the voice that comes with Windows. It can be made again after the app changes, and it also takes the pictures in the guides, so those always match.

## Closing

Closing the window waits for the page to save everything. If something can't be saved, Pyrite asks. If the page doesn't answer within 8 seconds the window closes anyway, since the recovery journal has the changes.

## Side panels are fixed regions

The project panel, the bottom panel and the right side can each be resized, closed and reset. In a small window they give way before the editor does. A closed side is hidden and not removed, so a game in the preview keeps running.

## Examples open as copies

The originals stay as they came, and the copy is an ordinary project that can be changed and exported.

## The example games

Rocket Shooter was written again, as the first project to read. Creaky Manor and Crypt Run are small games of a few hundred lines on the `tilemap` and `sector3d` libraries, so their levels open in the editors and can be changed.

In 0.1 the examples were Dreadmoor Manor and Dreadmoor Crypt, two whole games of 9,000 and 2,500 lines with engines of their own. They showed what Pyrite can do, but were too much to learn from, so 0.2 replaced them with smaller games in the same spirit, made from their pictures and sounds: a house to sneak through while something listens for steps, and a crypt to shoot through. Crypt's wall textures were stored cut into columns for its own engine, and were put back together into whole 32 by 32 pictures for `sector3d`.

## The app tests run on Windows only

Pyrite ships for Windows. Lint, type checks and unit tests also run on Linux, so the compiler and file code stay portable, but the app tests there would test a platform with no installer. The roadmap lists what fails on Linux.

## Template options live in settings.py

The setup wizard doesn't rewrite a template's code. Each template has a `scripts/settings.py` of named constants with comments, and the wizard only changes their values, so the choices can be read and changed later in one place. The scripts check them where they matter: `if settings.COINS:`. The main process only accepts the template's own options with allowed values, whatever the window sends. The art style is the one option that isn't in `settings.py`: a template keeps a second set of pictures in `art-outline/`, which is copied over the finished ones.

## Proving that template levels can be finished

A solver in the tests copies the hero's movement rules from `hero.py`, including the numbers at its top, and searches key presses for a way to the flag. The test then plays the compiled game in the Scratch VM with those keys and checks the hero is exactly where the solver says after every frame, through all five levels. If the rules in `hero.py` change and the solver isn't changed with them, the test fails at the first frame that differs, so it can't quietly stop proving anything. The top-down and 3D templates are proved the same way, by walking a path from a search over the map's tiles. Enemies are off in these runs, because the proof is about the levels; the rest of the tests cover enemies.

## Template levels are text for now

The template levels are still rows of letters in a Python file, as before. The tilemap editor replaces them in the art pass, when the templates move to tilesets with autotiling. Changing them twice would have been wasted work.

## Template music

Each template gets a short loop, made by the same script that draws the template pictures. The music editor will replace it with a song file that can be opened and changed.

## Animations are Python that Pyrite writes

A sprite's animations become one more script of that sprite, written in Pyrite and compiled with the others, so an exported game needs nothing Scratch doesn't have. Its names start with `_` and the editor doesn't suggest them. Each sprite and clone runs a loop that works out the frame from the clock: `days since 2000` rather than `timer`, because many games call `reset_timer()`. Using the clock instead of counting frames keeps the speed right when the game slows down.

## How @when_animation_finished knows which clone finished

A broadcast would start the script in every clone of the sprite, and restart any that were still running. Instead each clone counts its own finished animations, and every `@when_animation_finished` script becomes a loop in each clone that waits for its count to go up. The script itself is kept as a custom block, so a `return` in it ends that run and not the waiting.

## wait_until() with a custom block in it

`wait_until(ready())` used to call `ready()` once, before waiting, so it could wait for ever. A condition that calls a custom block now becomes a loop that calls it again every frame. Found while testing `wait_until(animation_finished())`.

## Pixel art is saved twice

A drawing is kept as an `.pyart` file in `art/`, with its layers, frames and palette, and saving it also writes one PNG per frame to `assets/art`. Costumes point at the PNGs, so the compiler, the exporters and Scratch never need to know about art files. The PNGs are drawn bigger by the project's pixel size, because Scratch blurs costumes it has to scale up. A drawing made from an existing costume is drawn at 1× so the sprite stays the same size.

## Art files are JSON with runs of pixels

Each frame of each layer is one line of `[count, colour]` pairs. That keeps a 256 by 256 drawing small, and a change to one frame shows as a change to one line in git. Pixels are palette numbers rather than colours, which is what lets a different palette recolour a drawing.

## Loading a palette keeps colour numbers

A loaded palette replaces the colours number for number, so colour 3 stays colour 3 and the picture is recoloured. Numbers past the end of the new palette move to its closest colour. This is how template art is recoloured with a different palette.

## Guessing a sprite sheet's grid

Sheets often have a margin and gaps that make their size awkward, like 122 by 62 for 28-pixel frames. The slicer tries every margin and gap up to 4 pixels and keeps the grids where the gaps are empty and no line between two frames has pixels touching across it, so it doesn't cut a sprite in half. Of those it picks the one with the most frames, and the smallest margin and gap if there's a tie. The numbers can always be changed by hand.

## Tilemaps are lists the library reads

Every tilemap and tileset in the project is turned into lists when the game is built, and `tilemap.load()` copies one map out of them. That keeps the maps editable in the editor and the game code the same Pyrite as before. A tile's tag comes from the collision layer if that cell has one, and else from the top tile with a tag, worked out again whenever a game changes a tile.

## Tile costumes are cut at build time

Each tile with something in it becomes a costume named `tile:` and the tileset and tile numbers, cut from the tileset picture and enlarged by the project's pixel size when the game is built. Nothing is written to the project, so changing the picture or the pixel size just works.

## tile_at() keeps its two inputs

The plan named the layered version `tile_at(layer, x, y)`, but Pyrite functions have no default inputs, and `tile_at(x, y)` is used by text maps, including the templates. The layered versions are `tile_on(layer, x, y)` and `set_tile(layer, x, y, tile)`, and on a loaded map `tile_at` and `set_tile_at` use the top layer.

## The autotile layouts

A group is a block of tiles starting at its top left tile. The 9-tile box is the most common in free tilesets. The 16-tile layout numbers its pieces up + 2 × right + 4 × down + 8 × left, and the 47-tile layout lists sides and corners in order of the same kind of number, so both can be drawn from a rule rather than copied from one program's picture. Off the edge of the map counts as the same group, so ground runs on past the edge instead of growing a border.

## Songs are rendered to WAV by Pyrite

Scratch's music extension can't be relied on in every player, and its instruments don't sound the same everywhere. So Pyrite plays songs itself: each save writes a 22 kHz mono WAV next to the .pysong file, and that WAV is an ordinary sound. A minute of music is about 2.6 MB, under Scratch's 10 MB limit for one file. A looping song's last notes ring into its start, so it loops without a click.

## The sound library is made, not collected

The 40 effects and 10 loops are made by Pyrite's own generators from fixed seeds, rather than downloaded from CC0 collections. That means nothing has to be checked or credited, the library costs nothing to ship, since it is made when opened, and anyone can see exactly where every sound came from.

## The backpack is a folder of folders

Each item is a folder in Pyrite's settings folder with an item.json and its files, so a broken item can't hide the others and nothing has to be unpacked to list them. Blocks aren't kept separately: in Pyrite the blocks are a view of the code, so selected code is what goes in, and it comes back out as blocks too. A sprite's scripts are kept with it and given the new sprite's name when it is added.

## Ready-made scripts keep their numbers on their sprite

Globals in sprite scripts are shared by the whole project, so two ready-made scripts on different sprites would share `SPEED`. The movement and patrol scripts declare theirs `Local[...]`, which gives each sprite its own, and count frames rather than calling `wait()`, so they stay in step with the game. The others are modules, so their names never collide.

## Extensions are data, and projects keep copies

A `.pyrext` holds Pyrite Python and files Pyrite already knows how to use, never JavaScript, so installing one can't do anything a project couldn't. Pyrite refuses any zip with programs in it, files listed but missing, blocks that don't match their library's functions, or library names that clash. Installed extensions are kept whole in the settings folder and read into memory, as they are small.

A project keeps a copy of each extension it uses, written when it imports one of the extension's libraries at build time or adds something from it. Where the project's copy and the installed one differ, the newer is used. Turning an extension off only hides it from new use, so it never breaks a project.

Extension blocks are the same call blocks as any Python function, drawn with the extension's labels. That way they read back as Python, and the Python still works without the extension's blocks.

## The template art is .pyart in each template, and the levels are tilemaps

The 2D templates' characters, pickups and tiles are drawn in Pyrite 32 as `.pyart` files in each template's `art` folder, rather than in a separate `resources/art`, so a new project gets them ready to open in the art editor without a second copy to keep in step. `npm run art` writes what saving them in the editor would: the pictures at the template's pixel scale, the sprites' costumes and animations, and the outline style. Sprites' rotation centres are at their feet.

The levels moved from rows of letters in `levels.py` and `rooms.py` to tilemaps, with the same layouts, so the solver bots that prove every level can be finished still read them as letters. Tags in the tileset say what tiles do: `solid`, `hazard`, and the templates' own `checkpoint`, `goal`, `door` and `exit`. Coins and keys are markers stamped by the World sprite, so they can spin without a clone each. The ground uses the 47-piece layout, the platforms and walls the 16-piece one and water the 9-piece one, so each layout has an example.

The 3D template keeps its generated textures and sprites: they are seen through the renderer's lighting, where a fixed palette gains little.

## The help is in three parts, and tutorials make one thing each

The help is split into Tutorials, the User guide and Extension developers, in the app and on the website alike. The first tutorial still tours Pyrite once and makes a game, but the tools it used to explain one after another moved to the User guide, which covers every tool in the order of the editor. Each other tutorial makes one thing from start to finish: a platformer, a character, a tilemap level, music, an extension. Every whole script in them is built in the tests, like the rest of the guides.

Screenshots of the editors are taken in both themes, and the help shows the one for the theme Pyrite is in.

## A zip of the extension's folder works too

Windows makes zips with Send to and Compressed folder, and zipping the folder is what most people will do, which puts `extension.json` one folder down. Pyrite takes that folder off when everything is inside it, rather than refusing the extension, so people can pack one without npm.
