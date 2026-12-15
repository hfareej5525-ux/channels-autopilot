# What If — Visual Catalog (the ONLY ids allowed)

Positions: x and y are 0-1 (0,0 = top left). Sizes: s, m, l, xl.

## Backdrops (@ line)
space, earth_orbit, sky_day, sky_night, sunset, ocean_surface, ocean_deep, city_day, city_night,
desert, ice, forest, mountains, volcano_land, lab, body_inside, underground, blank_grid

## Moods (@ line)
calm, wonder, tense, danger

## Planets / bodies — [planet <id> at x y size s|m|l|xl anim <anim>]
earth, moon, sun, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto, asteroid, comet, black_hole, star

## Icons — [icon <id> at x y size s|m|l anim <anim>]
person, crowd, child, astronaut, scientist, house, city, building, car, train, plane, rocket, ship, satellite,
tree, flower, grass, fish, shark, whale, bird, dog, cat, insect, dinosaur, bacteria, virus, cell,
heart, brain, lung, bone, eye, stomach, blood_drop, water_drop, ice_cube, fire, smoke, cloud, rain_cloud,
lightning, snowflake, tornado, wave, volcano, mountain, rock, sand, crystal, atom, magnet, battery,
bulb, phone, computer, robot, money, food, wheat, apple, clock, hourglass, thermometer, calendar,
ruler, scale, warning, check, cross, question, star_icon, explosion

## Animations (anim)
pop, fade, float, spin, fall, rise, grow, shrink, shake, pulse, orbit, drift_left, drift_right

## Info commands
[title "<text>"]                         big headline in the centre
[label "<text>" at x y]                   small caption
[count <from> to <to> "<unit>"]          animated number counter
[compare "<A>" <num> "<B>" <num> "<unit>"]   two scaled circles/bars side by side
[bars "<label>:<num>; <label>:<num>; …" "<unit>"]   bar chart (2-6 bars)
[timeline "<time>: <event>; <time>: <event>; …"]   steps appear one by one
[arrow <id> to <id> "<label>"]            arrow between two shown items
[meter <label> <0-100>]                   gauge (danger level, temperature, etc.)
[fact F<n>]                               small source badge for that fact
[clear]                                   remove all items (keep backdrop)
[remove <id>]                             remove one item

## Host (mascot "Dot", a small round curious robot) — [host <pose> <left|right>]
wave, point, think, shock, laugh, scared, explain, hide

## Camera / effects
[zoom in <id>] [zoom out] [pan left|right] [shake] [flash]
[particles snow|fire|stars|rain|dust|bubbles|sparks|ash]

## Sound
[sfx whoosh|pop|boom|rumble|alarm|tick|ding|wind|water|crack|heartbeat|beep]
[music wonder|calm|tension|danger|epic|none]

## Transitions (~ line)
cut, fade, dip_black, whip_pan, zoom_through, iris

## Shorts markers
[short_start <n> "<title>"] … [short_end <n>]
