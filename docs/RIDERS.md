# The eight riders

Felt and yarn, one style, eight distinct characters: different bodies, heads, headwear and posture, never recolours of one template. Models, build scripts, viewer and per-rider notes: `art/riders/`. Colour ramps: the CONFIG in `art/riders/index.html`.

| Rider | Triangles | How they stand |
|---|---|---|
| Santa | 7,992 | Jolly and heavy: hands on belly, leaning back |
| Elf | 7,720 | Cheeky: hand on hip, thumb up |
| Jack Frost | 6,834 | Casting frost, hands forward; a faceless felt king |
| Father Time | 7,776 | Checking his pocket watch |
| Lion Dancer | 7,718 | Horse stance, fists at the hips, face through the lion's hood |
| Cupid | 5,042 | On tiptoe, hands clasped, big white wings |
| Easter Bunny | 5,076 | Basket on one arm, waving |
| Jack-o'-Lantern | 4,754 | "Boo": knees bent, hands up beside the head |

## Shared rules
- The Kid's felt shader, matt colours, bead eyes with one glint, light from the upper left front, no outlines.
- The same 14 bones, plus prop bones. Two clips: `seat` for racing and `stand` for the select screen, all on one common floor.
- At most 8,000 triangles each. The race camera sees backs, so every back needs detail.

## Method
1. Pick references and measure their colours at native pixels, corrected for the photo's tint. Commercial designs give ideas and colours only.
2. Build in code, block out the pose first, check balance, floor contact and hands, and that nothing covers the eyes.
3. Compare in a line-up with the approved riders, front and back, at the same camera.

## Lessons
- A full ring round a hood crosses the face. Two spots beside a stripe on the back of a head read as a face.
- Product photos are more saturated than felt: bring colours down.
- Thin bare forearms read as dowels, long thin legs as stilts.
- A beard of separate strands reads as tentacles; make one grooved mass.
- Arms straight forward read as a zombie. Casting is hands forward, apart, at chest height.
- A prop at eye level hides the face: hold it lower.
- Cute needs the head as the widest part.
- Ribs on a round head need 4 to 5 segments each or they vanish.
