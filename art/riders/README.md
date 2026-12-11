# Riders (Globe Shakers Felt)

Eight drivers, GDD section 6, one consistent felt and yarn style (the approved Kid), each its own character.
Status 2026-12-12: **Santa APPROVED by the owner** ("can"), with one change: **standing when picking the rider** (batch 26). The other seven come next, one by one.

## Santa
- Reference: owner's pick "A" (needle-felted Santa photo, licence not stated; colours and features only, never copied or stored here).
- Build: `python3 -I build_santa.py` (pip bpy 5.3.1) -> `out/santa.glb`, `out/santa_info.json`.
- Stand-in seat, wheel and floor: `forma eval --scene --strict --out out/standin.glb standin.forma` (Forma 0.4.5, tool only).
- Views: `python3 -I shot.py <outdir> name,w,h,view=front|q34l|q34r|side|back|face|race|rival|rival_far|select[&fuzz=0]` (headless Chrome, software GPU: stills and counts only, never fps).
- Colours: ramps in `index.html` CONFIG; shapes and sizes in `build_santa.py` CONFIG.

### Feature list v1 (from pick A; raised head share for race distance)
1. Heavy round seated body; from behind a red dome with a cream hem band.
2. Head and hat about 0.42 of seated height (A seated is about 0.32).
3. Soft felt cone hat falling to his right and back, cream knit band, cream pompom.
4. Black bead eyes, white brows, round pink-red nose ball, rosy cheek domes.
5. Thick white beard over the jaw, ending in a soft point on the belly; moustache in two swept curls.
6. White hair hugging the back of the head down to the collar; sideburns join hair to beard.
7. Muted raspberry coat (A: #BB5D6D / #A74A55 / #80191C / #411411), cream hem, two dark buttons.
8. Cream knit mittens (A) on the wheel, cream cuffs.
9. Darker red trousers, grey felt boots with cuffs (A).
10. Rigid parts on 14 bones: root, body, head, hat, upper_l/r, fore_l/r, thigh_l/r, shin_l/r, foot_l/r. Clips `seat` (rest pose, racing) and `stand` (select screen). Play one with an AnimationMixer at time 0.

### Standing posture (batch 27; every rider stands on the select screen with its OWN posture)
- Santa, "jolly heavy": upper body leans back 4 deg to carry the belly, head nods 1.5 deg so he looks ahead, mittens resting on the belly (arm solved by two-bone IK, elbows out), soft knees 5 deg, legs apart 3 deg, toes out 14 deg, soles level.
- Solved and checked in `build_santa.py` (`STAND_*` in CONFIG): hips slide back inside the coat until the centre of mass is over the middle of the feet; soles on the floor; knees ahead of ankles; mittens sink at most 2 cm into the coat. Results in `out/santa_info.json` (`stand`).
- Viewer: `?pose=stand&flat=1` blockout colours per bone, `&com=1` centre-of-mass plumb line.

### Numbers (code tool only)
- 7,992 triangles (ceiling 8,000), 43 parts merged to 10 meshes (one per material), every vertex weight 1 on one bone.
- Skinned meshes change shape between clips: in the game enlarge their bounding spheres (never turn culling off).
- Draw calls per rider: 10 on phones, 26 on desktop (2 fuzz shells on felt, wool and yarn).
- Play size: desktop race camera about 146 px wide; phone 62 px; rivals 49 and 21 px (camera distances are guesses until the race camera exists).
