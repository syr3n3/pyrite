# Writes text on the stage by stamping one costume per letter.
#
# Pyrite adds the letter costumes to every sprite that imports this file, after the sprite's
# own costumes. Stamps stay until erase_all(), so a game that redraws every frame draws its
# text again each time too.
#
#     import text
#
#     text.draw_centered("GAME OVER", 0, 40)

# A letter at size 1 takes 12 steps across, with the gap after it.
LETTER_WIDTH = 12
LINE_HEIGHT = 20

scale = 1

# 1 is the normal size, 2 is twice as big.
@no_refresh
def set_scale(new_scale):
    global scale
    scale = new_scale

# How wide the words will be, without the gap after the last letter.
@no_refresh
def width(words):
    return (len(words) * LETTER_WIDTH - 2) * scale

# x is the left edge of the first letter and y the middle of the line.
@no_refresh
def draw(words, x, y):
    old_costume = costume_number()
    old_size = size()
    set_size_to(100 * scale)
    at = x + 5 * scale
    for i in range(len(words)):
        letter = words[i]
        # Scratch pushes sprites back onto the stage, so letters past the edge are skipped.
        if letter != " " and abs(at) < 240:
            switch_costume_to("font:" + letter)
            go_to_xy(at, y)
            stamp()
        at += LETTER_WIDTH * scale
    switch_costume_to(old_costume)
    set_size_to(old_size)

# x is the middle of the words.
@no_refresh
def draw_centered(words, x, y):
    draw(words, x - width(words) / 2, y)

# x is the right edge of the last letter.
@no_refresh
def draw_right(words, x, y):
    draw(words, x - width(words), y)

# Starts a new line where a word would go past max_width. Returns how many lines it took.
@no_refresh
def draw_wrapped(words, x, y, max_width):
    line = ""
    word = ""
    lines = 0
    for i in range(len(words) + 1):
        letter = " "
        if i < len(words):
            letter = words[i]
        if letter != " ":
            word = word + letter
        elif line == "":
            line = word
            word = ""
        elif width(line + " " + word) <= max_width:
            line = line + " " + word
            word = ""
        else:
            draw(line, x, y - lines * LINE_HEIGHT * scale)
            lines += 1
            line = word
            word = ""
    if line != "":
        draw(line, x, y - lines * LINE_HEIGHT * scale)
        lines += 1
    return lines
