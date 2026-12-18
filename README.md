> Pyrite was built with the help of Claude (Anthropic). Design, direction and testing by syr3n3.

# Pyrite

Pyrite is a desktop app for making Scratch games in Python. You write Python, see it as Scratch blocks whenever you like, and play the game right there in the editor. When it's done, export it to Scratch, to a web page or to a Windows program.

![The Pyrite editor, with a script next to the running game](docs/images/editor.png)

**[Download Pyrite for Windows](https://github.com/syr3n3/pyrite/releases/latest)** · [Watch the 4-minute tutorial](docs/images/tutorial.mp4) · [Read the tutorial](docs/tutorial.md)

## Install it

The quickest way is to open PowerShell (press Start, type `powershell`, press Enter) and paste this line:

```powershell
irm https://raw.githubusercontent.com/syr3n3/pyrite/main/install.ps1 | iex
```

It downloads the newest Pyrite, checks the download isn't damaged, installs it for you and opens it. You can [read the script](install.ps1) first. Run the same line again any time to reinstall.

Or get `Pyrite-Setup` from the [latest release](https://github.com/syr3n3/pyrite/releases/latest) and run it. There is also a portable zip that needs no installing.

Windows may say "Windows protected your PC", because the app isn't signed with a paid certificate. Choose **More info**, then **Run anyway**. Only do this for a file you got from the releases page here.

The installed app updates itself from this page. The portable one tells you when there is something newer.

## Your first game in two minutes

1. Open Pyrite, choose **2D Platformer** and press **Create project**.
2. Press **F5** and click the game. Run with the arrow keys and jump with the up arrow.
3. Double-click a script on the left and change a number, such as how fast the player runs.
4. Press F5 again.

To start from nothing instead, follow the [tutorial](docs/tutorial.md).

```python
# pyrite: sprite=Coin
import random

score = 0

@when_flag_clicked
def play():
    global score
    show_variable("score")
    while timer() < 30:
        if touching("Pyro"):
            score += 1
            go_to_xy(random.randint(-200, 200), random.randint(-140, 140))
```

## Guides

They are also in the app, under **Learn** and F1, and work offline, and on the [website](https://syr3n3.github.io/pyrite/).

Tutorials:

- [Your first game](docs/tutorial.md), a tour of Pyrite that makes a small game.
- [Make a platformer](docs/tutorial-platformer.md) from the template.
- [Draw and animate a character](docs/tutorial-character.md), [build a level with tiles](docs/tutorial-level.md), and [make music and sound effects](docs/tutorial-music.md).
- [Make an extension](docs/tutorial-extension.md).

The rest:

- The [User guide](docs/user-guide.md) has every tool.
- [Getting started](docs/getting-started.md) takes a finished game apart.
- [The Pyrite language](docs/language.md) says which Python works, and how it runs on Scratch.
- [API reference](docs/api.md) has every block and library.
- [From Scratch to Python](docs/from-scratch.md) is for people who know the blocks.
- [Making extensions](docs/extensions.md), for extension developers: building, testing, packing, sharing and the full reference.
- [Making 3D games](docs/3d-games.md), [Exporting](docs/exporting.md), [Limits of Scratch](docs/limits.md) and [Keyboard shortcuts](docs/shortcuts.md).
- [What's new](CHANGELOG.md) and the [roadmap](docs/roadmap.md).

## Building from source

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
git clone https://github.com/syr3n3/pyrite.git
cd pyrite
npm install
npm run build
npm start
```

`npm run dev` starts it with changes showing up as you save. `npm run dist` makes the installer in `dist/`.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how, and [Architecture](docs/architecture.md) explains how the code fits together.

## Licence

[MIT](LICENSE). The packages Pyrite is made with have their own licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Scratch is a project of the Scratch Foundation. Pyrite is not made or endorsed by them.
