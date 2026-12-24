# The eight tracks

Data: `game/tracks.js`. Geometry: `game/track_geom.js`. Gate: `game/tests/track_check.py`. Route specs: `game/tools/routes/<id>.json`.

Each globe has two layouts, A and B; a Globe Shake swaps them. The difficulty index is measured by the track gate and sets the Easy, Medium or Hard label on the select screen (under 22 Easy, under 40 Medium).

| Globe | Difficulty | Label |
|---|---|---|
| Christmas village | 16.7 | Easy |
| Toy workshop | 19.6 | Easy |
| Easter | 24.4 | Medium |
| Lunar New Year | 25.6 | Medium |
| Halloween | 34.7 | Medium |
| Valentine's | 42.1 | Hard |
| Ice palace | 48.6 | Hard |
| New Year's Eve | 51.9 | Hard |

## The routes
- **Toy workshop**: the long straight by the workshop, round the canopy post, behind the workshop, down the left glass, back past the conveyor. B takes the high glass behind the workshop.
- **Easter**: through the meadow and an opened fence, along the right glass, across the back, up the back-left glass, then down the left side of the meadow to a last straight on the grass. B takes the right glass wider.
- **Lunar New Year**: the front street, outside the drum on the glass, through the temple gate into lantern street, a slalom under the dragon, a hairpin, dragon street under the red gate. B takes the middle street.
- **Valentine's**: under the heart arch and straight through the candy shop, up the left glass, between the cupcakes, round the picnic. B goes higher on the glass.
- **New Year's Eve**: the front straight, the left glass, esses in front of the clock tower, past the party lights, round the champagne tower, the right glass. B has a straighter middle.
- **Halloween**: past the gravestones, between fence and graves, behind the haunted house, down the right glass, past the big pumpkin, a graveyard weave. B goes higher behind the house.
- **Ice palace**: in front of the palace, round the fountain, up the right glass, a squeeze between tower and crystals, the back glass, down past the palace. B adds hairpins on the left glass.

Layouts are original. They borrow corner types from real circuits and racing games; none is traced.

## The gate
Per layout: no kinks, a lap of 36 to 46 s, bends a kart can drive, props clear of the lane, no overlap, at least 65% on the floor, a straight start, B within 10% of A; then difficulty rising with rank. Known open lines: Easter's floor share (54% and 47%) and the difficulty order.

## Snow rides
`node tools/ride_picks.mjs` runs the game's own search for ride arcs and keeps one only if the kart stays 5 mm and the camera 4 mm clear of every prop, with the kart always in sight. `python3 -I tools/ride_picks.py --check` is a second, independent check in another language; a disagreement counts as a bug.

## Making a route (from `game/`)
1. `node tests/track_sample.mjs /tmp/t.json`, then look at the props with `tools/route_view.py` and `tools/prop_list.py`.
2. Write a spec in `tools/routes/<id>.json`: waypoints for A and B, and the two they share.
3. `POLISH=24 python3 -I tools/route_make.py tools/routes/<id>.json --png out.png`.
4. After any change to a route or prop: `tests/track_sample.mjs`, `tools/colliders.py`, `tools/camgrid.py`, `tools/ride_picks.mjs` (then the check), `tools/sky_picks.mjs`, and the difficulty value in `config.js`.

## Lessons
- Judge a route by its polished lap; kinks inflate the lap before that.
- A drive-through needs doors about 40 mm wide at this scale. Pin the road through a doorway with waypoints on its centre line.
- Judge props with exact triangle tests; coarse height maps overstate roofs and cones.
- Store prop heights in full: in 8 bits everything above 255 mm vanished for the camera.
