# Vehicles (Globe Shakers GP)

Eight home vehicles, GDD section 6, one per festival. Glossy painted toys (GDD 10: felt drivers, painted toys for everything else), each fitted to the riders' shared seat pose (clip `seat`): seat top z 0, seat back y 0.29, wheel centre (0, -0.44, 0.31), feet on z -0.2 up to y -0.56 (Forma frame: Z up, -y forward).

## Santa's sleigh (batch 40, 2026-12-12; owner chose the red body, batch 41)
- Christmas village. Deep holly-green lacquer tub (red body as an option: `&body=red`), gold rolled rim, gold swan-neck scrolls, gold bottom trim, gold pinstripe panel with a holly sprig on each side, gold runners curling at both ends on six struts, cream seat and back cushion, holly wreath steering wheel with berries and a red bow, gold sleigh bell at the front, rear deck with three wrapped presents and a gold star (the race camera sees the back).
- Build: `python3 -I build_sleigh.py` (fills `sleigh.tpl.forma` from its CONFIG, runs Forma 0.4.5, a tool only) -> `out/sleigh_raw.glb`; then `python3 -I vehicle_finish.py out/sleigh_raw.glb out/sleigh.glb 5892` (pip bpy 5.3.1: one mesh per material).
- Seat fit: `python3 -I seat_fit.py ../riders/out/santa.glb out/sleigh_raw.glb`.
- Views: `python3 -I ../riders/shot.py <outdir> q34,640,560,rider=santa&veh=sleigh&view=v_q34` (views v_q34, v_side, v_back, v_front, race). Colours in `../riders/index.html` CONFIG `paints` (standard materials).

### Checks (code tool only, 2026-12-12): 5 of 5 PASS
1. Forma `--strict`: every part watertight.
2. Triangles 5,892 (ceiling 6,000 [start, team guess]); same count after the Blender merge.
3. 5 meshes, one per material: 5 draw calls (no fuzz on painted toys).
4. Seat fit: no Santa vertex deeper than 3.5 cm in the seat, back cushion or wreath (seat 0.5, back 3.1, wreath 2.6 cm: mittens round the wheel), 0.5 cm in the berries; nothing inside the walls.
5. Loads in three.js (r187 viewer) at width 0.93, length 1.97, height 0.95 m with Santa seated.

### Open
- Front face is plain green with the bell. Race camera distance is still a guess. LOD1/LOD2 later.

## Batch 41 (2026-12-12): the other seven, owner "red and do all 7"; waiting for the owner's verdict
Shared helpers in `vkit.py` (cockpit, seat, column, steering place, wheels, Forma run). Each `build_<name>.py` holds its CONFIG and writes `<name>.forma` (generated, do not edit). `python3 -I check_all.py` builds all eight, merges them and runs seat fit (4 checks each).

| Vehicle | Rider | What it is | Triangles | Draw calls |
|---|---|---|---|---|
| sleigh | Santa | red lacquer sleigh, gold runners and scrolls, presents and star at the back | 5,892 | 5 |
| tincar | Elf | teal wind-up tin car: cream rolled rims, red stripes and fenders, chrome grille and lamps, gold wind-up key standing up at the back | 3,092 | 8 |
| skate | Jack Frost | navy double-runner skate boot: rounded heel and toe, white cuff, laces and bow on the toe, heel tab and back seam, snowflakes, chrome blades | 2,944 | 5 |
| popper | Father Time | navy party popper lying nose forward: pink, cream and gold bands, cream-lined open mouth spilling streamers and confetti, gold fins, pull string and tassel at the nose, clock-dial steering wheel | 4,184 | 9 |
| dragonboat | Lion Dancer | jade dragon boat: gold gunwale and scale row, dragon head with open jaw, teeth, eyes, horns, whiskers and red mane, curled tail with a red fin, drum on the foredeck | 4,208 | 5 |
| chocbox | Cupid | red-pink heart chocolate box, point forward: gold rim, pink satin band and big bow at the back, pink hearts on the flanks, chocolates in gold cups, truffle wheels, heart steering wheel | 3,142 | 5 |
| egg | Easter Bunny | mint Easter egg, top cracked off in a zigzag: lilac and yellow bands, pink dots, paper-grass nest with three little eggs at the back, daisy steering wheel | 3,320 | 6 |
| cauldron | Jack-o'-Lantern | deep purple cauldron on iron wheels: copper rim and ring handles, ring of green brew with bubbles, painted jack-o'-lantern face, flames up the back | 3,748 | 7 |

Checks (code tool only, `check_all.py`, final run): 32 of 32 PASS (budget, watertight, Forma = Blender triangles, seat fit). three.js load: triangle counts equal for all eight. Lineup: `out/vehicles_lineup8.png` (3/4 and back, same camera).
Seat fit fix: `seat_fit.py` now counts only the rider's skinned meshes (the importer's unskinned bone-shape Icosphere was counted, one false FAIL on chocbox).

### Open
- Wheels are merged into the body: they cannot spin yet (spinning needs one node per wheel or a wheel bone).
- Chocolate box reads as a wedge from the front 3/4; the heart shows from above and behind.
- LOD1/LOD2, race camera distance (guess), vehicles into the select scene.
