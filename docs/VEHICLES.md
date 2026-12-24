# The eight vehicles

Glossy painted toys, each in its festival's theme and shaped round its rider. Build scripts, checks and per-vehicle notes: `art/vehicles/`.

| Vehicle | Home rider | Triangles |
|---|---|---|
| Sleigh | Santa | 5,892 |
| Wind-up tin car | Elf | 3,092 |
| Giant ice skate | Jack Frost | 2,944 |
| Party-popper rocket | Father Time | 4,184 |
| Dragon boat | Lion Dancer | 4,208 |
| Chocolate box | Cupid | 3,142 |
| Giant egg | Easter Bunny | 3,320 |
| Cauldron | Jack-o'-Lantern | 3,748 |

## Shared rules
- At most 6,000 triangles, one mesh per material, standard materials, no fuzz.
- All fit the riders' one seated pose: same seat, steering and foot positions (`vkit.py`).
- Back detail first: the race camera looks at backs.
- `check_all.py` tests budget, watertight shapes, matching triangle counts and the rider's fit in the seat.

## Forma notes
- `bevel` fails on `extrude2d` side profiles: use rolled-rim tubes and trims.
- `tube` fails when its path is too dense for its radius: use fewer points or a thinner tube.
- Place flat decals piece by piece on a curved surface, each leaning with the wall.
- Mirrored parts become shared meshes: make them single-user in Blender before applying transforms.

## Open
- Wheels do not spin; there is no lighter model for far karts yet.
