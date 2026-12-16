# A table of the best scores, shared between players through one cloud variable.
#
#     import leaderboard
#
#     place = leaderboard.submit(score)
#     leaderboard.draw(0, 100)
#
# Cloud variables work on scratch.mit.edu for signed-in players with the Scratcher status, and
# in exported games when sharing is on in Build settings. Anyone can change a cloud variable, so
# don't rely on the scores being honest.

import text

# Letters are stored as two digits each, starting at 10 for A.
LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "-", "_"]

# A cloud variable holds 256 digits. An entry is a 6 digit score, the length of the name in 2
# digits and up to 12 letters, so 7 of them fit after the 1 everything starts with.
PLACES = 7
LONGEST_NAME = 12
HIGHEST_SCORE = 999999

board: Cloud[int] = 0

names = []
scores = []

@no_refresh
def digits(number, count):
    out = str(number)
    while len(out) < count:
        out = "0" + out
    return out

@no_refresh
def part(words, start, count):
    out = ""
    for i in range(start, start + count):
        out = out + words[i]
    return out

# Reads the table from the cloud into names and scores, best first.
@no_refresh
def refresh():
    names.clear()
    scores.clear()
    stored = str(board)
    if stored[0] != "1":
        return
    at = 1
    while at + 8 <= len(stored):
        score = int(part(stored, at, 6))
        length = int(part(stored, at + 6, 2))
        at += 8
        # Something else has been written there.
        if length < 1 or length > LONGEST_NAME or at + length * 2 > len(stored):
            return
        name = ""
        for i in range(length):
            number = int(part(stored, at + i * 2, 2))
            if number < 10 or number >= 10 + len(LETTERS):
                return
            name = name + LETTERS[number - 10]
        at += length * 2
        names.append(name)
        scores.append(score)

@no_refresh
def store():
    global board
    out = "1"
    for i in range(len(names)):
        name = names[i]
        out = out + digits(scores[i], 6) + digits(len(name), 2)
        for j in range(len(name)):
            out = out + str(LETTERS.index(name[j]) + 10)
    board = out

# A name with only the letters the table can hold.
@no_refresh
def clean(name):
    out = ""
    for i in range(len(name)):
        at = LETTERS.index(name[i])
        if at >= 0 and len(out) < LONGEST_NAME:
            out = out + LETTERS[at]
    return out

# Enters a score under a name. Gives the place it got, from 1, or 0 if it isn't in the table. A
# player has one entry, their best.
@no_refresh
def submit_as(name, score):
    refresh()
    name = clean(name)
    score = min(max(round(score), 0), HIGHEST_SCORE)
    if name == "":
        return 0
    old = names.index(name)
    if old >= 0:
        if scores[old] >= score:
            return old + 1
        del names[old]
        del scores[old]
    place = 0
    for i in range(len(scores)):
        if scores[i] >= score:
            place += 1
    if place >= PLACES:
        return 0
    names.insert(place, name)
    scores.insert(place, score)
    while len(names) > PLACES:
        names.pop()
        scores.pop()
    store()
    return place + 1

# Enters a score for the player. Players who aren't signed in have no name, so they get 0.
@no_refresh
def submit(score):
    return submit_as(username(), score)

# Draws the table with its first line at y and its middle at x.
@no_refresh
def draw(x, y):
    refresh()
    if len(names) == 0:
        text.draw_centered("NO SCORES YET", x, y)
    for i in range(len(names)):
        line_y = y - i * text.LINE_HEIGHT
        text.draw(str(i + 1), x - 140, line_y)
        text.draw(names[i], x - 110, line_y)
        text.draw_right(str(scores[i]), x + 140, line_y)
