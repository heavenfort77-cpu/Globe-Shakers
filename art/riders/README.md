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

## Elf (batch 28, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, needle-felted elf girl in a green dress (etsy, licence not stated) plus red curly-toe felt shoes (his pick from the slipper photos). Colours and features only.
- Build: `python3 -I build_elf.py` -> `out/elf.glb`, `out/elf_info.json`. Uses `rider_kit.py` (shared helpers, `Poser`, `finish`); Santa keeps his own script so his approved model never changes.
- Measured (384 x 600 crop): hat and jacket burgundy #C87160 / #953C36 / #6A201F / #471411; dress sage #8E8B78 / #5E5F4F / #464739; skin #F3E5DC / #EBD1C0; hair ginger #E3BEA4 / #B79478 / #A46532 / #7E5130; head and hat 0.45 of seated height.
- Features: tall burgundy cone hat flopping to her left with 6 sage dots and a rolled brim; pointed ears; ginger hair shell, two braids down the back with sage ties, side curls; bead eyes, cheeks, tiny nose bump, no mouth (as the reference); burgundy jacket open over a pleated sage bodice and flared skirt; pale felt hands with thumbs; brown stockings; red curly-toe shoes.
- Posture "cheeky": weight on her left leg (body roll 4 deg, centre of mass 60% toward that foot), right knee loose and forward with toes out, head tilted 8 deg, left hand on hip, right thumb up (forearm level so the thumb stands up).
- Checks: 7,720 triangles; 46 parts closed; 8 meshes; 14 bones; stand pass (balanced, soles on floor, knees ahead, hand on hip 1 mm gap, thumb up 0.90, right arm clear of body).
- Baked shade (kit): body and head ignore arms and legs, which move between poses (seated thigh shadows showed on the standing skirt).

## Elf: APPROVED by the owner 2026-12-12 ("approve").

