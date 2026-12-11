# Vehicles (Globe Shakers GP)

Eight home vehicles, GDD section 6, one per festival. Glossy painted toys (GDD 10: felt drivers, painted toys for everything else), each fitted to the riders' shared seat pose (clip `seat`): seat top z 0, seat back y 0.29, wheel centre (0, -0.44, 0.31), feet on z -0.2 up to y -0.56 (Forma frame: Z up, -y forward).

## Santa's sleigh (batch 40, 2026-12-12, sample, waiting for the owner)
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
