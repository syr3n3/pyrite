# From Scratch to Python

If you know Scratch, you already know most of Pyrite. Each block has a name in Python, and the editor shows both at once when you choose **Split**.

## Starting

| Scratch                  | Python                                |
| ------------------------ | ------------------------------------- |
| when green flag clicked  | `@when_flag_clicked` above a function |
| when [space] key pressed | `@when_key_pressed("space")`          |
| when I receive [go]      | `@when_i_receive("go")`               |
| when I start as a clone  | `@when_i_start_as_clone`              |

```python
@when_flag_clicked
def start():
    go_to_xy(0, 0)
    say("Hello!")
```

The function needs a name, but nothing else uses it. What's inside is moved in by four spaces. That is how Python shows what belongs together, where Scratch wraps a block around it.

## Loops and choices

| Scratch             | Python                |
| ------------------- | --------------------- |
| forever             | `while True:`         |
| repeat (10)         | `for i in range(10):` |
| repeat until <...>  | `while not ...:`      |
| if <...> then       | `if ...:`             |
| if <...> then, else | `if ...:` and `else:` |
| wait until <...>    | `wait_until(...)`     |
| stop [this script]  | `return`              |

`for i in range(10)` also counts for you. `i` is 0 the first time and 9 the last.

## Variables

| Scratch                         | Python                             |
| ------------------------------- | ---------------------------------- |
| set [score] to (0)              | `score = 0`                        |
| change [score] by (1)           | `score += 1`                       |
| a variable for all sprites      | `score = 0` at the top of a script |
| a variable for this sprite only | `hp: Local[int] = 3` at the top    |
| a cloud variable                | `best: Cloud[int] = 0` at the top  |

A function that changes a variable from the top of a script says so first:

```python
score = 0

@when_this_sprite_clicked
def clicked():
    global score
    score += 1
```

Without `global`, Python makes a new variable that only this function can see. Pyrite warns you when that happens.

## Lists

Scratch counts list items from 1. Python counts from 0.

| Scratch                                | Python                 |
| -------------------------------------- | ---------------------- |
| add [pear] to [fruit]                  | `fruit.append("pear")` |
| item (1) of [fruit]                    | `fruit[0]`             |
| item (last) of [fruit]                 | `fruit[-1]`            |
| replace item (2) of [fruit] with [fig] | `fruit[1] = "fig"`     |
| delete (1) of [fruit]                  | `del fruit[0]`         |
| delete all of [fruit]                  | `fruit.clear()`        |
| length of [fruit]                      | `len(fruit)`           |
| [fruit] contains [fig]?                | `"fig" in fruit`       |

## Operators

| Scratch                     | Python                          |
| --------------------------- | ------------------------------- |
| pick random (1) to (6)      | `random.randint(1, 6)`          |
| <> and <>, <> or <>, not <> | `and`, `or`, `not`              |
| (a) = (b)                   | `a == b`, with two equals signs |
| join [Score: ] (score)      | `f"Score: {score}"`             |
| letter (1) of [word]        | `word[0]`                       |
| (a) mod (b)                 | `a % b`                         |
| [sqrt] of (x)               | `math.sqrt(x)`                  |

`random` and `math` need `import random` or `import math` at the top of the script.

## My Blocks

A custom block is a function. Its inputs go in the brackets.

```python
def jump(height):
    for i in range(height):
        change_y_by(1)

@when_key_pressed("space")
def space():
    jump(40)
```

"Run without screen refresh" is `@no_refresh` above the function. Unlike a custom block, a function can give something back with `return`.

## Other sprites

In Scratch, a sprite can't tell another one what to do, except with messages. In Pyrite it can, and the messages are made for you:

```python
Enemy.hide()
Enemy.x = 100
```

## Bring your Scratch projects

Choose **Import .sb3...** on the main page. You get a new project with your blocks written as Python and all costumes and sounds. The `.sb3` isn't changed.
