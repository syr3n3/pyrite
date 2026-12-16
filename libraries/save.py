# Save codes: turns whole numbers into a short code players can write down, and back.
#
#     import save
#
#     save.begin()
#     save.add(level)
#     save.add(coins)
#     say("Your code is " + save.finish())
#
#     if save.load(answer()):
#         level = save.take()
#         coins = save.take()
#
# Take the numbers out in the order they were added. A mistyped code is refused.

# No I, O, 0 or 1, which are easy to mix up.
LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "2", "3", "4", "5", "6", "7", "8", "9"]

values = []
position = 0

# Starts a new code.
@no_refresh
def begin():
    values.clear()

# Adds a whole number, which may be negative.
@no_refresh
def add(number):
    rest = round(number) * 2
    if rest < 0:
        rest = -1 - rest
    # Four bits of the number in each letter. The fifth says that more follows.
    while rest > 15:
        values.append(rest % 16 + 16)
        rest = rest // 16
    values.append(rest)

@no_refresh
def checksum(count):
    total = 7
    for i in range(count):
        total = (total * 31 + values[i]) % 1021
    return total

# The finished code, in groups of four letters.
@no_refresh
def finish():
    total = checksum(len(values))
    values.append(total // 32)
    values.append(total % 32)
    code = ""
    for i in range(len(values)):
        if i > 0 and i % 4 == 0:
            code = code + "-"
        code = code + LETTERS[values[i]]
    return code

# Reads a code. False if it isn't one that finish() made.
@no_refresh
def load(code):
    global position
    position = 0
    values.clear()
    for i in range(len(code)):
        letter = code[i]
        if letter != "-" and letter != " ":
            value = LETTERS.index(letter)
            if value < 0:
                values.clear()
                return False
            values.append(value)
    count = len(values) - 2
    if count < 0:
        return False
    if values[count] * 32 + values[count + 1] != checksum(count):
        values.clear()
        return False
    values.pop()
    values.pop()
    return True

# The next number of a loaded code, or 0 when there are none left.
@no_refresh
def take():
    global position
    number = 0
    place = 1
    more = True
    while more and position < len(values):
        value = values[position]
        position += 1
        number += value % 16 * place
        place = place * 16
        more = value > 15
    if number % 2 == 1:
        return (0 - number - 1) / 2
    return number / 2
