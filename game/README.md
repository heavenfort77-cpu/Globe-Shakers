# The game

- `index.html`, `main.js`, `title.js`, `config.js`: title and select screens, all their text and values.
- `race.html`, `race.js`, `race_config.js`: the race page, drawing and sound, and every value of the race.
- `dome_sim.js`, `dome_phys.js`, `kid_play.js`, `shake_ride.js`, `set_piece.js`: the rules. No drawing, so races also run in node.
- `*_art.js`, `road_snow.js`, `route_border.js`, `kart_art.js`, `kid3d.js` and others: the drawing.
- `tracks.js`, `track_geom.js`: the routes. `ride_picks.js`, `sky_picks.js`, `assets/camgrid.json`, `assets/colliders.json` are generated (see `docs/TRACKS.md`).
- `vendor/`: three.js r187 and Jolt Physics, both MIT.

## Checks
- Everything: `npm install`, serve this folder on port 8765, then `OUT=/tmp/suite bash tests/run_all.sh` (hours on one machine; on GitHub a push to a `suite-*` branch runs it as parallel jobs, a push to `perf-*` measures frame rate on a real graphics chip).
- Quick: `node tests/static_check.mjs`, `node tests/config_check.mjs`, `node tests/dome_sim_test.mjs`.

## Page options
`race.html?track=village&driver=santa&vehicle=sleigh&seed=5`; also `auto=1` (autopilot), `setpiece=0`, `snowroad=0`, `perks=0`, `bench=1` (frame rate card).
