# Globe Shakers GP

A festive kart racer inside snow globes. Every track sits in a globe on a child's shelf, and the Kid who owns them tips them, shakes them and calls the race. Made for Jamference 6 (theme: Tiny Worlds; restriction: witty narrator).

Plays in the browser on phone (sideways), laptop and desktop. Built with three.js and Jolt Physics.

## Run it
Serve the `game/` folder with any static server and open `index.html`:

    cd game
    python3 -m http.server 8765

## What is where
- `docs/`: the design, the tracks, the riders, the vehicles.
- `game/`: the game, its tests (`game/tests/run_all.sh`) and its tools.
- `art/`: models, build scripts and viewers for the Kid, the riders and the vehicles.

Credits and licences: `game/tools/itch/credits.txt`.
