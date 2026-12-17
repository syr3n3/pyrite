# Save codes: gives the player a short code for their progress, and takes it back later, so a
# game can carry on another day. Other scripts use it with "import save_codes":
#
#     save_codes.level = 3
#     save_codes.show_code()
#     ...
#     if save_codes.ask_for_code():
#         start_level(save_codes.level)
#
# Change what's saved by changing the variables and the two functions below.
import save

level = 1
coins = 0
lives = 3

def code():
    save.begin()
    save.add(level)
    save.add(coins)
    save.add(lives)
    return save.finish()

def show_code():
    say_for_secs(join("Your code: ", code()), 4)

# Asks for a code. Gives True and fills in the variables if it's a real one.
def ask_for_code():
    global level, coins, lives
    ask_and_wait("Type your code, or leave it empty to start again")
    if answer() == "":
        return False
    if not save.load(answer()):
        say_for_secs("That code doesn't look right.", 2)
        return False
    level = save.take()
    coins = save.take()
    lives = save.take()
    return True
