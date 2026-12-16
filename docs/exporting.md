# Exporting

The **Build** menu makes three kinds of files. Exports go to your project's `build` folder unless you choose another place.

## For Scratch

**Export for Scratch (.sb3)** makes a normal Scratch project.

1. Go to scratch.mit.edu and make a project.
2. Choose File, then "Load from your computer", and pick the `.sb3`.
3. Share it.

The export says if the project is too big for Scratch, or uses a setting that only TurboWarp has. The badge above the preview shows the same thing while you work: **Scratch-accurate** or **TurboWarp**.

## As a web page

**Export web page (.html)** makes one file with the whole game in it. It opens in any browser, also without internet. You can put it on your own site or on itch.io, where you choose "This file will be played in the browser".

## As a Windows game

**Export Windows game (.exe)** makes a program for people who have neither Scratch nor Pyrite. The first time, Pyrite downloads the 92 MB Windows player from turbowarp.org and keeps it.

You get a `.zip`. Players unpack it and start the `.exe` inside. Because it isn't signed, Windows may ask first. They choose **More info**, then **Run anyway**.

## Build settings

| Setting                               | What it does                                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Stage width and height                | scratch.mit.edu only has 480 by 360.                                                                                  |
| 60 frames per second                  | Smoother, but the game has to be written for it. TurboWarp only.                                                      |
| High quality pen                      | Sharp pen lines at any size. TurboWarp only.                                                                          |
| Remove Scratch's limits               | More than 300 clones, and sprites that can leave the stage. TurboWarp only.                                           |
| print() in exported games             | Usually does nothing. It can show a speech bubble.                                                                    |
| Icon and colours                      | For the web page and the Windows game.                                                                                |
| Share cloud variables between players | Sends them to TurboWarp's public server, where anyone can change them. Otherwise they stay on each player's computer. |

Web pages and Windows games run on TurboWarp, so they can use all of it.

## Pictures and sounds made by code

Python files in a `generators` folder can draw pictures or make data before an export. They run with your own Python, which you choose in Settings. They are ordinary programs that can do anything on your computer, so they only run after you allow it for a project. Don't allow it for projects from people you don't trust.
