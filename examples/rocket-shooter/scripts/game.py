# What every sprite needs to know. Other scripts use it with "import game".

score = 0
best = 0
playing = False
rock_speed = 1.5

def new_game():
    global score, rock_speed
    score = 0
    rock_speed = 1.5

def set_playing(now):
    global playing
    playing = now

def hit_rock():
    global score, best, rock_speed
    score += 1
    best = max(best, score)
    # Every rock makes the next ones a little faster.
    rock_speed += 0.1
