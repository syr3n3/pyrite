# Making extensions

An extension adds things to Pyrite that anyone can install: libraries, blocks, templates, ready-made scripts, palettes, tilesets, pictures and sounds. It is a `.pyrext` file, which is a zip of ordinary files and an `extension.json` that says what they are.

Extensions can't hold JavaScript or any other program. Their libraries are Pyrite Python, compiled into the games that use them like Pyrite's own, so a game made with an extension is still just a Scratch project. For a first one, follow [Make an extension](tutorial-extension.md).

## Building

An extension is a folder with `extension.json` at the top and the files it lists, in any folders you like:

```
weather/
  extension.json
  libraries/weather.py
  scripts/umbrella.py
  templates/rainy-day/template.pyrite  (and the rest of a project)
  palettes/storm.hex
  tilesets/clouds.png
  pictures/cloud.png
  sounds/thunder.wav
```

- **Libraries** are modules, written like any Pyrite script without a `# pyrite:` line. Scripts use them with `import` and the file's name. Comments above a function are its help in the editor, so write them for the people using it.
- **Blocks** give library functions their own wording in the blocks view. They are listed in `extension.json`; there is nothing to write in the library.
- **Templates** are whole projects. Make one in Pyrite, then copy its folder in and give it a `template.pyrite` (a copy of the project's `.pyrite` file). The name and title in it are replaced with the new project's.
- **Scripts** are ready-made scripts, shown in the Backpack tab. One that starts with `# pyrite: sprite=...` goes on the selected sprite, and one without is added as a module. Its first comment line describes it.
- **Palettes**, **tilesets**, **pictures** and **sounds** are files people add from the Extensions window, the art editor's **Colours** panel, and **New tilemap**.

## Testing

Pack the folder and install it from the Extensions window. Pyrite checks everything when it installs, and says what is wrong if it can't. Then try each part in a project:

- `import` each library in a script, run it, and look at the Output tab for warnings.
- Switch the script to **Blocks** to see the blocks' wording, and find them in the **Extensions** category.
- Make a project from each template, from the main page, and play it.
- Add each ready-made script, picture and sound, and choose each palette and tileset.

To try a change, raise the version, pack it and install it again. Pyrite won't install an older version over a newer one; remove the extension first to go back.

## Packing

An extension is a zip ending in `.pyrext`. On Windows, select everything in the folder, right-click, choose **Send to** and **Compressed (zipped) folder**, and rename the zip. Zipping the folder itself works too.

With Pyrite's source code, `npm run extension -- path/to/folder` packs a folder into a `.pyrext` next to it, with the same bytes every time.

An extension can be up to 20 MB packed and 40 MB unpacked.

## Sharing

Put the `.pyrext` file anywhere people can download it. Say what it adds and which licence it uses, so people know what they can do with games made with it.

When a project uses an extension, by importing one of its libraries or adding something from it, Pyrite keeps a copy in the project's `extensions` folder. The project then opens and builds on computers without the extension, and keeps working after it is removed. Where the project's copy and the installed one differ, the newer version is used. Turning an extension off hides it from new projects, but never breaks one that keeps a copy.

## Reference

```json
{
  "format": 1,
  "id": "weather",
  "name": "Weather",
  "version": "1.0.0",
  "author": "Pyrite",
  "description": "Rain and snow for any game.",
  "licence": "CC0-1.0",
  "libraries": ["libraries/weather.py"],
  "blocks": [
    { "function": "weather.start_rain", "label": "start rain with", "inputs": ["drops"] },
    { "function": "weather.is_raining", "label": "raining?", "inputs": [], "reporter": true }
  ],
  "templates": [{ "id": "rainy-day", "name": "Rainy day", "description": "...", "folder": "templates/rainy-day" }],
  "scripts": ["scripts/umbrella.py"],
  "palettes": ["palettes/storm.hex"],
  "tilesets": ["tilesets/clouds.png"],
  "pictures": ["pictures/cloud.png"],
  "sounds": ["sounds/thunder.wav"]
}
```

| Field                              | What it is                                                                                                                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`                           | Always 1. A higher number means the extension needs a newer Pyrite.                                                                                                                                                                                                             |
| `id`                               | 2 to 40 lowercase letters, digits and dashes, starting with a letter. Installing an extension with the same id updates it.                                                                                                                                                      |
| `name`                             | What people see.                                                                                                                                                                                                                                                                |
| `version`                          | Three numbers, like `1.2.0`. Each part is compared as a number, so `1.10.0` is newer than `1.9.0`.                                                                                                                                                                              |
| `author`, `description`, `licence` | Shown in the Extensions window. The licence is an SPDX name, such as `CC0-1.0` or `MIT`.                                                                                                                                                                                        |
| `libraries`                        | `.py` files. The file name is the module name: lowercase letters, digits and `_`, not the name of one of Pyrite's libraries or another extension's.                                                                                                                             |
| `blocks`                           | One for each library function with a block. `function` is `module.function`; `label` is what the block says; `inputs` names each of the function's values, and needs as many names as it has values. `"reporter": true` makes a round block, for a function that gives a value. |
| `templates`                        | `id` (lowercase letters, digits and dashes), `name`, `description`, and `folder`, which holds a `template.pyrite` and the rest of the project.                                                                                                                                  |
| `scripts`                          | `.py` ready-made scripts.                                                                                                                                                                                                                                                       |
| `palettes`                         | `.hex` (one colour a line), `.gpl` (GIMP) or `.png` palettes.                                                                                                                                                                                                                   |
| `tilesets`                         | `.png` pictures of tiles. The tile size is chosen when a map is made from one.                                                                                                                                                                                                  |
| `pictures`                         | `.png`, `.svg`, `.jpg`, `.gif` or `.bmp`.                                                                                                                                                                                                                                       |
| `sounds`                           | `.wav`, `.mp3` or `.ogg`.                                                                                                                                                                                                                                                       |

Every listed file has to be in the zip, under the right kind. Files can only be Python, pictures, sounds and data: an extension with `.js`, `.html`, `.exe` or any other program in it is refused, even if it isn't listed. File names are letters, digits, spaces, dots, dashes and `_`.

## The example

The [Weather extension](https://github.com/syr3n3/pyrite/tree/main/examples/extensions/weather) in Pyrite's source code has one of each: a library that draws rain and snow with the pen, five blocks, a "Rainy day" template, an umbrella that follows the mouse, a stormy palette, a tileset of clouds, two pictures and two sounds. Pack it with `npm run extension -- examples/extensions/weather`, or zip the folder.
