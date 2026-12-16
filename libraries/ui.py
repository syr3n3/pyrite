# Menus, buttons and bars, drawn with the pen and the text library.
#
#     import ui
#
#     ui.clear_menu()
#     ui.add_item("Play")
#     ui.add_item("How to play")
#     choice = ui.choose(0, 20)
#
# choose() waits for the player and gives the number of the item, counting from 0. It works
# with the arrow keys or W and S, Space or Enter, and the mouse.

import text

PANEL_COLOR = "#2b2a31"
CHOSEN_COLOR = "#a47e1b"

items = []
mouse_was_down = False

# A filled box with its middle at (x, y).
@no_refresh
def box(x, y, box_width, box_height, color):
    pen = min(box_width, box_height, 8)
    left = x - box_width / 2 + pen / 2
    right = x + box_width / 2 - pen / 2
    bottom = y - box_height / 2 + pen / 2
    top = y + box_height / 2 - pen / 2
    set_pen_color_to(color)
    set_pen_size_to(pen)
    lines = math.ceil((box_height - pen) / (pen * 0.75))
    for i in range(lines + 1):
        line_y = bottom
        if lines > 0:
            line_y = bottom + (top - bottom) * i / lines
        go_to_xy(left, line_y)
        pen_down()
        go_to_xy(right, line_y)
        pen_up()

# How full something is, from 0 to 1, such as hp / 100.
@no_refresh
def bar(x, y, bar_width, bar_height, amount, color):
    box(x, y, bar_width, bar_height, PANEL_COLOR)
    full = min(max(amount, 0), 1) * (bar_width - 4)
    if full >= 1:
        box(x - bar_width / 2 + 2 + full / 2, y, full, bar_height - 4, color)

# Whether the mouse is over a box of this size with its middle at (x, y).
@no_refresh
def mouse_over(x, y, box_width, box_height):
    return abs(mouse_x() - x) <= box_width / 2 and abs(mouse_y() - y) <= box_height / 2

# Draws a button. True in the frame the player clicks it. For several buttons on one screen,
# call end_frame() after the last one.
@no_refresh
def button(words, x, y, button_width):
    over = mouse_over(x, y, button_width, 28)
    if over:
        box(x, y, button_width, 28, CHOSEN_COLOR)
    else:
        box(x, y, button_width, 28, PANEL_COLOR)
    text.draw_centered(words, x, y)
    return over and mouse_down() and not mouse_was_down

# Remembers whether the mouse is down, so one click presses one button.
@no_refresh
def end_frame():
    global mouse_was_down
    mouse_was_down = mouse_down()

# Starts a new menu.
@no_refresh
def clear_menu():
    items.clear()

# Adds a line to the menu, below the others.
@no_refresh
def add_item(words):
    items.append(words)

# How wide the menu is, with room for its longest line.
@no_refresh
def menu_width():
    widest = 80
    for i in range(len(items)):
        widest = max(widest, text.width(items[i]))
    return widest + 32

# Draws the menu without waiting. chosen is the number of the bright item.
@no_refresh
def draw_menu(x, y, chosen):
    for i in range(len(items)):
        color = PANEL_COLOR
        if i == chosen:
            color = CHOSEN_COLOR
        box(x, y - i * 34, menu_width(), 28, color)
        text.draw_centered(items[i], x, y - i * 34)

# Which item the mouse is on, or -1.
@no_refresh
def item_under_mouse(x, y):
    for i in range(len(items)):
        if mouse_over(x, y - i * 34, menu_width(), 28):
            return i
    return -1

# Shows the menu with its first item at (x, y) and waits until one is chosen.
def choose(x, y):
    chosen = 0
    old_under = 0 - 1
    # Only new presses count, so whatever was held to get here has to be let go first.
    old_up = True
    old_down = True
    old_pick = True
    while True:
        up = key_pressed("up arrow") or key_pressed("w")
        down = key_pressed("down arrow") or key_pressed("s")
        under = item_under_mouse(x, y)
        pick = key_pressed("space") or key_pressed("enter") or (mouse_down() and under >= 0)
        if up and not old_up:
            chosen = (chosen - 1) % len(items)
        if down and not old_down:
            chosen = (chosen + 1) % len(items)
        # The mouse only takes over when it moves onto an item.
        if under >= 0 and under != old_under:
            chosen = under
        draw_menu(x, y, chosen)
        if pick and not old_pick:
            return chosen
        old_up = up
        old_down = down
        old_pick = pick
        old_under = under
