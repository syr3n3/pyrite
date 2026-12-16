# Architecture

This is a map of the code for people who want to change it. [Decisions](decisions.md) has the reasons behind the choices.

## The big picture

Pyrite is an [Electron](https://www.electronjs.org) app in three parts, plus a compiler that knows nothing about any of them.

```text
packages/compiler   Python text -> Scratch project, and back. No files, no window.
src/main            Files, exporting, updates. Runs in Node.
src/preload         The only door between main and the window.
src/renderer        Everything on the screen. React.
src/shared          Types and code that main and the window both use.
libraries           The Python libraries games can import.
resources/templates Starter projects.
examples            Finished games.
```

## From Python to a running game

1. **Parse.** `syntax/` in the compiler splits a script into tokens and builds a tree. It keeps going after a mistake, so the editor has something to work with while you type.
2. **Collect.** `compile/program.ts` finds every script's owner, functions and variables.
3. **Lower.** `compile/lower/` turns the tree into blocks. Return values, `break` and early exits are worked out here, because Scratch has none of them.
4. **Emit.** `emit.ts` gives the blocks ids and writes `project.json`, with a source map from block to line.
5. **Pack.** `src/main/build/` converts pictures and sounds and zips everything into an `.sb3`.
6. **Play.** The preview loads that file into TurboWarp's player, in a frame of its own. Errors come back through the source map.

Every export uses the same build, so what you play is what you ship.

## The compiler is also the editor's brain

`service/` answers what the editor asks: suggestions, hover text, go to definition, rename, the picture of a block. It runs in a worker (`src/renderer/code/language.worker.ts`), so a long script never blocks typing.

`api/table.ts` lists every block: its Python name, Scratch opcode, arguments and help text. The compiler, the suggestions, the blocks palette and the [API reference](api.md) are all made from it. **To add or change a block, start there.**

## Blocks are a view

The Python text is the only thing that's saved. `blocks/to-blocks.ts` makes blocks from it and `blocks/from-blocks.ts` makes text from blocks. When a block changes, only the lines of its script are written again, so comments and formatting elsewhere stay. `tests/blocks-roundtrip.test.ts` checks that every game in the repository survives the trip.

## State in the window

`src/renderer/state/` has small [zustand](https://zustand.docs.pmnd.rs) stores, one for each subject: the project, open code, the preview, the layout, exports. Components read from stores and call their functions. Files are only touched through `window.pyrite.invoke(...)`, and `src/shared/ipc.ts` has the type of every call.

Nothing is written to a project except through `src/main/project/`. It writes to a temporary file and renames it, notices changes by other programs, and keeps a journal for recovery after a crash.

## Levels and 3D

`.map` files are text. `src/shared/levels/` reads, checks and edits them, and the map editor draws the result. When a game is built they become lists, which `libraries/sector3d.py` draws at run time.

## Tests

| Where                    | What it checks                                                 |
| ------------------------ | -------------------------------------------------------------- |
| `packages/compiler/test` | The language: every construct, error and block                 |
| `src/**/*.test.ts`       | Files, importing, exporting, stores                            |
| `tests`                  | Whole games running in Scratch's engine, and the documentation |
| `e2e`                    | The real app, used with a mouse and a keyboard                 |

`npm run test:e2e` also takes the pictures in `docs/screenshots/`. Set `PYRITE_EXE` to the path of an installed `Pyrite.exe` to run those tests on it.

## Making the documentation

- `npm run docs:api` writes the API reference and the block pictures.
- `npm run docs:notices` writes the list of packages and licences.
- `npm run site` makes the website from these guides, in `out/site`.
- `scripts/tutorial-video/record.mjs` uses the app to record the tutorial video and the pictures in the guides.

## Releases

A tag such as `v0.2.0` starts `.github/workflows/release.yml`. It tests, builds the installer with the settings in `electron-builder.yml` and publishes a GitHub release. Installed copies read `latest.yml` from the newest release to update themselves.
