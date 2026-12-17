# The levels, one after the other, each ROWS_PER_LEVEL rows high. They can be different widths.
# Each letter is a tile with a costume of the same name in the World sprite, like "tile g".
#   g grass   d dirt   b brick   ^ spikes   o coin   f the flag at the end
#   c a checkpoint   s a slime starts here   h the hero starts here
# Every row of a level should be as long as its first row.

ROWS_PER_LEVEL = 12

LEVELS = [
    # Level 1: the meadow
    "                                                           ",
    "                                                           ",
    "                                                           ",
    "                                                           ",
    "                                   o o o                   ",
    "                                  bbbbbbb                  ",
    "                 o o                                     f ",
    "                bbbbb                 o                 ggg",
    "          o                   s      ggg    o    o     gddd",
    " h       ggg        o       ggggg    ddd   ggg  ggg   gdddd",
    "ggggggggggdddg   gggggggg   ddddd    ddd   ddd  ddd  gddddd",
    "ddddddddddddddd  dddddddd   ddddd    ddd   ddd  ddd  dddddd",

    # Level 2: the hills
    "                                                                      ",
    "                                                                      ",
    "                                                                      ",
    "                                                                      ",
    "                                                                      ",
    "                             ooo       o                              ",
    "                   o         bbb      ggg                          f  ",
    "                  ggg         s      gdddg                   oo gggggg",
    " h    o o o      gdddg    ggggggg   gdddddg    c        s   ggggdddddd",
    "ggggggggggggg   gdddddg^^^ddddddd^^^ddddddd   ggg^^^ggggggggdddddddddd",
    "ddddddddddddd^^^dddddddgggdddddddgggddddddd   dddgggdddddddddddddddddd",
    "dddddddddddddgggddddddddddddddddddddddddddd   dddddddddddddddddddddddd",

    # Level 3: the brick bridges
    "                                                                            ",
    "                                                                            ",
    "                                                                            ",
    "                                      oo                                    ",
    "                                     bbbb                                   ",
    "                                                           o                ",
    "                o           c    bbb           s          bbb               ",
    " h        o    bbb         ggg          o    bbbb               bbb      f  ",
    "gggggg   bbb         bbb   ddd         bbb          bbb               gggggg",
    "dddddd                     ddd                                        dddddd",
    "dddddd^^^^^^^^^^^^^^^^^^^^^ddd^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^dddddd",
    "ddddddgggggggggggggggggggggdddggggggggggggggggggggggggggggggggggggggggdddddd",

    # Level 4: the tower
    "                                                                               ",
    "                           o o o            c         o o                   f  ",
    "                          bbbbbbb         bbbbb      bbbbb        o       ggggg",
    "                   o                                        bbb  bbb     gddddd",
    "                  bbb            o    bbb                               gdddddd",
    "            o                   bbb               s                    gddddddd",
    "           bbb      s     bbb             bbbbbbbbbbbbbb      o       gdddddddd",
    "      o            bbb                                       bbb     gddddddddd",
    " h   bbb                                                            gdddddddddd",
    "gggg          ggg                      ggg                   ggg   gddddddddddd",
    "dddd^^^^^^^^^^ddd^^^^^^^^^^^^^^^^^^^^^^ddd^^^^^^^^^^^^^^^^^^^ddd^^^dddddddddddd",
    "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd ",

    # Level 5: the long run home
    "                                                                                            ",
    "                                                                                            ",
    "                                                                                            ",
    "                                              ooo                                           ",
    "                   oo                        bbbbb                                          ",
    "                  bbbb                                       o                           f  ",
    "                              c        o                    bbb      c                 ggggg",
    " h      o o                s gggg     bbb      ^ s    bbb           gggg      o s o gggddddd",
    "gggggggggggggg   gggggg   gggddddgg         ggggggg               ggddddg   ggggggggdddddddd",
    "dddddddddddddd   dddddd   ddddddddd         ddddddd               ddddddd   dddddddddddddddd",
    "dddddddddddddd^^^dddddd^^^ddddddddd^^^   ^^^ddddddd^^^   ^^^^^^^^^ddddddd^^^dddddddddddddddd",
    "ddddddddddddddgggddddddgggdddddddddggg   gggdddddddggg   gggggggggdddddddgggdddddddddddddddd",
]
