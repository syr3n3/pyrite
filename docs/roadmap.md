# Roadmap

Work that is planned but not done yet, with the reason. Each item should become a GitHub issue once the repository is public.

## Pyrite 0.2

Following [plan-v2.md](plan-v2.md), in order. All ten steps are done:

1. Templates: fixed platformer physics, the setup wizard, and tests that finish every level.
2. Animations: `play_animation()` and the rest, `@when_animation_finished`, and the Animations panel.
3. The pixel art editor: `.pyart` files with layers, frames and palettes, the project's pixel size, and Edit as pixel art for costumes.
4. The sprite sheet slicer: frames from a sheet, with the grid guessed, into costumes, an animation or pixel art.
5. The tilemap editor: tilesets with tags and autotile groups, maps with layers, collision and markers, and `tilemap.load()` with the functions to read them.
6. Sound and music: a sound effect maker with presets and sliders, a music editor with up to 8 tracks, 10 instruments and drums, songs saved as WAV each time, and a library of 40 effects and 10 loops.
7. The backpack and ready-made scripts: a backpack shared by all projects for code, scripts, sprites, costumes and sounds, and nine ready-made scripts, each compiled and played in the tests.
8. Extensions: .pyrext files of libraries, blocks, templates, scripts, palettes, tilesets, pictures and sounds, with a manager to install, turn on and off, update and remove them, copies kept in projects, and the Weather example.
9. The art pass: the 2D templates' art redrawn in Pyrite 32 as `.pyart` files, with a hero that idles, runs, jumps, lands, gets hurt and dies, a walking hero in four directions, hopping slimes and spinning coins; autotiled tilesets in all three layouts; the levels moved to tilemaps; and `npm run art`.
10. The documentation: the help in three parts, a User guide to every tool, five new tutorials, a full guide for extension developers, screenshots in both themes, and a new tutorial video.

The guides are on the website at https://syr3n3.github.io/pyrite/. What's left is the release, which is `npm.cmd run release minor`.

## Later

- **3D template art in Pyrite 32.** The 3D template keeps its generated textures and sprites, as they are seen through the lighting. Drawing them as `.pyart` like the 2D templates would let people recolour them the same way.
- **Aseprite files.** The art editor opens PNG costumes and its own `.pyart` files. Reading `.aseprite` files, layers and frames included, would let people bring work from there.
- **Very long scripts as blocks.** A script of 1,000 lines takes about 3 seconds to open as blocks, and 400 lines under a second. The goal is 0.3 seconds. The window stays usable meanwhile. Getting there means drawing only the blocks that are on the screen, which Blockly doesn't do.
- **Drag-to-dock panels.** The editor has resizable fixed regions today. Moving panels between regions, tabbing them together and floating them out is planned.
- **Recursion with locals.** A function that calls itself shares its locals between calls, because Scratch has no call stack, and the compiler warns about it. An opt-in `@recursive` decorator could keep locals in a list used as a stack instead.
- **The big examples on the libraries.** Dreadmoor Manor and Dreadmoor Crypt keep the engines they were written with, so their levels can't be opened in the map editor. Porting them to `tilemap` and `sector3d` would make better examples.
- **Functions from other scripts in My Blocks.** The palette lists the functions of the open script. Those of other modules can be typed in Python.
- **Importing every setting.** Importing an `.sb3` doesn't bring over the music tempo, or the settings of the video and text to speech extensions.
- **A signed installer.** Windows warns about programs without a paid certificate.
- **macOS and Linux.** The app runs there from source and the unit tests pass on Linux, but there is no installer, and the app tests only run on Windows. Three of them fail on Linux: Shift+Alt+F is not the format key there, a file written from outside the app doesn't appear in the file list, and opening a project from the file manager doesn't reach the window that is already open.
