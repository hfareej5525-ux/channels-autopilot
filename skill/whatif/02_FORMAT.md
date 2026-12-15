# WHAT-IF SCRIPT — full format (Lantern Studio reads this automatically)

Rules
- The whole script is inside ONE ```text code block. First line starts with #WHATIF.
- One item per line. Header lines are KEY: value. "|" separates fields, ";" separates list items.
- Scene: "@ <backdrop> | <mood>". 2-5 scenes per PART, 6-8 PARTs.
- Narration: "N: <text>" (≤ 22 words). The app makes one voice clip per N: line.
- Commands go on the line(s) right after the N: line they illustrate, each in [ ]. They start when that line starts.
- Items stay on screen until [clear], [remove id] or a new @ scene.
- Transition: "~ <id>" between scenes.
- Shorts: [short_start n "title"] on the first line of the Short, [short_end n] after its last line.
- Ids: only from 03_CATALOG.md. Missing → NEW_ASSETS line at the end.

Header
#WHATIF <n> | category: <space|earth|body|animals|tech|physics|history>
TITLE: …
ALT_TITLES: …; …
THUMB: "<2-4 words>" | <ids>
DESCRIPTION: …
TAGS: …, …, …
PIN: …
SOURCES: S1 <name> <url>; S2 …
FACTS: F1 <fact> (S1); F2 <fact> (S2); …

Body
##PART <n> | <title>
@ … | …
N: …
[ … ]
~ …
END: <question for comments> | <next video teaser>
NEW_ASSETS: <kind> <id> "<description>"

Full mini example (format only — never reuse the content)

```text
#WHATIF 0 | category: space
TITLE: What If the Moon Disappeared Tonight?
ALT_TITLES: The Night the Moon Vanished; Earth Without a Moon
THUMB: "MOON GONE?" | earth, moon, host shock
DESCRIPTION: The Moon vanishes in an instant. What happens to tides, nights and life on Earth?
TAGS: what if, moon, space, science
PIN: Would you notice first at night, or at the beach?
SOURCES: S1 NASA Moon facts https://science.nasa.gov/moon/facts/; S2 NOAA tides url: check
FACTS: F1 The Moon is about 3,474 km wide (S1); F2 The Moon causes most of Earth's tides (S2)
##PART 1 | The Night It Vanished
@ space | wonder
N: Tonight the Moon is gone. No crash, no light. It simply vanishes.
[short_start 1 "The Moon Just Vanished"] [planet earth at 0.5 0.55 size l] [planet moon at 0.82 0.3 size s anim fade] [sfx whoosh] [music wonder]
N: The Moon is about 3,474 kilometres wide, roughly a quarter of Earth.
[compare "Moon" 3474 "Earth" 12742 "km"] [fact F1]
N: And it pulls on our oceans every single day.
[clear] [icon wave at 0.5 0.6 size l anim rise] [host shock right]
~ whip_pan
@ ocean_surface | tense
N: Without it, the tides shrink to about a third.
[bars "With Moon:100; Without Moon:33" "% tide"] [fact F2] [short_end 1]
END: What would you miss most about the Moon? | Next: What if Earth stopped spinning?
```
