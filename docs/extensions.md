# Making extensions

An extension adds things to Pyrite that anyone can install: libraries, blocks, templates, ready-made scripts, palettes, tilesets, pictures and sounds. It is a `.pyrext` file, which is a zip of ordinary files and an `extension.json` that says what they are.

Extensions can't hold JavaScript or any other program. Their libraries are Pyrite Python, compiled into the games that use them like Pyrite's own, so a game made with an extension is still just a Scratch project.

The [Weather extension](../examples/extensions/weather) has one of everything. Pack it with:

```
npm run extension -- examples/extensions/weather
```

That writes `examples/extensions/weather.pyrext`. In Pyrite, open **Extensions**, on the main page or at the top right of the editor, and click **Install from a file**.

## extension.json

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
  "blocks": [{ "function": "weather.start_rain", "label": "start rain with", "inputs": ["drops"] }],
  "templates": [{ "id": "rainy-day", "name": "Rainy day", "description": "...", "folder": "templates/rainy-day" }],
  "scripts": ["scripts/umbrella.py"],
  "palettes": ["palettes/storm.hex"],
  "tilesets": ["tilesets/clouds.png"],
  "pictures": ["pictures/cloud.png"],
  "sounds": ["sounds/thunder.wav"]
}
```

| Field                | What it is                                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                 | 2 to 40 lowercase letters, digits and dashes. Installing an extension with the same id updates it.                                                                        |
| `version`            | Three numbers, like `1.2.0`. Pyrite won't install an older version over a newer one.                                                                                      |
| `libraries`          | Python files that scripts can `import` by file name. They can't share a name with Pyrite's libraries or another extension's.                                              |
| `blocks`             | Blocks for library functions. `label` is what the block says, and `inputs` names each value the function takes. Add `"reporter": true` for a function that gives a value. |
| `templates`          | Project folders, with a `template.pyrite` like the ones in `resources/templates`, offered under New project.                                                              |
| `scripts`            | Ready-made scripts, shown in the Backpack. One that starts with `# pyrite: sprite=...` goes on the selected sprite; one without is a module.                              |
| `palettes`           | `.hex`, `.gpl` or `.png` palettes for the pixel art editor.                                                                                                               |
| `tilesets`           | PNG pictures of tiles, offered when making a tilemap.                                                                                                                     |
| `pictures`, `sounds` | Files people can add to a sprite from the Extensions window.                                                                                                              |

Every file listed has to be in the zip, and everything in the zip has to be something Pyrite uses as data. Pyrite checks all of this when the extension is installed, and says what is wrong if it can't install it.

## In projects

When a project uses an extension, by importing one of its libraries or adding something from it, Pyrite keeps a copy in the project's `extensions` folder. The project then opens and builds on computers without the extension, and keeps working if it is removed. Turning an extension off hides it from new projects, but projects that keep a copy still use theirs.
