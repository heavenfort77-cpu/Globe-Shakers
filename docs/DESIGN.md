# Globe Shakers GP: game design

What the game is as built in late December 2026. Values live in the code (`game/race_config.js`, `game/config.js`, `game/tracks.js`), each with a comment; where this page and the code differ, the code is right.

## The game in one paragraph
A kart racer where every track is sealed inside a festive snow globe on a child's shelf. Eight festival mascots race festival objects along the globe floor and up the glass. The Kid who owns the globes watches from outside, tips them, shakes them, and calls the whole race out loud.

**Always true**
1. You can tell you are tiny within one second of any race.
2. The Kid tipping and shaking the globe is the part no other racer has.
3. Losing is still funny.
4. Frame rate comes first.

Made for Jamference 6 (theme: Tiny Worlds; restriction: witty narrator).

## A cup
- Pick three of the eight globes, then a driver and a vehicle. The order on the table is the race order. Nothing is locked.
- Each race: 8 karts (you and 7 rivals), 3 laps, a random place on the grid.
- Points: 10, 8, 6, 5, 4, 3, 2, 1. A result board after each race, the cup standings after the third.

## Driving
Karts drive themselves; you steer and use two buttons.

| | Steer | GRIP | BOOST |
|---|---|---|---|
| Laptop, desktop | Left/Right or A/D | S or Down | Shift |
| Phone (held sideways) | Left thumb | Right button | Right button |

- **The Kid tips the globe** every 6 to 10 seconds; the eyes turn first, then a mitten shows. Downhill is fast, uphill slow, and the tip knocks karts sideways.
- **GRIP** plants the tyres: no knock, no slide, a little slower. Held through a tip it winds up; let go facing downhill for the **slingshot**, the fastest and longest boost.
- **BOOST** is a short burst from the blue bar, which fills on snow rides and downhill. It goes through every hazard.
- **Snow rides**: drive through an open ring and a current carries you through the air; pick up the arrows on the way. A ring shuts for 6 seconds after someone rides it.
- **Deep snow** lies beside every road and across it in marked stretches with one clear lane. It slows you by up to 35%.
- No item boxes, no drift button, no jumps.

## The Kid's game
- **Brace**: press GRIP while the eyes turn, before the mitten comes. Some looks are bluffs.
- **Show off**: a stretch of road glows gold where the Kid is watching. Slingshots, rides, boosts and passes there fill your shake meter.
- **Globe Shake**: whoever fills the meter first makes the Kid shake the globe. Everyone flies up and races upside down on the ceiling for about 5 seconds, then drops onto the globe's other layout. Tap GRIP on the beat for a boosted landing. At most two a race.

## One set-piece per globe
| Globe | Driver | Set-piece | What it asks |
|---|---|---|---|
| Christmas village | Santa | A toy train whistles and rolls out over the road | Timing |
| Toy workshop | Elf | Two conveyor belts, green with you, red against you, that swap | Picking the lane |
| Ice palace | Jack Frost | Sheets of bare ice | Holding GRIP |
| New Year's Eve | Father Time | Three rockets land one after another, on alternating sides | Weaving |
| Lunar New Year | Lion Dancer | A dragon breathes fire over one side of the road | Picking the side |
| Valentine's | Cupid | Chocolate puddles in a new pattern each time | Reading the road |
| Easter | Easter Bunny | Giant eggs roll toward the karts | Dodging, or smashing them with BOOST |
| Halloween | Jack-o'-Lantern | Ghosts drift across; a touch puts out the lights | Patience |

Rules they share: a clear warning well before the hazard, always a way past, never in the first seconds, never starting in a Globe Shake, and the balance measured over 60 races or more with and without them.

## Drivers and vehicles
Any driver can use any vehicle. Each has one perk.

| Driver | Weight | Perk | | Vehicle | Class | Perk |
|---|---|---|---|---|---|---|
| Santa | Heavy | Bumps slow him less | | Sleigh | Fast | Feels less of the deep snow |
| Elf | Medium | Winds the slingshot faster | | Wind-up tin car | Nimble | Longer slingshot |
| Jack Frost | Medium | Ride pick-ups fill BOOST double | | Ice skate | Balanced | Keeps more speed in GRIP |
| Father Time | Heavy | Faster on the last lap | | Party-popper rocket | Fast | Stronger BOOST, fills slower |
| Lion Dancer | Medium | Gates while boosting add time | | Dragon boat | Fast | Faster snow rides |
| Cupid | Light | One free beat in a shake | | Chocolate box | Balanced | Full BOOST bar each lap |
| Easter Bunny | Light | Rings catch from further away | | Giant egg | Nimble | Bounces off bumps |
| Jack-o'-Lantern | Heavy | Bumps shove harder | | Cauldron | Balanced | Feels less of the Kid's knock |

## Rivals
Path-following drivers with their own racing line, human reaction times and a will to win. A light rubber band keeps races close: none within one gate of the player, a little slower far ahead, a little faster far behind.

## The Kid as narrator
A dramatic little sports commentator who roasts whoever messes up: the racers are "my toys". The Kid speaks only when something happens, with pre-written, recorded lines and a short caption. Two big eyes under yarn hair and blue knitted mittens; never a full face.

## Look and sound
- Felt and yarn for the Kid and the drivers; glossy painted toys for everything else. A warm room, out of focus, behind the glass.
- One eurobeat song per globe. All sound effects are made in code.

## Gates every build must pass
- 60 frames a second on a real graphics chip, under 500 draw calls and half a million triangles, memory flat.
- Every kart finishes every track on both layouts; no kart over its speed cap.
- A new player can reach the top 4 in the Christmas village.
- The camera never ends up inside a prop or loses sight of the kart.
- Plays on phone (sideways), laptop and desktop.

The full list is `game/tests/run_all.sh`.
