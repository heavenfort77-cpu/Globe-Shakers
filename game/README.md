# Globe Shakers GP: game (plain-shape stage)

Select scene, GDD section 13 step 1: the Kid's mitten takes a snow globe off the shelf, the player picks a driver and a vehicle, the mitten drops the kart into the globe. Plain shapes; the mitten is the approved Kid asset (`assets/mittens.json`: the six hand nodes of `art/kid/out/kid.glb`, copied byte for byte by `tools/mittens_subset.py`), shown in its approved base colours.

## Run
Serve this folder (any static server), open `index.html`. Query options: `?speed=8` (test speed), `?tier=medium|low` (locks the tier), `?debug` (exposes scene objects to tests).

## Files
- `config.js`: every tunable value, the eight globes, drivers and vehicles, all player-facing text and the Kid's placeholder captions.
- `main.js`: the scene. Per-frame and per-event code sits between `FRAME`/`EVENT` markers.
- `vendor/`: three.js r187 (MIT), GLTFLoader, BufferGeometryUtils, SkeletonUtils.

## Checks
- `node tests/static_check.mjs`: no allocations, closures, array chains, lookups, audio nodes or unchecked DOM writes in FRAME/EVENT code.
- `node tests/config_check.mjs`: eight of each, links valid, every caption present and 8 words or fewer.
- `python3 -I tests/flow_test.py <url> <strip.png>`: full run, back, keys, tap, 10 runs memory flat, draw calls and triangles, phone both ways up. Software GPU: correctness and counts only, no fps.

## Test hooks (`window.__game`)
Read-only: `stage`, `busy`, `focus`, `picks`, `errors`, `tier`, `info()`, `screenOf(kind, i)`. Actions: `select(i)`, `back()`, `again()`. `dbg` only with `?debug`.
