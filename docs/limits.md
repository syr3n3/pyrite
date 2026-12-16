# Limits of Scratch

These come from Scratch. Pyrite tells you when you get close to one, where it can.

## Sizes

| What                                     | Limit                                                           |
| ---------------------------------------- | --------------------------------------------------------------- |
| Code and lists together (`project.json`) | 5 MB on scratch.mit.edu. The status bar shows how much you use. |
| One picture or sound                     | 10 MB                                                           |
| Stage                                    | 480 by 360                                                      |
| Clones at the same time                  | 300                                                             |
| Items in one list                        | 200,000                                                         |
| Cloud variables                          | 10, with numbers of up to 256 digits                            |
| Frames per second                        | 30                                                              |

The stage size, the number of clones and the frame rate can be raised in Build settings. The game then needs TurboWarp, or an export as a web page or Windows game.

## Things that surprise people

- **Nothing stops with an error.** Reading past the end of a list gives an empty value. The runtime checks in the preview write such things to Output, with the line.
- **Sprites can't leave the stage.** Scratch pushes them back, so about 15 steps always show. Use `hide()`.
- **Text ignores capitals** when it's compared: `"A" == "a"` is true.
- **A game loop takes a frame each time round** if it moves or draws something. Functions with `@no_refresh` don't.
- **The first frame matters.** Every script that waits for the flag starts in the same frame, in an order you shouldn't rely on. Send a message when everything is ready.
- **Costume switches and stamps are cheap, pen lines a little less, and reading long lists in a loop adds up.** If a game is slow, look at Performance first.

## Cloud variables

They work on scratch.mit.edu for signed-in players with the Scratcher status. They only hold numbers, they change at most about 10 times a second, and anyone can change them. The [leaderboard library](api.md#leaderboard) stores names and scores in one.

## Numbers

Numbers are as exact as in Python's `float`: about 16 digits. Whole numbers are exact up to 9,007,199,254,740,992.
