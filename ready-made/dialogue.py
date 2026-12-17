# Conversations: a sprite says lines one after another, and the player presses Space or clicks
# for the next. Other scripts use it with "import dialogue":
#
#     dialogue.add("Hello!")
#     dialogue.add("The key is in the cave.")
#     dialogue.talk()
#
# talk() waits until the last line has been read. Several sprites can take turns.

lines = []
talking = False

def add(line):
    lines.append(line)

@no_refresh
def pressed():
    return key_pressed("space") or mouse_down()

# Says every line added, waiting for the player after each, then forgets them.
def talk():
    global talking
    talking = True
    for i in range(len(lines)):
        say(lines[i])
        wait_until(not pressed())
        wait_until(pressed())
    wait_until(not pressed())
    say("")
    lines.clear()
    talking = False

# Asks the player a question and gives their answer.
def ask(question):
    ask_and_wait(question)
    return answer()
