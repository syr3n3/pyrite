# Make music and sound effects

Make a jump sound and a theme tune, and play them in a game. It takes about 20 minutes.

## A sound effect

Make a project from **Blank 2D**. Open the **+** menu and pick **Sound effect...**.

![The sound effect maker on a power-up sound](screenshots/sounds-light.png)

Click **Jump**. Each click makes a new jump, a little different, so click until one sounds right. The sliders change it: the wave, the pitch and how it slides, wobble, how it starts and fades, and the volume. Name it `jump`, choose **Pyro** under **Add to**, and click **Add to**.

The **Library** tab has 40 ready-made effects and 10 music loops, all free to use however you like.

Play it from Pyro's script when the up arrow is pressed:

```python
@when_key_pressed("up arrow")
def jump():
    start_sound("jump")
```

## A tune

Open **+** and pick **Music...**. Name it `theme`, and start from **An empty song**, or from one of the loops to change.

![The music editor with the adventure loop](screenshots/music-light.png)

- The tracks are on the left. Each has an instrument: piano, organ, bass, strings, bell, flute, chiptune and more. **Add a track** adds another, up to 8, and **Add drums** a drum track.
- Click on the grid to add a note, and drag to make it longer. **New notes** sets how long a click makes them. Right click removes a note.
- A drum track is a grid of hits, one row for each drum.
- **Tempo** is the speed in beats a minute, and **Bars** the length.
- **Loop** makes the end run smoothly into the start, for music that plays over and over.

Every save writes the song as a sound, in `assets/music`. Choose the stage under **Add the song to** and click **Add as a sound**.

## Play it

Put a script on the stage: **+**, **Script...**, and choose **Stage** under **Belongs to**.

```python
# pyrite: stage
# Plays the theme over and over while the game runs.

MUSIC = True

@when_flag_clicked
def music():
    while MUSIC:
        play_sound_until_done("theme")
```

Press F5. Setting `MUSIC` to `False` turns it off; the templates have the same switch in `settings.py`.
