# Globe Shakers Felt (the Kid): study, APPROVED by the owner 2026-12-10 (round 3)

- **Type:** combined, for 3D (three.js). Neither parent is changed.
- **Parents:** Felt Plush Chibi (prismatic-rancher commit c827d17, approved 2026-12-07); character01 (owner's zip, not itself an approved style).
- **Library:** Style-Library.md not available here, so entry number `<next number>` and nearest neighbour "not checked".
- **Where:** Globe Shakers GP, the Kid over the rim. The eight felt drivers are meant to follow.

Sections below up to "Round 2" describe round 1 and are history. The approved look is Round 3 and the library entry at the end.

## Taken from each parent
| From | What | How it is used |
|---|---|---|
| Felt Plush Chibi | Four-tone ramps, exact hex values | Hat #CFABCC #B481AF #8A568B #5E3463; face #FFF3E6 #F7E0CF #DDBCAF; brim and cuffs #FFFFFF #ECE4EE #C2B4CA; pom-pom = its five yarn ramps |
| Felt Plush Chibi | Shadow rule (`ramp()` in art/style.py) | Mittens #EB858C #D23A44 #A40D26 #580820, made from #D23A44 |
| Felt Plush Chibi | Dark stitch dashes, deep tone in seams | 3D stitches on the hat; seam shade stored per vertex |
| character01 | tex/eye.png | Option A uses it unchanged. Option B is its recipe with a larger iris and pupil, in brown |
| character01 | Left-hand mesh (1,810 points) | Wrapped into a mitten shape, padded, curled over the rim, mirrored for the right |

**New here (neither parent has it):** a fibre texture, a knit texture and edge fuzz. The parent felt is 64 px pixel art and has no fibres.
**Conflict settled:** the parent snaps light to four flat tones. Beside glossy toys that looked like another game's art, so the same four tones blend softly here.

## Values
- Light from upper left front (-0.5, 0.72, 0.55), warm light from behind right.
- Desktop: two fuzz layers. Phone: none.
- 14,726 triangles, 15 draws on the phone version; 2 fuzz layers on desktop.
- Eye radius 0.60, gap 1.40 between centres. Lids open 54 degrees up, 47 down.
- All tunables: CONFIG blocks in build_kid.py and index.html.

## Checks (headless browser with software graphics; no speed measured)
- Triangles 14,726: inside the 10-15k rule.
- Hat colour in the picture, median #C8A0C4: between the reference's lit #CFABCC and base #B481AF.
- Not seen on a real phone or a real graphics chip.

## Visible weak points
- A small dark patch where the hat's two stitch lines meet.
- No animation yet: blink, glance and shake poses still to do.
- The stage (trees, road, window, tree lights) is a stand-in, not a design.

## Run
`python3 tex.py`, `python3 -I build_set.py tree`, `python3 -I build_set.py room` (about 3 minutes), `python3 -I build_kid.py` (needs bpy, character01 and prismatic-rancher at the paths in CONFIG), `python3 shot.py name,1280,720,eye=kid`.

## Credits
character01 body data: MakeHuman / MPFB2 (CC0). three.js (MIT). Everything else original.

## Round 2 (2026-12-10, superseded by round 3; replaced the round 1 figure)
- **Owner's verdict on round 1:** "this look like a lobster". Cause: red split mittens, eyes bulging out of the head, nothing human.
- **Owner's direction:** "a strip of eyes with frays of hair and mitten only come in when grab globe".
- **Now:** a band of face at the rim, two eyes set into it, yarn hair with loose frays. No hat, nose, cheeks or brows. Mittens are separate parts, hidden until a grab (Globe Shake or put-back).
- Mittens blue (unicorn yarn #9CCBFF #5C9BEB #3E6FBF); sleeves in unicorn lilac felt; hair new: #D8935A #A65F36 #743F2A, frays #F0B878 #C98148.
- Eyes: option B of round 1. Upright phones shrink the Kid so both eyes fit.
- 14,390 triangles including mittens and sleeves. Checked only in a headless browser.
- Files: out/strip_idle.png, out/strip_grab.png, out/strip_upright.png, out/kid_grab.gif. Round 1 is in round1/.
- Open: no blink or glance; mittens press on the glass rather than wrap round it; stage is a stand-in.

## Round 3 (APPROVED 2026-12-10; same Kid as round 2, finished)
- **Owner's list:** eyes blink and look around; mittens wrap round the glass; a real room and trees.
- **Eyes:** each eyeball turns on its own middle; both lids turn on one shared hinge. The lid stays shut about 0.04 s, 0.24 s for a whole blink. Glances jump fast (0.08 s) or follow slowly. Cheeks lift into a happy squint during a shake.
- **Mittens:** bent onto a true ball of the globe's radius (2.8 units), with a second "open" shape they blend from as they land. Where they press, the wool goes paler.
- **Shake:** the Kid and the room swing while the hands, rim and track stay put, because the camera is inside the globe.
- **Trees:** three scalloped felt skirts with snow caps, 1,488 triangles each, drawn as one repeated shape (instanced).
- **Room:** modelled and lit in Blender, rendered once as a blurred 1024 x 512 picture. In the game it costs one draw.
- **Kid:** 14,502 triangles with mittens, 14 parts.
- **Pose controls for the game:** gx, gy (look), lid, low (cheeks), reach, grip, roll, sx, sy, in index.html `pose()`. Timing keys in gif.py CONFIG.
- **Open:** room picture covers the Kid's half of the view only; the road and snow floor are still stand-ins; not seen on a real phone or graphics chip.
- Files: out/kid_grab.gif, out/kid_grab.mp4, out/r3_watch.png, out/r3_grab.png, out/r3_phone.png, out/r3_upright.png, out/tree.glb, out/room.png.

## Library entry (paste into Style-Library.md when the owner decides to)

## <next number>. Globe Shakers Felt (3D felt and yarn under warm toy light), approved 2026-12-10
- Type: combined
- Parents: Felt Plush Chibi (approved 2026-12-07); character01 (owner's character, not a library style)
- Taken from parents: from Felt Plush Chibi, the four-tone ramps and the shadow rule; from character01, the eye picture recipe and the hand shape. Conflict: the parent snaps light to four flat tones; here the same tones blend, so it sits beside glossy toys.
- Where: Globe Shakers GP, the Kid. The eight felt drivers are meant to follow.
- Source: owner's prismatic-rancher repo and character01 zip. All art original.
- Look: soft 3D felt, chunky knit and frayed yarn, with glossy real-looking eyes, in front of a blurred, warm, lamplit room. Differs from Felt Plush Chibi by being 3D, with visible fibres and fuzz.
- Palette (highlight, base, shadow, deep): felt skin #FFF3E6 #F7E0CF #DDBCAF #8F5F72; eyelid #FBE3D2 #EFC9B6 #CF9F90 #8F5F72; lilac felt #CFABCC #B481AF #8A568B #5E3463; blue wool #9CCBFF #5C9BEB #3E6FBF #2B3F78; cream wool #FFFFFF #ECE4EE #C2B4CA #6E4A78; yarn hair #D8935A #A65F36 #743F2A #45262A; loose frays #F0B878 #C98148 #8F5233 #5A3030; lash #6E4234 #5A3030 #472632 #3A1F2A; felt pine #7FCF9A #4FA374 #2F7A58 #234F4A; felt snow #FFFFFF #F0F4FC #C3CFE8 #8C97BE; trunk #A9704E #7F4A34 #5A3030 #3A1F2A. Iris brown, from RGB 122 74 38.
- Outline and light: no outline. Main light from upper left front (-0.5, 0.72, 0.55); warm light from behind right. Deep tone only in seams.
- Surface: felt = fibre texture; wool = knit texture on its own flat map; two fuzz layers on desktop, none on phone.
- Animation: blink 0.24 s (0.07 shut, 0.04 held, 0.13 open); glance 0.08 s; hands in 0.5 s, close 0.2 s, shake 1.35 s at 2.6 swings a second, out 0.5 s.
- Sizes: 3D, so no pixel rungs. The Kid is 14,502 triangles.
- Technique: build_kid.py and build_set.py (Blender as a Python package), index.html (three.js), gif.py (the performance). Commands in "Run".
- Samples, approved 2026-12-10: out/kid_grab.gif and .mp4 (performance), out/r3_watch.png, out/r3_grab.png, out/r3_phone.png, out/r3_upright.png.
- Open: not seen on a real phone or graphics chip; room picture is half of a full circle; no passes strip, since the figure is 3D.
- Build notes: 2026-12-10, red split mittens and eyes standing proud of the face read as a lobster; avoid both.