## Jack Frost (batch 29, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, "King Winter" Waldorf-inspired needle-felted doll (pinterest, licence not stated). Colours and features only.
- Owner's choices 2026-12-12: faceless like the doll (the one rider without bead eyes, by his choice); floor-length robe whose front moves with the legs; no staff; posture "hands raised casting frost".
- Colours: the photo is dim and warm (raw beard #C5B6A4), so they are white-balanced on the white wool beard: robe #A3C8E9 / #7EA2C3 / #6E8FAB / #53718D, face #DAAE87.
- Features: tall rounded sky-blue cap with a white scalloped lace band; one white forelock curl at the cap edge; faceless tan face strip; long drooping white moustache; grooved white beard mass with 9 wavy strands splitting off below; white hair band under the cap at the back; bell sleeves; felt ball hands; floor-length robe: upper robe on the body plus one panel per leg (thigh and shin, flat on the inside so standing they meet as one robe with a front seam); white scalloped lace hem; pale felt boot tips peeking out.
- Posture: lean in 4 deg, head nod 6, legs straight and close inside the robe, both hands raised forward and apart at chest height, elbows down and out.
- Checks: 6,834 triangles; parts closed; 4 meshes; 14 bones; stand pass (balanced, soles on floor, hem 3.4 cm above the floor, hands above shoulder height minus 12 cm, arms clear of the body).
- Rounds in the batch: two leg cones read as trousers -> flat inner sides; strand-only beard read as tentacles -> beard mass with strands below; two side curls read as eyebrows -> one forelock; arms straight forward read as zombie arms, then forearms upright read as "hands up" -> hands forward, wide, chest height.

## Jack Frost: APPROVED by the owner 2026-12-12 ("approved").

## Father Time (batch 30, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, needle-felted Father Time doll (licence not stated), without the dandelion (owner). Colours and features only.
- Owner's choices 2026-12-12: bead eyes with bushy white brows; posture "checking his pocket watch"; seated, the watch hangs at his belt.
- Measured (500 x 1340 crop; beard raw #F3E4D8, no white balance needed): hat #94776F, waistcoat #958274, shirt #FBE5CE, trousers #908C80, boots #523E37, watch rim #979EA8, skin #EAB999.
- Features: soft taupe hat with a rolled brim and a curled tip; bead eyes, bushy white brows, long nose bulb, rosy cheeks, moustache, short grooved white beard to the chest; white hair at the back; cream shirt with three amber buttons, open mauve waistcoat, brown belt with brass buckle, brass watch chain and two brass keys; grey trousers; pointed brown boots with turned-down cuffs and brass gear charms; felt hands with thumbs.
- Watch: two copies on two prop bones (prop_belt on the body, prop_hand on the left forearm); `rider_kit.finish(hide=...)` keys their scale so the belt watch shows seated and the hand watch standing. Dial is a shallow dome with 4 ticks and two hands; blue-grey rim, crown and bow.
- Posture: stoop 5 deg, head nods 22 deg to the watch, soft knees 4, feet apart 4, toes out 10; left hand holds the watch at chest height with the dial turned to his eyes (12 o'clock up); right hand rests on his belly.
- Checks: 7,776 triangles; parts closed; 14 meshes (more materials than the others: watch dial, rim, brass, amber, navy); 16 bones (14 shared + 2 prop); stand pass (balanced, soles on floor, dial faces eyes 1.0 at 22 cm, belly hand sink 0.4 mm, watch clear of the body).
- Rounds: 9,016 triangles at first (trimmed boots, hat, watch rims, brass); the raised watch hid half his face (lowered to chest height, head nods more).

## Father Time: APPROVED by the owner 2026-12-12 ("next", taken as approval; stated to him).

## Lion Dancer (batch 31, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, "Lion Dance Dress Up Doll" (OAD embroidery design, licence not stated). Idea and colours only; the lion head is our own design.
- Owner's choices 2026-12-12: horse stance; bead eyes and a small open mouth under the lion hood.
- Measured (640 x 960 crop, bright product photo, no white balance needed): suit yellow #FFB409 / #FFA707 / #FC9D05 / #D68722; trim red #DC4703 / #CD191C / #A91012; lion fur white; skin #CCB39F / #CE9B6C; hands tan #E4B889; shoes and hair black. Lion hood about 0.39 of standing height.
- Features: kid's face (big bead eyes, small open mouth, black fringe) showing through the lion hood; red hood with white fur round the face, two yellow swirl eyes with red rings and black pupils in white fur rims, yellow forehead with a red swirl, red horn with a yellow ring, white jaw with a row of teeth, white fur at the neck; red cape down the back with a white fur hem and a white mane line on the hood (added so the back reads as a lion, not a red ball); yellow kung-fu suit with red front trim, three red frog closures, red jacket hem and mandarin collar; short yellow sleeves with red cuffs, tan forearms and hands with thumbs; yellow trousers with two red fringe bands per leg; black kung-fu shoes.
- Posture: horse stance (thighs 52 deg out and down, turned 30 deg forward, shins nearly upright, toes out 28), fists chambered at the hips, chin up 3.
- Checks: 7,854 triangles; parts closed; 10 meshes; 14 bones; stand pass (balanced, soles on floor, knees ahead, stance 3.1x hip width, knee bend 56 deg, fists on the hips with 0 sink).
- Rounds: fists sank 3.2 cm into the hips (now placed on the suit's side surface); yellow cape vanished on the yellow suit and the hood read as a red ball from behind (cape now red with white fur, mane line added).

### Lion Dancer batch 32 (owner: "compare to the rest. it is bad")
- Causes found by putting all five side by side: (1) yellow and red near full saturation (0.97) against felt colours up to about 0.65 on the others: plastic look; (2) thin tan forearms read as dowels; (3) a bald, blank face; (4) a plain red ball hood with its teeth hidden; (5) the stance at 3.1x hip width read as squatting; (6) from behind a plain red ball against shaped backs on the others.
- Fixes: yellow #D99A45 and red #B83A36 ramps (felt saturation); long chunky yellow sleeves with red cuffs at the wrist; rosy cheeks, black fringe, smaller eyes; bigger hood, white fur cheeks, teeth row in front of the jaw; stance 2.7x hip width, knee bend 42 (its checks changed on purpose: width at least 1.8x, bend at least 30 deg); two gold scale bands round the hood, longer red cape with a fuller white fur hem.
- Checks: 7,910 triangles; stand pass. New sheet `riders_lineup.png`: all five standing, front and back, same camera.

### Lion Dancer batch 33 (owner: "look at it")
- Cause: the batch 32 gold bands were full rings round the hood; the lower one crossed the kid's face over the eyes, and from behind the rings read as a cage. Removed.
- Back now: seven gold felt scales in a staggered pattern on the hood back only (a first try with three scales beside the white mane line read as a face, so the mane line went too).
- New check in build_lion.py: FACE_CLEAR, a ray straight at each eye must hit the eye first (pass l and r). 7,814 triangles; stand pass.

### Lion Dancer batch 34: white fur frill (owner's choice 2026-12-12)
- The gold scale dots are replaced by a wavy white fur frill round the whole edge of the lion head, set behind the face (FACE_CLEAR pass). 7,718 triangles; stand pass.

## Cupid (batch 35, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, needle-felted cherub Cupid (licence not stated). Colours and features only.
- Owner's choices 2026-12-12: white underwear; posture on tiptoe with hands clasped; bow on his back in both poses.
- Measured (480 x 640 crop, dim warm photo): skin #D3BFB6, hair #8F7B56, cheek #C3928B, bow gold #A9A067, heart #7D1923; wings white chiffon (read grey-cream in the photo; made white).
- Features: chubby baby body and big head; bead eyes, rosy cheeks, tiny red mouth, nose bump; curly golden hair cap (bumped shell) with three forehead curls; white felt underwear with a waistband; two large white wings with scalloped lower edges; gold bow, string and heart arrow across his back; chubby arms with thumbs; bare felt feet.
- Posture: weight on the left foot on tiptoe (heel up 9.5 cm), right heel kicked up behind (foot 13 cm off the floor), hands clasped at the chest (4.4 cm apart), lean 3, head tilt 10, nod 6.
- Checks: 5,042 triangles; FACE_CLEAR pass; stand pass (balanced on the toe pad). Round: wings enlarged to match the doll.

## Easter Bunny (batch 36, 2026-12-12, sample, waiting for the owner)
- Reference: owner's pick, needle-felted Easter bunny in a blue coat with a basket of eggs (licence not stated). Colours and features only.
- Owner's choices 2026-12-12: standing he holds the egg basket on one arm and waves; the basket is hidden while racing.
- Measured (700 x 900 crop): white felt #F9F9FB / #E6D5DD / #CAB1B7, ear pink #C5909A, coat #B4CBEA / #888DB7 / #69799D / #42547A, gold buttons, basket #A86548, pastel eggs.
- Features: round white head, wide-set bead eyes, pink nose, muzzle; long ears with pink insides (hat bone); periwinkle coat with rolled collar and three gold buttons; white paws; short legs, long bunny feet; pompom tail; brown basket with handle and pink, mint and lilac eggs on a prop bone (upright while it hangs from the forearm).
- Posture: feet together, toes out 12, head tilt 8 toward the wave; left forearm carries the basket, right paw waves 21 cm above the shoulder.
- Checks: 5,028 triangles; FACE_CLEAR pass; stand pass (basket 44 cm off the floor, 0.5 mm from the coat). Round: legs read long and thin in the lineup; tucked 0.13 into the coat (from 0.08).
- Lineup sheet `riders_lineup.png`: all seven, front and back.

## Batch 37 (2026-12-12): Cupid size, Bunny neck, Jack-o'-Lantern
- Kit: `finish(..., scale=)` keys a uniform root-bone scale in both clips (pivot = root head, put on the rider's floor).
- Cupid: SCALE 1.2 (owner: "cupid size"); standing height 1.077 -> 1.292 (st_front Box3). STAND and FACE_CLEAR pass.
- Easter Bunny: NECK 0.05, white felt neck sweep from the collar to the head; head, eyes, nose, ears and bones raised 5 cm. 5,076 tris, STAND and FACE_CLEAR pass.
- Jack-o'-Lantern (`build_jack.py`), owner pick 2026-12-12: felt pumpkin-head scarecrow (Felt and Yarn shop product, licence not stated: idea and colours only).
  - Measured from the pick (luma ramps p95/60/30/5): pumpkin #FB7506 #EE6902 #EA5F02 #CF550A; face yellow #F8CA05 #F2C605; hands #77916C #54623F; coat #635856 #3D3B3C #302E31; boots #22292F #161F26. Ramps in index.html brought to felt saturation (<= 0.70).
  - Parts: ribbed pumpkin (8 ribs, 40 segments so ribs read), slanted yellow eyes, nose, zigzag grin, curly stem, 9-flap green scarecrow collar, 3 yellow buttons, orange patch, A-line charcoal coat, wide sleeves, green mitten hands, black boots.
  - Posture "boo" (team proposal, stated to the owner): knees bent 22 deg, both hands up beside the head, lean 7, head tilt 8.
  - Checks: PASS 4,754 of 8,000 tris, 0 open parts, STAND pass (balanced, soles 0, knees ahead 5.2 cm, hands 0.23 m above shoulders, no sink, IK 0), FACE_CLEAR both eyes, GLB re-import 6 skinned meshes, 0 unweighted, max 1 influence.
- Lineup of all 8, front and back, same camera: sent to the owner (out of repo).

## Batch 38 (2026-12-12): owner "cupid and Easter still off and neck too long for Easter"
- Cause (measured, st_front Box3 min y): standing soles differed per rider because each Poser floor was the rider's own seated foot: approved -0.189 to -0.203; Lion -0.183, Cupid -0.151, Bunny -0.159, Jack -0.173 (Cupid and Bunny stood 4 cm above the row).
- Removed by: `STAND_FLOOR = -0.1955` in the kit (mean of the four approved riders); Lion, Cupid, Bunny and Jack set `P.FLOOR = STAND_FLOOR`; Cupid's root head on it. Approved riders unchanged.
- b37 regression found: the 1.2 scale was keyed in both clips, so seated Cupid was enlarged in the kart (unchecked). `finish(scale=)` now keys it in the stand clip only; the seat clip is back to the fitted b35 pose.
- Bunny NECK 0.05 -> 0.025.
- Proof: all four PASS (STAND, FACE_CLEAR, budget); soles min y -0.195 for Lion, Cupid, Bunny, Jack. Heights: Cupid 1.292, Bunny 1.188, Lion 1.23, Jack 1.213.

## Batch 39 (2026-12-12): owner "the cupid look fat. not a chubby cute"
- Cause (measured in the build): torso 0.38 m wide against a 0.27 m head, so the body was the widest part; thick limbs (leg radius 0.07).
- Removed by: torso radii about 0.83x (max 0.158), underwear and waistband to match; head 1.14x (0.154, 0.148, 0.154), face features moved with it; arms 0.86x, legs 0.83x, hands and feet smaller; shoulders 2 cm in. Round tummy kept. Wings x 0.15 (y kept 0.18: at 0.16 the heart arrow poked through a wing).
- Proof: PASS 5,042 tris, STAND (balanced on toe, toe on floor, hands clasped 4.4 cm apart, no sink), FACE_CLEAR; standing 1.331 m, width 0.626 m; red heart pixels on the back view 0; before/after sheet sent to the owner.
