// Race CONFIG (batch 43, plain-shape race loop, GDD 13 step 1). Every speed, timing and colour of the race lives here.
// Distances are world units (the globe glass radius is 0.28), times in seconds. [start] = first guess to tune.
export const RACE = {
  // fixed logic step (s); drawing interpolates between steps
  step: 1 / 60,
  // longest frame the loop will simulate (s), so a hitch never teleports karts
  maxFrame: 0.05,
  // laps per race (GDD 3)
  laps: 3,
  // countdown length before GO (s)
  countdown: 3,
  // b56 (owner 2026-12-12): show the controls card before the first race of a visit sets off (off: straight to the countdown)
  firstRaceHints: true,

  // ---- driving [start] ----
  // seconds from stop to top speed at base weight
  accelTime: 2.5,
  // braking (no throttle) as a multiple of acceleration
  coastMul: 0.6,
  // heading change at full lock (rad/s) for a balanced vehicle
  steerRate: 1.7,
  // kart collision box: half width, half height and half length as drawn (race.js body plus rider, 4.6 x 5 x 6.4 mm)
  kartHalfW: 0.0023,
  kartHalfH: 0.0025,
  kartHalfL: 0.0032,
  // ---- collisions: Jolt Physics (owner 2026-12-12: "use jolt for collisions") ----
  // Jolt works in metres: the world is scaled up by this, so a kart is a 4.6 m box Jolt is tuned for
  physScale: 1000,
  // base top speed used by the collision code for the speed cap (same as TRACK_CONFIG.vMax)
  vMaxRef: 0.048,
  // bounciness and rub of a bump between karts or against a rail [start]
  bumpRestitution: 0.25,
  bumpFriction: 0.2,
  // mass of a weight-1.0 kart in the scaled world (kg); heavy drivers weigh more and shove harder
  kartMass: 400,
  // fastest sideways shove a bump can give (world units per second)
  maxShove: 0.03,
  // velocity change (world units per second) below which a kart counts as untouched by Jolt this step
  physQuiet: 0.0002,
  // b50 hit count: a contact with another kart's centre this close is a kart bump, otherwise a prop hit (world units)
  kartHitNear: 0.009,
  // b50 hit count: seconds without contact before the next contact counts as a new hit
  hitGap: 0.3,
  // and position change (world units) below which it counts as untouched
  physQuietPos: 0.000002,
  // Jolt solver: share of overlap removed per position step, and position steps per step (Jolt defaults 0.2 and 2)
  physBaumgarte: 0.5,
  physPositionSteps: 6,
  // share of speed lost per step of a side bump (a side bump shoves sideways; it does not stop the kart)
  sideRub: 0.01,
  // put-back by the Kid: seconds lost
  putBackTime: 2.0,
  // b64 (owner 2026-12-13 16:30): seconds a new place must hold before the Kid calls an overtake either way [team]
  callHold: 1.0,
  // all boosts together never exceed this multiple of base top speed (GDD 3)
  boostCap: 1.4,

  // ---- bots ----
  // b91: brace = chance a bot reads a glance and braces; beat = chance it taps a shake beat in time
  // bot skill profiles: grip share used, steering wobble, items (uses the moves: snowflakes, BOOST, GRIP). Rivals drive as 'rival' (all drive to win, GDD 9,
  // but a fresh player must be able to finish top 4 in the village, GDD 14); the others are for test sweeps
  rivalSkill: 'rival',
  // b65c: react = seconds of steering lag for the test bots that stand in for the player (rivals use DOME.rivalReact)
  skills: { rival: { brace: 0.25, beat: 0.5, grip: 0.76, wobble: 0.16, items: true, react: 0.35 }, pro: { brace: 0.8, beat: 0.85, grip: 0.93, wobble: 0, items: true, react: 0.25 }, novice: { brace: 0, beat: 0.3, grip: 0.8, wobble: 0.35, items: false, react: 0.4 }, fair: { brace: 0.5, beat: 0.6, grip: 0.87, wobble: 0.15, items: true, react: 0.32 } },

  // ---- narrator placeholder captions (GDD 8): shortest gap between lines (s), caption time on screen ----
  callGap: 3.0,
  callShow: 2.2,

  // ---- view ----
  // pixel ratio cap (owner rule 31) and the chase camera: distance behind, height, look-ahead (world units)
  pixelRatio: 1.25,
  // b120 (owner 2026-12-26 11:30, review "your kart is too small"; 4.2-4.4% of the screen's width): back 0.032 -> 0.026, camFollow 8 -> 16 (it
  // trailed 6 mm further back at speed), BOOST_FX.fovAdd 9 -> 5, SPEED_FX.camFov 7 -> 4: about 5.5-6.2%
  camBack: 0.026,
  camUp: 0.011,
  camAhead: 0.02,
  // b72: distance (world units) of the load warm-up's outside view, which sees the whole globe (radius 0.28, within the far plane)
  warmBack: 0.75,
  // b72 (owner 2026-12-14 17:11 "fix it": the camera brushed and clipped props): spring arm. The camera steps out from the kart
  // to its chase spot through the prop grid (assets/camgrid.json, tools/camgrid.py) and stops before the first prop.
  // arm on (false: the old free camera)
  camArm: true,
  // the arm starts this far above the kart's base, along the surface normal (world units: the kart's top)
  camPivotUp: 0.004,
  // b120: a rival between the camera and your kart dissolves where he covers it: on/off, size of the clear spot (world units), how far
  // nearer than your kart he must be
  seeThrough: { on: true, size: 0.0085, behind: 0.0075 },
  // the arm is tested every camArmStep along its length (world units)
  camArmStep: 0.002,
  // height margin kept above and below a prop surface (world units); sideways the grid is already 4 mm wider than the props
  camClear: 0.002,
  // shortest arm, as a share of the full length (the camera never sits inside the kart)
  camArmMin: 0.2,
  // how fast the arm grows back once the way is clear (per second)
  camArmOut: 5,
  // b73 (owner 2026-12-14 22:12 "add a short smoothing to it with its own setting, but it needs a check that the camera never
  // ends up inside a prop"): the pull-in is smoothed. A soft arm sees props camArmSoft further out (up, down and sideways) and
  // the camera moves toward it at camArmIn per second (higher = snappier; 12 is about 63% of the way in 0.08 s). The hard arm
  // above (camClear) stays the limit: when the smoothed camera would be past it, it is put on it that frame (never in a prop).
  camArmIn: 12,
  // extra distance (world units) at which the soft arm starts pulling in
  camArmSoft: 0.004,
  // b75 (owner 2026-12-15 07:28 "render a cutscene of boost, grip and slingshot to play bake that in. for loading screen";
  // sample approved 08:30 "ok"): the film loops on the race's loading screen and ends when the race is ready. on: switch;
  // files in assets/video (tools/film_cutscene.py + tools/cutscene_encode.py); phone file on touch screens or narrower than
  // phoneUnder px
  // b75d (owner 09:04 "the video was not insert smooth. it was jarring"): it fades in once it is really playing and fades out
  // when the race is ready (s)
  // b80c (owner 2026-12-18 18:10: his kart "was stuck in place" on the laptop: with keys it only went while Up or W was held):
  // true = the keyboard kart drives itself like the phone kart; false = hold Up or W to go
  keyAutoGo: true,
  // b117 (owner 2026-12-24 19:58): on laptop and desktop the left mouse button held = GRIP, the right one = BOOST (keys work too)
  mouse: true,
  // b75e (owner 09:40): cause: on the grid the chase camera (camBack 0.032) sits among the karts lined up behind the
  // player, so they fill the foreground. During the countdown the camera is this close behind (back) and this high (up)
  // over the player's own kart, then eases out to the normal chase over `blend` s after GO (slowly: owner 09:43)
  // owner 09:43 "can start the race with camera with where you are? chase to be slow": the ease out takes blend s
  startCam: { back: 0.013, up: 0.015, blend: 3.0 },
  // b76 (owner 2026-12-15 11:04 "score board per round very bare. should be with theme of globe. after 3 race should have a
  // score board on placing"): cup points per place, 1st to 8th (GDD section 3 start values)
  cupPoints: [10, 8, 6, 5, 4, 3, 2, 1],
  // b75e (owner 2026-12-15 09:40 "cant tell where the rider is at start line"): a "YOU" marker over the player's kart from
  // the grid until `until` s after GO: height above the kart (world units), size (share of screen height), bob (world
  // units, per s), colour
  you: { on: true, until: 2.0, lift: 0.0075, size: 0.12, bob: 0.0015, bobRate: 6, colour: '#ffd23f' },
  loadFilm: { on: true, desktop: 'cutscene_desktop', phone: 'cutscene_phone', phoneUnder: 900, fadeIn: 0.5, fadeOut: 0.6,
    // b75d (owner 09:06 "the whole thing cut before anything could be learn"): on a device that has not seen it play to
    // the end, the race waits for it (or a tap / Enter to skip); after that it only plays while loading
    watchOnce: true },
  // b72: when even the shortest arm ends in a prop (the kart right beside one, e.g. landing a ride), the camera rises along
  // its up direction in camArmStep steps, at most this far (world units), until it is clear
  camLiftMax: 0.024,
  // b96: when it steps down or aside instead, it stays this far over the snow and inside the glass (world units)
  camFloor: 0.003,
  // the arm ignores prop margin it starts in only this close to the kart (world units): the grid's 4 mm widening + camClear
  camSkip: 0.006,
  // camera follow softness (higher = tighter)
  camFollow: 16,
  // b53: faster follow during a dome loop or snow ride (the kart moves several times its driving speed there)
  camFollowMove: 30,
  // b98: seconds for the camera to reach camFollowMove when a ring ride or a Shake's take-off starts (0 = at once: the view
  // swung 79 degrees in one frame when a ride heads off to the side)
  camMoveIn: 0.6,
  // b97: on the ceiling of a Globe Shake there is nothing to hide the kart, so the camera sits closer (back, up; world units);
  // how fast it changes over (per second)
  ceilBack: 0.013,
  ceilUp: 0.0068,
  ceilBlend: 3,
  // b97 the drop back down: the camera looks past the kart at the track it falls to. distance behind the kart and lift;
  // how far past the landing point it aims (world units); seconds to swing in, and to swing back to the chase before landing
  dropBack: 0.026,
  dropUp: 0.006,
  dropAim: 0.05,
  // the most the view leans from straight ahead toward the landing (radians): more shows more of the globe, turns faster
  dropLean: 1.0,
  dropIn: 0.6,
  dropOut: 0.65,
  // near and far planes (world units)
  near: 0.001,
  // b120: 1.2 -> 2 (the dive sees the things on the far side of the table)
  far: 2,
  // colours: room, glass
  colours: { room: '#2a1d18', glass: '#cfe6ff' },
};

// b48: the approved riders and vehicles in the race (kart_art.js, assets/karts.json from tools/build_karts.mjs).
// Colours are not here: they come from the approved art/riders/index.html CONFIG at build time.
export const KART_ART = {
  // model metres to globe units: the sleigh (1.97 m) is the collider's length (2 x kartHalfL = 0.0064) [start]
  scale: 0.00325,
  // gap between the vehicle's floor and the surface (world units)
  lift: 0.0001,
  // felt light, in view space (the Kid looks from the camera): upper left front, and the warm back light
  key: [-0.5, 0.72, 0.55],
  back: [0.8, 0.15, -0.55],
  // felt fibre and knit repeats per model metre (same as the approved rider views)
  fibre: 14,
  knit: 5,
  // b121: a rival further from the camera than this (world units) is drawn with about a third of its triangles (tools/kart_lod.mjs); 0.06 is
  // where a kart is about 60 px wide on a 1920 screen; side by side the two look the same there
  far: 0.06,
  // fuzz shells on the player's rider only: count and spacing (model metres)
  fuzzLayers: 2,
  fuzz: 0.0035,
  // reflection for gold and chrome: room colour, lamp colour, strength
  envRoom: '#4a3426',
  envLamp: '#fff4e0',
  envIntensity: 1.2,
  // soft contact shadow under each kart: darkness and size (x collider width, x collider length)
  shadowOpacity: 0.45,
  shadowW: 1.5,
  shadowL: 1.3,
};

// b48: the room outside the glass and the snow inside the globe (race.js)
// b54: the Kid's grab takes up the screen with the drivers on track (owner 2026-12-12, his approved kid_grab.gif).
// During his tells (eyes, then mittens) and a Globe Shake warning the approved Kid model stands outside the real glass
// ahead of the camera (b55), at a fixed giant size; the race keeps running in front of him.
export const KID_SHOT = {
  // on/off; off brings back the small b48 panel
  on: true,
  // b55: he stands outside the real glass. His eye height above the globe's floor (units; props reach 0.13 at p90 on
  // village, the dome's top is 0.45), gap between the glass and his mittens (units), how far below he starts (units)
  eyeH: 0.14,
  // his lower lids this far above the globe's floor (units): the floor edge hides everything of him below, like the
  // approved rim
  // b94: 0.004 -> 0.017, so he peeks over the globe's rim (KID_GLASS.rim)
  lidAbove: 0.017,
  // b79f (owner 2026-12-16 16:06 "but not as black shaded", then "it must not look unnatural and must look as if he is
  // outside globe"; ~16:45 chose look A, keep 0.2, over a stronger 0.06): props cover him as they physically would; where
  // a prop crosses his face it fades to a soft screen-door see-through so the tell stays readable (the usual camera-
  // occluder fade). Tried before: no prop over him (b79k: read as inside the globe), props over all of him (eyes more
  // than half hidden in ~80% of tells on all 8 globes at eye heights 0.14-0.30), props over all but his eyes (b79v: eyes
  // looked cut out). on/off; share of a prop's pixels kept at the centre of his face (0..1); the face ellipse's half
  // width and half height as multiples of the distance from between his eyes to one eye on screen (ry above his eyes,
  // ryDown below: the floor edge hides him there); above: only prop pixels higher than this above the globe floor fade
  // (units: floor, road and low markers never do)
  fade: { on: true, keep: 0.26, rx: 2.6, ry: 1.9, ryDown: 0.8, above: 0.01 },
  // b94: he looks in through a gap in the props and stays there (kid_spot.js). on/off; how far to each side of the view he
  // may stand (radians) and how many places are tried each side; sample spacing along a sight line (units); how much a
  // place straight ahead is preferred (0 = not at all); seconds ahead the camera's place is guessed; he follows the view
  // only once it has turned further from him than hold (radians)
  spot: { on: true, reach: 0.62, turns: 7, step: 0.004, straight: 0.18, ahead: [0, 0.6, 1.2], hold: 0.66 },
  // b79w (owner 2026-12-16 10:52 "solve the frame rate issue, that is of upmost importance"; 10:54 "kid must be outside the
  // globe for shaking"): true = between tells he stays in the scene, sunk below the floor edge and unseen, in his rest
  // pose. Run 82 (same job, 1080p): re-added at each tell his frames ran p95 30.9 ms and 55-64 ms as he appeared;
  // kept in the scene 16.7-18.0 ms and 24.8-33.8 ms (never drawn at all: 17.8-18.2 and 27.6-29.2)
  keep: true,
  // b79w: how far below the floor edge his top stays between tells (units; his eyes are 0.14 above the floor in a tell)
  keepUnder: 0.03,
  gap: 0.004,
  enter: 0.2,
  // seconds to rise in and sink out
  ease: 0.18,
  // the view tilts up by this share of the screen while he is in (the kart sits lower, his eyes in the upper half)
  drop: 0.18,
  // camera counts as upright in the room above this (cosine): reported by kid_flip (an upside-down view shows him upside down)
  upright: 0.8,
  // b58: his eyes are kept inside this share of the screen from its centre (NDC); a loop can put the floor edge out of view
  inView: 0.8,
  // eye glance: degrees per unit of screen side (approved: 20 at full right), look up at rest and at full side
  glanceX: 20,
  glanceY: [2, 6],
  // seconds for the eyes to turn at the start of the tell
  glanceTime: 0.18,
  // Globe Shake: shakes a second and sizes (approved gif: 2.6, roll 0.15, sx 0.5, sy 0.22)
  shakeRate: 2.6,
  shakeRoll: 0.15,
  shakeX: 0.5,
  shakeY: 0.22,
};

// b58 (owner 2026-12-12: the boosts are not felt): while the player is faster than top speed (BOOST, slingshot)
// the view widens, snow streaks rush past and a whoosh plays. All [team].
// b60 (owner 2026-12-13: "there nothing that teach the three skill"; chose prompts in the first race, slow motion):
// the first time BOOST or GRIP can be used, a big prompt shows the key or button; b79t (owner 2026-12-16 07:53 "remove the
// slow motion for learning"): the race no longer slows while a prompt is up (TEACH.slow deleted). The prompt goes
// away once the player does it (or the chance passes, and it comes again next time). Each is taught once per device.
export const TEACH = {
  on: true,
  // longest a prompt stays up (real seconds); then it waits for the next chance
  maxReal: 6,
  // GRIP: the prompt says "let go" once the fill reaches this share
  letGo: 0.5,
  // texts: [keyboard, touch]
  // b64 (owner 2026-12-13 14:11 "suft can replace with boost as frank there no sufting"): the SURF button is named BOOST
  // (name only: how it works is unchanged)
  surf: ['Right-click or SHIFT: BOOST!', 'Tap BOOST!'],
  surfWhy: 'A short burst of speed from the blue bar (gates and riding downhill fill it)',
  grip: ['Hold left mouse or S: GRIP!', 'Hold GRIP!'],
  // b64 (owner 2026-12-13 14:11 "player need to know grip when tilt release at down"): hold through the tilt, let go facing downhill
  gripWhy: 'The Kid is about to tip the globe: hold to wind up, let go facing downhill',
  // b91: the same prompt while only the eyes have turned
  gripEyes: 'The Kid is looking! Press now, before the mittens: PERFECT BRACE',
  gripGo: ['Let go: SLINGSHOT!', 'Let go: SLINGSHOT!'],
  // b64: wound up but not facing downhill yet
  gripTurn: ['Keep holding: turn downhill', 'Keep holding: turn downhill'],
  gripTurnWhy: 'Let go when the floor runs downhill ahead: the slingshot flies fastest that way',
  // b62: why line under "let go": the slingshot is the fastest, longest boost
  gripGoWhy: 'The fuller it winds, the faster and longer you fly',
};
export const BOOST_FX = {
  // speed (share of top) where the effect starts, and where it is full
  start: 1.06,
  full: 1.3,
  // extra field of view at full effect (degrees)
  fovAdd: 5,
  // seconds to rise to the target and to fall back
  rise: 0.12,
  fall: 0.35,
  // snow streaks: count, length and width (world units), ring around the view (inner, outer radius), depth they fill
  streaks: 40,
  streakLen: 0.014,
  streakW: 0.0004,
  ringMin: 0.007,
  ringMax: 0.022,
  depth: 0.08,
  // b58: nearest a streak comes to the camera (world units); nearer ones drew as wide boxes over much of the screen
  zMin: 0.02,
  // their speed toward the camera (world units per second), colour and opacity at full effect
  speed: 0.5,
  colour: '#e8f6ff',
  opacity: 0.6,
};
// b90 (owner 2026-12-20 21:24 "particles and camera shake for boosts and bumps"; 2026-12-21 05:47 "start now"): impact feel.
// race.html?impactfx=0 turns all of it off (side-by-side samples).
export const IMPACT_FX = {
  // on/off for the whole block
  on: true,
  // camera shake on/off. The view only turns (yaw, pitch, roll about its own place), it never moves, so the spring arm's
  // prop clearance is untouched. Strength = trauma squared; trauma is added per event and lost at `decay` per second
  shake: true,
  // trauma added when the player's BOOST starts
  boostTrauma: 0.4,
  // trauma added when the player's slingshot lets go
  flingTrauma: 0.5,
  // trauma added by a bump into a prop or a kart at full speed share (scaled by the speed share at the bump)
  bumpTrauma: 0.6,
  // speed share below which a bump makes no shake and no puff (scrapes at a crawl)
  bumpMinSpeed: 0.25,
  // trauma lost per second
  decay: 1.8,
  // largest turn at trauma 1 (degrees): side to side and up and down, and roll
  maxDeg: 1.1,
  maxRoll: 1.5,
  // wobble rates of yaw, pitch and roll (per second)
  rateYaw: 17,
  ratePitch: 13,
  rateRoll: 11,
  // particles on/off: one fixed pool of points (one draw, additive glow), reused round the ring
  burst: true,
  // pool size
  pool: 96,
  // point size (world units) and opacity
  size: 0.0012,
  opacity: 0.95,
  // life of a point (seconds, random between)
  lifeMin: 0.3,
  lifeMax: 0.65,
  // drag (share of speed lost per second)
  drag: 3.5,
  // BOOST: sparks thrown back from the rear of the kart: count, speed back (world units per second), sideways and up spread
  boostN: 24,
  boostSpeed: 0.08,
  boostSpread: 0.045,
  // spark colours (gold, pale gold, white)
  boostCol: ['#ffc93c', '#fff0b0', '#ffffff'],
  // slingshot: the same sparks, this many
  flingN: 30,
  // bump: a puff from the kart's nose: count at full speed share, speed (world units per second), share thrown upward
  bumpN: 20,
  bumpSpeed: 0.05,
  bumpUp: 0.7,
  // how far ahead of the kart's centre the puff starts (world units; a kart is about 0.0046 long)
  bumpAhead: 0.0024,
  // puff colours (white snow with a pale blue sparkle)
  bumpCol: ['#ffffff', '#e4f2ff', '#bfe2ff'],
};
// b81 (owner 2026-12-20 00:46 picks S1 S2 S3 S4 S6 S7 after the comment "no sense of speed"): speed feel. Each part has its
// own switch; race.html?speedfx=0 turns all off (side-by-side samples). Speed share = kart speed / its top speed.
export const SPEED_FX = {
  // S1 snow spray from the player's back wheels: on/off
  spray: true,
  // pool size (fixed; the oldest flake is reused when full)
  sprayPool: 180,
  // flakes per second at full speed share, and the speed share where spraying starts and where it is full
  sprayRate: 260,
  sprayFrom: 0.35,
  sprayFull: 1.0,
  // extra flakes per second while turning hard or holding GRIP, thrown sideways
  sprayTurnRate: 160,
  // b117: extra flakes a second when wholly off the road
  sprayOff: 60,
  // flakes in one burst when the slingshot lets go
  sprayBurst: 60,
  // where the flakes start: behind the kart's centre, apart from the centre line, above the surface (world units)
  sprayBack: 0.0022,
  sprayApart: 0.0013,
  sprayLift: 0.0004,
  // share of the kart's speed the flakes lose when kicked up (1: they stay where they left the wheel, like real spray),
  // then their speed up off the surface and sideways at random (world units per second)
  sprayKick: 0.85,
  sprayUp: 0.028,
  sprayWide: 0.012,
  // sideways throw while turning or gripping (world units per second)
  sprayThrow: 0.03,
  // pull back down to the surface (world units per second squared; the race's own gravity is far weaker, 0.0115)
  sprayGrav: 0.2,
  // life (seconds, shortest and longest), flake size (world units), opacity
  sprayLifeMin: 0.22,
  sprayLifeMax: 0.45,
  spraySize: 0.0009,
  sprayOpacity: 0.95,
  // brightness of a flake's rim (share of its colour): darker rims let white spray read against white snow
  sprayRim: 0.55,
  // the globe's own spray: three colours and the flake shape (0 round, 1 square: confetti, leaves, paper)
  sprayLook: {
    village: { c: ['#ffffff', '#dceaf7', '#c4d6ea'], sq: 0 },
    workshop: { c: ['#e8c48c', '#d4a56a', '#f3dcb0'], sq: 1 },
    ice: { c: ['#ffffff', '#cfefff', '#a9dcf5'], sq: 0 },
    nye: { c: ['#ffd84a', '#ff5fa2', '#58c7ff'], sq: 1 },
    lny: { c: ['#e8322a', '#ffcf3a', '#ff8a3a'], sq: 1 },
    valentine: { c: ['#ffd2e4', '#ffffff', '#ff8fbd'], sq: 0 },
    easter: { c: ['#7ccf55', '#a6e07a', '#5aa83c'], sq: 1 },
    halloween: { c: ['#e8731e', '#8a4a1c', '#c9a23a'], sq: 1 },
  },
  // S2 fine felt and sparkle on the globe floor, near the camera: on/off
  floor: true,
  // felt grain strength (share of the colour), grain sizes (world units: fine and coarse)
  floorGrain: 0.16,
  floorFine: 0.0007,
  floorCoarse: 0.0028,
  // sparkle: cell size (world units), share of cells that glint, brightness
  floorSparkCell: 0.0006,
  floorSparkShare: 0.02,
  floorSpark: 0.55,
  // the detail fades out between these camera distances (world units), so far floor does not shimmer
  floorNear: 0.03,
  floorFar: 0.09,
  // the floor is surface at most this far above the snow mound (TRACK_CONFIG.mound) and facing up (props keep their look)
  floorTop: 0.0008,
  // S3 camera at speed: on/off; extra field of view at full speed share (degrees; the boost's own widening adds on top)
  cam: true,
  camFov: 4,
  // speed share where the camera effect starts and where it is full; seconds to rise and to fall back
  camFrom: 0.4,
  camFull: 1.0,
  camRise: 0.25,
  camFall: 0.5,
  // the camera drops this share of its height at full speed share (the spring arm still keeps it out of props)
  camDrop: 0.18,
  // rumble at full speed share (world units along the camera's up) and its rate (per second)
  camRumble: 0.00012,
  camRumbleRate: 23,
  // S4 snow streaks always: on/off; streak strength at full speed share (share of the boost's full streaks)
  streaks: true,
  streakShare: 0.45,
  // S6 wind: on/off; loudness at full speed share, low-pass cut-off at rest and at full speed (Hz)
  wind: true,
  windVol: 0.32,
  windLo: 350,
  windHi: 2400,
  // pass-by swoosh: a rival within this distance (world units), a tall prop this far to the side; least seconds between swooshes
  swoosh: true,
  passR: 0.008,
  propSide: 0.008,
  swooshGap: 0.22,
  // height above the surface where the side check for a tall prop is made (world units; the kart is about 0.002 tall)
  propH: 0.002,
  swooshVol: 1,
  // S7 rhythm posts on the route border: on/off, a post every this many border steps, height and width (world units;
  // kept under the gate lanterns' 0.0036 so the lit gate pair still reads as the gate)
  posts: true,
  postEvery: 5,
  postH: 0.003,
  postW: 0.0008,
  // posts stand this far outside the border line (world units) so karts pass them, not through them
  postOut: 0.0016,
  // post colour per globe (others use postColour)
  // b120: stripes on the pole, then per globe: pole, stripe, ball and foot
  postBands: 5,
  postColours: ['#fff4dc', '#d8323c', '#ffd23f'],
  postLook: { village: ['#ffffff', '#d8323c', '#2f8f4e'], workshop: ['#ffe9b8', '#2f6fd0', '#d8323c'], ice: ['#ffffff', '#6fb7ea', '#2f62b5'], nye: ['#2b2f66', '#ffd84a', '#ffffff'],
    lny: ['#c8202c', '#ffcf3a', '#ffcf3a'], valentine: ['#ffffff', '#ff6f9f', '#d8204f'], easter: ['#ffffff', '#b58be0', '#ffd84a'], halloween: ['#33263f', '#ff8a2a', '#9ee04a'] },
};
// b82 (owner 2026-12-20 00:46 picks T3 "snow slides downhill: the whole snow cloud drifts and piles up on the low side" and
// T4 "tilt gauge: a small globe icon on the HUD that tips with the real angle"; 08:07 "go"). The drift already exists (b64
// option 2, DOWNHILL_VIEW.slide); b82 adds the pile and the gauge. race.html?tiltfx=0 turns both off (control runs).
// b119 where a road runs over itself (tracks.js crossings; New Year's figure eight): the checkered square and its lamps
export const CROSSING = {
  // the square: share of the road's width, tiles each way, height over the road, colours
  share: 0.96,
  tiles: 6,
  lift: 0.0006,
  tileA: '#fff6df',
  tileB: '#d99a2b',
  // the lamps: distance before the crossing, outside the road's edge, post height and thickness, lamp size, colours (free, a kart is
  // coming on the other road, between two blinks), blinks a second
  before: 0.032,
  out: 0.0042,
  h: 0.0135,
  post: 0.0011,
  lamp: 0.0026,
  postColour: '#2b2b38',
  free: '#ffb43a',
  coming: '#ff2b2b',
  off: '#4a1414',
  blink: 4,
  // a kart counts as coming from this far before the crossing until this far past it (world units; 0.06 is about 1.2 s)
  look: 0.06,
  past: 0.01,
  // the pill the first time it comes up: how far ahead, words
  tellAhead: 0.09,
  text: 'Crossroads! Red lamps: kart coming',
};
// b118 the map in the race (owner 2026-12-24 21:12 "track shown? how play er know"): this layout's road from above, you, the rivals, the
// next hazard's place, the tube. Page: ?map=0 = off
export const RACE_MAP = {
  on: true,
  // drawn this many times a second, on a canvas of px x px; points round the lap
  rate: 12,
  px: 240,
  points: 170,
  // shares of its width: empty rim, road, its edge, start arrow, your dot, a rival's dot, the hazard's sign, the tube's line
  look: { round: true, pad: 0.145, road: 0.066, edge: 0.014, arrow: 0.052, back: 'rgba(22,18,15,0.82)', floor: 'rgba(255,255,255,0.12)', colour: '#ffffff', rim: '#16120f', start: '#ffcf4a' },
  you: 0.062,
  rival: 0.032,
  sign: 0.052,
  tube: 0.02,
  // colours: your dot (rim), the hazard's sign, the tube
  youRim: '#16120f',
  youColour: '#ff2f4e',
  hazard: '#ff9a1f',
  tubeColour: '#4fc3ff',
  // after a Globe Shake the road on the map flashes in this colour for so many seconds: the layout has changed
  changed: '#ffcf4a',
  changedT: 2.4,
};
export const TILT_FX = {
  // T3 snow pile at the foot of the glass on the downhill side: on/off
  pile: true,
  // how far in from the glass the pile reaches, and its height at the glass at a full tilt (world units)
  // b82b: sample 1 (0.03 wide, 0.009 high) lay over the road near the glass as a flat patch: narrower and lower
  pileW: 0.014,
  pileH: 0.006,
  // the pile's colour (the globe floor's grey-white, not pure white: pure white under the warm lights read cream)
  pileColour: '#e9ebee',
  // only raised snow shows: the pile fades in from this share of its full height (flat parts are see-through, no hard edge)
  pileShow: 0.25,
  // how narrow the heap is round the rim (higher = narrower; 2 = about a third of the rim)
  pilePow: 2.5,
  // seconds to pile up to a new tilt, and to settle back when the globe levels
  pileRise: 0.9,
  pileFall: 1.6,
  // T4 tilt gauge under the clock: on/off; below this share of the full tilt the gauge is dimmed (it stays on screen)
  gauge: true,
  gaugeDim: 0.12,
  // gauge opacity when level and at a full tilt (owner 2026-12-20 11:27: full strength when level, so it reads over anything;
  // was 0.45)
  gaugeOpMin: 1,
  gaugeOpMax: 1,
};
// b83 G1 (owner 2026-12-20 00:46 picks "loose things roll when the Kid tilts"; 12:41 "go"; after sample 1 (12 balls placed on the
// floor: near the player 3.8% of the race, touching a kart 0.2%) he chose "roll out beside the road"): big props beside the
// road let go of balls when the tilt starts; they roll across the road and vanish at the glass. Sample: village baubles in
// plain shapes; other globes after the owner sees it. race.html?roll=0 turns them off.
export const ROLL = {
  // on/off
  on: true,
  // per globe (any other ROLL value may be overridden in a set): pool size (on the floor at once, fixed), colours and drawn shape (ball, egg, box = present, pumpkin); they all
  // roll and bump as balls of `radius` (b84, owner 2026-12-20 18:52 "go": Easter eggs, workshop presents, Halloween pumpkins)
  sets: {
    // b117 pools 16 -> 5: owner 2026-12-24 19:48, too many obstacles for the lane
    village: { pool: 5, shape: 'ball', c: ['#d8262e', '#e8b730', '#2f8f4e', '#2c6fd1', '#e8e2d6'] },
    // Easter's props are small and further from the road: smaller footprint, up to 60 mm away, closer together (1 source -> 4)
    easter: { pool: 5, shape: 'egg', srcArea: 0.00003, srcRoadMax: 0.06, srcSpread: 0.05, srcGap: 0.02, c: ['#f6b8d0', '#b9e3f7', '#fff1a8', '#c8f0b4', '#e6c8f5'] },
    // the workshop has many big props by the road (5 sources, pool full 1381 times in 60 s): one release every 1.6 s each
    workshop: { pool: 5, shape: 'box', c: ['#d8262e', '#2c6fd1', '#2f8f4e', '#e8b730', '#9b4fc8'] },
    // Halloween: a smaller footprint gives 3 sources (2 at the default)
    halloween: { pool: 5, shape: 'pumpkin', srcArea: 0.0001, c: ['#e8731e', '#f08a2a', '#d8621a'] },
  },
  // ball radius (world units; a kart is 0.0046 wide) and mass (a kart is about 400 x its driver's weight)
  radius: 0.0026,
  // b117: 160 -> 25: karts knock them away instead of being stopped by them (owner 2026-12-24 19:44 "the egg stop too much")
  mass: 25,
  // sources: props with a footprint of at least srcArea (world units squared), srcRoadMin to srcRoadMax from route A, at most
  // `sources` of them, at least srcSpread of a lap and srcGap apart (biggest first)
  srcArea: 0.00015,
  srcRoadMin: 0.004,
  srcRoadMax: 0.03,
  sources: 6,
  srcSpread: 0.1,
  srcGap: 0.04,
  // b83b: a source lets go of one ball every releaseGap seconds while the globe is tipped at least releaseShare of a full tilt
  // and the road lies downhill of it (cosine between the way to the road and downhill at least releaseDot); kick = push off
  // toward the road (world units per second)
  releaseShare: 0.4,
  releaseDot: 0.3,
  // b117: 1.0 -> 3.0
  releaseGap: 3.0,
  kick: 0.008,
  // a rolling ball takes this share of the downhill pull (a solid ball: 5/7), times gain (1 = real, more = livelier)
  rollShare: 0.714,
  gain: 1.6,
  // share of the snow mound's slope that pulls them out toward the glass (1 = real; 0 = only the tilt moves them)
  moundPull: 1,
  // a ball at rest stays put while the pull on it is under this share of gravity, and rolling friction slows a moving ball
  // by this share of gravity
  stick: 0.12,
  friction: 0.05,
  // speed cap (share of a kart's reference top speed)
  maxSpeed: 0.9,
  // seconds: a ball grows in over popIn when let go, goes out after lifeMax or at the foot of the glass, shrinking over popOut
  popIn: 0.2,
  lifeMax: 7,
  popOut: 0.25,
};
export const ROOM_ART = {
  // the approved blurred room (art/kid/out/room.png) as the backdrop: brightness, turn so the tree shows at the start
  roomLight: 0.9,
  roomYaw: 0,
  // snow inside the globe: on/off, flake count, flake size and fall speed (world units, per second),
  // colour, opacity, how much faster it whirls during a Globe Shake
  snowOn: true,
  snowCount: 260,
  snowSize: 0.0014,
  snowFall: 0.03,
  snowColour: '#ffffff',
  snowOpacity: 0.85,
  snowShake: 6,
};

// b64 (owner 2026-12-13 11:59 "test all"): three ways to show which way is downhill during a tilt, each on its own
// switch; the owner picks after before/after stills. race.html?view=0 shows none, view=1,2,3 picks (overrides these)
export const DOWNHILL_VIEW = {
  // option 1, horizon tips with gravity: on/off
  roll: true,
  // option 1: share of the way the chase camera's up turns from the floor normal toward real "up" (floor only). Owner
  // 2026-12-13 14:10: the downhill view "should be like look from a roller coaster": the camera keeps true level like a
  // rider's eyes, so the floor drops away ahead downhill [team start 1.0; over 1 makes the slope look steeper than it is]
  // owner 2026-12-13 15:14: exaggerated, 1.5
  rollShare: 1.5,
  // option 2, snow slides downhill: on/off
  slide: true,
  // option 2 [team]: sideways drift of the snow at a full tilt (world units per second; snow falls at about 0.03)
  slideSpeed: 0.07,
  // option 2 [team]: flakes in a box round the camera that stream downhill while tilted: count, box size and flake
  // size (world units), opacity at a full tilt, sideways speed at a full tilt and fall speed (world units per second)
  slideCount: 160,
  slideBox: 0.09,
  slideSize: 0.0011,
  slideOpacity: 0.9,
  slideSpeedNear: 0.05,
  slideFall: 0.006,
  // b64 (owner 2026-12-13 14:11): while GRIP is held and wound up, the kart counts as facing downhill when the slope along
  // its heading is at least this share of a full tilt; then the HUD says letGoText and the GRIP button turns green
  letGoFace: 0.25,
  letGoText: 'LET GO! downhill',
};

// b49: sound. Songs are the owner's (Gemini, claude/SOUNDTRACK.md), loudness-matched copies in assets/music/.
export const SOUND = {
  // mix: master, music, effects loudness (0..1); b75f (owner 2026-12-15 10:05 "i dont want engine sound"): no engine
  master: 0.9,
  music: 0.45,
  effects: 0.8,
  // b55: the Kid's voice loudness, and how far the music dips while he speaks (share of its level)
  voice: 1.0,
  duck: 0.45,
  // song per globe; Valentine's and Easter have no song yet (owner makes them), so they play the title song
  songs: { title: 'glass_top_pole_position', village: 'sleigh_sleigh_overdrive', workshop: 'elbows_on_the_wheel', ice: 'above_the_frostline', lny: 'gemini_music', halloween: 'globe_on_fire', nye: 'ticking_at_the_redline',
    // owner 2026-12-14 01:56: his Valentine's and Easter songs (Gemini, from the b66 prompts)
    valentine: 'candy_heart_drift', easter: 'hop_hop_redline' },
  // per-song level (0-1) so every globe sits at the others' loudness: his two new songs measure -10.8 / -10.9 LUFS, the
  // other seven -14.1 to -16.4 (median -16.0): 5 dB down. The files stay his unedited originals.
  songGain: { valentine: 0.55, easter: 0.55 },
};

// Race model 2 (b46, owner 2026-12-12, claude/RACE-MODEL.md): the whole dome is road, gates on the route, the Kid
// tilts the globe (eyes, then hand, then tilt), gravity surfing, snow-current rides. All [start].
export const DOME = {
  // gravity inside the globe (world units / s^2): sets how hard tilts and the walls pull
  gravity: 0.0115,
  // toy magic that helps a kart stick to the glass, as a share of gravity (wall-of-death rule: v^2/R + stick >= pull off)
  stick: 0.6,
  // sideways grip: how fast sideways sliding dies away (per second); lower = slides more on a tilt
  grip: 7,
  // engine drag above top speed (per second): extra speed from going downhill fades at this rate
  overDrag: 0.35,
  // speed above top speed a kart can carry; anything beyond fills the surf meter instead
  carry: 1.15,
  // surf meter: how much of the overflow goes in, its size (s of push), push strength (multiple of top speed per s)
  surfGain: 40,
  surfMax: 2.0,
  surfPush: 0.9,
  // b58 (owner 2026-12-12: SURF "fills too rarely"; races are mostly on the floor now): surf meter added per gate passed (s) [team]
  gateSurf: 0.1,
  // gravity share in a fall off the glass
  airGravity: 0.35,
  // b53 (owner 2026-12-12) moves: snow-current ride and Grip + slingshot. b62 (owner 2026-12-13 ~03:00: "is leap
  // necessary? and tilt is the selling point") switched LEAP and Dome loops off; b74 (owner 2026-12-15 05:32: "what is no
  // longer valid should be deleted") deleted them with the glass hop, the press buffer and the late press. A ride starts by
  // itself when the kart drives through its blue ring
  currentOn: true,
  gripOn: true,
  // Snow-current ride: ribbons of swirling snow through the air between two route points (1-2 per layout, placed
  // where the route bends so the ribbon cuts the corner). Route distance spanned (units), straight-line share max
  curDMin: 0.12,
  curDMax: 0.24,
  curRatioMax: 0.8,
  // b101: Easter's road is one wide round, so its rides cut less of it off (0.8 found none)
  curRatioFor: { easter: 0.95 },
  // how high the ribbon arcs toward the globe's centre (units), its half width (units), samples along it
  curHeight: 0.07,
  // b72 (owner 2026-12-14 17:11 "fix it": rides through props): extra arc heights, as multiples of curHeight, tried after the
  // old four when an arc crosses a prop (tools/ride_bans.py); a higher arc keeps the ring where it was
  curHigher: [1.3, 1.6, 2.0],
  curHalfW: 0.008,
  curSamples: 48,
  // entry: within this distance of the ribbon's start the ride starts (units); lowest speed (share of top)
  curEntryR: 0.012,
  curMin: 0.3,
  // ride time = route distance / speed x pace, clamped (s); steering moves across the ribbon (units/s);
  // at the ribbon's edge progress slows by this share
  curPace: 0.85,
  // Owner 2026-12-20 21:24 option C ("too much mid air time": air off the road, glass driving not counted) and 21:46
  // "do what you think best": rides 1.0-2.0 s (was 1.5-3.2), ringShutT 6, ringFirstOpen on (tests/air_report.mjs)
  curTMin: 1.0,
  curTMax: 2.0,
  curSteer: 0.03,
  curEdgeSlow: 0.35,
  // snowflakes along the ribbon: count, pickup distance across (units), surf meter each (s)
  curFlakes: 5,
  // b75f (owner 2026-12-15 10:06 "the flake in the tube change to a flashy small arrow"): each pickup is a small arrow
  // pointing along the ride: length and width (world units), tilt of its tip up toward the chasing camera (radians),
  // flashes per second between two colours
  curArrow: { len: 0.0055, wide: 0.0042, tilt: 0.6, rate: 4, colours: ['#ffd23f', '#ffffff'] },
  curFlakeR: 0.004,
  curFlakeSurf: 0.3,
  // ribbon look (plain shapes): colour, opacity; entry ring colour
  curColour: '#bfe9ff',
  curOpacity: 0.28,
  curRingColour: '#9fe8ff',
  // Grip: hold to plant the felt tyres. Sideways grip while held (per s; normal is grip above); stick to the glass
  // while held (share of gravity; 1 or more = never falls); top speed share while held; how fast it brakes down to it
  gripHold: 40,
  gripStick: 1.1,
  gripTop: 0.75,
  gripBrake: 2.0,
  // slingshot: gripping against a downhill pull winds the tyres; full at windMax (share of top speed) after windFill
  // s of a full-gravity pull (a 25 degree tilt takes about 2.4x longer). Let go above windMin: flung forward by it
  windMax: 0.5,
  windFill: 0.6,
  // b59: any charge the GRIP fill shows (one tenth of windMax) flings; it was 0.1 (two tenths) and an early release did nothing
  windMin: 0.05,
  // b62 (owner 2026-12-13: "slingshot should be fastest and longer"): a full wind flings the kart to slingTop x top
  // speed (the boost cap) and holds it there for slingHold s, pushed back up by slingPush (share of top per s) on a
  // climb; a part wind gives that share of both. SURF stays below: surfCap x top, at most surfBurst s per press [team]
  slingTop: 1.4,
  slingHold: 1.6,
  slingPush: 1.2,
  surfCap: 1.2,
  surfBurst: 1.0,
  // rivals grip on the glass when speed holds them on with less than this margin over the pull off the glass
  aiGripMargin: 1.3,
  // rivals also grip when sliding sideways faster than this share of top speed (a tilt)
  aiGripSlide: 0.15,
  // b58: rivals wind a slingshot on purpose now and then: chance per step on a tilted floor and a straight (they let go
  // when wound, as before) [team]
  aiSlingChance: 0.007,
  // route drawn as a faint painted line (owner 2026-12-12: "faint line of track, ring is distracting"): width, colour, opacity
  lineWidth: 0.0022,
  lineColour: '#fff6e0',
  lineOpacity: 0.45,
  // gates drawn as flat marks across the line, as wide as the gate: length along the route, colour; the next gate's colour
  gateMarkLen: 0.0016,
  gateMarkColour: '#e8d9a8',
  nextGateColour: '#9dffb0',
  // the Kid's tilt: seconds between tilts, largest tilt (degrees), time to tip, share of tilts that go back to level
  tiltEvery: [6, 10],
  tiltMax: 25,
  tiltTime: 1.2,
  tiltLevel: 0.3,
  // b64 (owner 2026-12-13 11:25 "Downhill is fast"): on/off for tilt hill speed on the floor
  hillOn: true,
  // b64 [team start]: extra speed heading straight down a full tilt (share of the kart's speed; 0.3 = 1.3x, the total stays under boostCap 1.4)
  hillDown: 0.3,
  // b64 [team start]: speed lost heading straight up a full tilt (share; 0.2 = 0.8x)
  hillUp: 0.2,
  // b64 [team start]: how fast the hill share follows the slope (per second)
  hillRate: 2,
  // b64 (owner 2026-12-13 15:14 "yes"): holding GRIP stops a blue ring from starting a ride (wind up or ride, your choice)
  gripSkipsRide: true,
  // b64 (owner 2026-12-13 15:14 "it sort of knock player and com ... but it is not to drop them"): on/off for the tilt knock
  knockOn: true,
  // b65a (owner 2026-12-13 16:42 "feel weak"): sideways kick a floor kart gets halfway through a tip, as a share of its
  // top speed, for a lean change of a full tilt, thrown the way the globe tips (1.2: median drift 3.9 mm, kart 4.6 mm)
  knockSpeed: 1.2,
  // b65a: largest lean change counted, in full tilts (swinging from one side to the other is up to 2)
  knockMaxScale: 1.5,
  // b65c (owner 2026-12-13 21:54 "yes they should and at least two weaker than human reaction ... all of them still work
  // with intent to win"): each rival steers from what it saw this many seconds ago (it still feels its own turning, so it
  // does not weave) and catches a knock slide after the same time. Human range 0.25-0.4; Father Time and Jack-o'-Lantern
  // slower than a person [team start, per driver]
  // owner 2026-12-14 01:28 "lower reaction of the other racer", picked "slower, only some": the four front-runners about 0.1 s slower
  // (was bunny 0.25, elf 0.28, frost 0.3, lion 0.32). 80 village races: novice stand-in top 4 in 48 (was 22), pro 71; +0.2 s gave 78 and 78
  // owner 2026-12-14 04:06 picked halfway (+0.05 s): 80 village races novice top 4 in 49, pro 75; dome sim 18/18 (at +0.1 s the
  // autopilot missed both Halloween rings all race); learn controls 9 lines of the accepted ring-timer family (+0.1 s: 10)
  // b87 rubber band (owner 2026-12-20 22:23 "want a real rubber band ... on a switch and measure it with the new-player and
  // pro bots"; 22:59 "give player a fight and still keep the ai with intent to win and human reaction"): a rival more than
  // rbDead gates ahead of the player loses up to rbAhead of top speed, one more than rbDead behind gains up to rbBehind, full
  // at rbFull gates (smoothstep); within rbDead gates no band (they race flat out); reaction times never change; player
  // untouched. tests/rubber_report.mjs, 8 globes x 20 seeds: off novice top4 64% wins 17% 5.5 s behind winner (pro wins
  // 53%, 2.0 s); b87 (-12%/+6%, no dead zone) novice 69% 21% 3.8 s, pro 62% 1.1 s; these values novice 65% 24% 4.8 s,
  // pro 46% 1.7 s; time with a rival within 1 gate 88% off, 89% on [team pick]
  rbOn: true,
  // b95: 0.04 -> 0.09 and rbBehind 0.08 -> 0.05: on the wider road rivals drive cleaner (in deep snow 11% -> 6% of the time)
  // and the new-player bot fell from 73% to 50% top 4
  rbAhead: 0.09,
  rbBehind: 0.05,
  rbFull: 3,
  // b87b: gates either side of the player with no band at all (rivals in a fight with the player race flat out)
  rbDead: 1,
  // b101 (owner 2026-12-24 09:34): easier for new players on one globe: a rival ahead of the player keeps this share of its
  // top speed (full effect from half a gate ahead). Rivals behind are untouched, so a player in front gains nothing
  // b115 easter 0.95: a ride now jumps the new meadow bend, so the front-runner got away (new player 3.7-5.1 s behind; 1.8-2.6 with it)
  // b117: every globe: with one tube, fewer hazards and slow glass a new player fell from 63 to 40% top 4 on the village, 79 to 38% on lny
  // (48 races a globe); with these 40-69% and 1.1-5.8 s behind the winner
  // b119: nye 0.97 -> 0.9 for the figure eight (48 races: new player top 4 27% -> 48%, 4.5 -> 1.9 s behind the winner)
  rivalEase: { village: 0.95, workshop: 0.96, easter: 0.93, lny: 0.93, halloween: 0.9, valentine: 0.93, ice: 0.95, nye: 0.9 },
  rivalReact: { bunny: 0.3, elf: 0.33, frost: 0.35, lion: 0.37, cupid: 0.36, santa: 0.4, jack: 0.5, time: 0.6 },
  // b65c: on/off for the rival reaction time (off = they steer on the same step, as before)
  reactOn: true,
  // b65a: the player's camera jolts sideways when the knock hits (metres at a full shove; 0 = off)
  knockCam: 0.004,
  // b65a: seconds the camera jolt takes to settle
  knockCamTime: 0.35,
  // b77 (owner 2026-12-15 16:02 "do it"): when a tilt knock hits the player the race holds for this many seconds
  // (hit-stop; the race clock stops with it, so times and results are unchanged; 0 = off)
  hitStop: 0.05,
  // b77: the player's kart flashes white on that knock: on/off, seconds, and size of the white glow (metres)
  knockFlash: { on: true, time: 0.14, size: 0.011, colour: '#ffffff' },
  // b77 (owner 16:02 "do it"): twin ribbons in the rider's colour trail every kart from its rear corners while its
  // slingshot holds (b77 sample: one wide band read as a painted road line): on/off, points kept, metres between points
  // (points x gap = length; short, so the player's ends well before the chase camera), each ribbon's width at the kart
  // (tapers to a point), metres from the kart's centre line, lift off the floor, opacity at the kart (fades to 0 at the
  // tail), seconds the tail takes to shrink away after
  slingRibbon: { on: true, points: 10, gap: 0.0008, width: 0.0007, apart: 0.0011, lift: 0.0012, opacity: 0.9, tail: 0.3 },
  // b64 (owner 2026-12-13 11:25): the player starts from a random grid slot each race (off = last, as before)
  gridRandom: true,
  // b64 (owner 2026-12-13 11:25 "blue-ring ride on a timer"): on/off for the ring opening on a beat (off = always open).
  // Owner 2026-12-13 16:42 "on and accept the misses": on at his 3 s open / 3 s shut; a learner with a 0.4 s reaction
  // rides about half the ring passes (b64: 45-60%; timer off 89%); 2 s open / 1 s shut measured best (65-76%)
  // Owner 2026-12-13 17:55 "standardized": the same 3/3 timer in every race, the first race included (first ride and
  // BOOST may come after 45 s on village and lny: accepted)
  ringTimerOn: true,
  // b70 option A, offered to the owner (not picked yet): each ring stays open until the player has ridden it once, then its timer runs
  // b85 (owner 2026-12-20 "do what you think best"): on. With C alone the fresh-player bot made top 4 in 28 of 80 village
  // races (bar 40) and the Halloween player bot never rode; with this on 46 of 80 (seeds 201-280: 52, now 51), sim 34/34
  ringFirstOpen: true,
  // b64 [team start, offered to owner 11:25]: seconds the ring stays open, then closed
  ringOpenT: 3,
  // b85 owner option C: 6 s (was 3); with curTMin/curTMax 1.0-2.0 and ringFirstOpen: air all globes 11.8% -> 8.4%,
  // Valentine 12.7 -> 9.3, NYE 20.4 -> 12.0 (tests/air_report.mjs, same session)
  ringShutT: 6,
  // b64 [team]: seconds between neighbouring rings' beats, so they are not all open at once
  ringStagger: 1.3,
  // b64 [team]: seconds of countdown glow before a ring opens (a tell: at least 0.4 by the fairness rule)
  ringTell: 1.0,
  // b64 [team]: shut ring colour and opacity; its ribbon's opacity while shut; countdown blinks per second
  ringShutColour: '#7088a0',
  ringShutOpacity: 0.7,
  curShutOpacity: 0.08,
  ringBlink: 4,
  // warnings before a tilt: the Kid's eyes turn first, then his mitten shows (s each; at least 0.4 by the fairness rule)
  eyesLead: 0.6,
  handLead: 0.6,
  // gates: spacing along the route (world units), radius, a little extra reach so a gate is passed when brushed
  gateGap: 0.13,
  gateR: 0.026,
  // b65b (owner 2026-12-13 20:47: 8th at 2:44.0, winner 1:22.6): a gate counts when the kart passes it along the route
  // within this distance of its centre (was gateR x 1.15 = 30 mm; a 0.4 s hand-steering player missed 15 gates in 18
  // races, most 31-40 mm out, each costing about 27 s) [team start]
  gatePassR: 0.06,
  // b65b: a kart this far past a gate along the route without it counting is picked up at once and set down just before
  // that gate (the normal put-back), not left 25 s for the timeout
  gateMissPast: 0.03,
  // b65c: a gate counts only while the kart's nearest route point is within this many points of it (gates are about 65
  // apart; workshop B's track passes within 60 mm of itself, where a kart counted gate 12 from half a lap away)
  gateIdxNear: 40,
  // b65c: off the line, a kart's place on the route is looked for between its last and next gate plus this many points
  // each side, and over the whole route only when farther than riFar (m) from that stretch
  riSpan: 60,
  riFar: 0.1,
  // b65b: how far before the missed gate it is set down
  gateMissBack: 0.012,
  // b65b: after a Globe Shake, a kart's next gate is taken from where it lands (off = proportional, as before)
  gateShakeFix: true,
  // put-back: the Kid sets a kart at its last gate if it passes no gate for this long, or barely moves for stuckTime
  gateTimeout: 25,
  stuckTime: 3,
  // Globe Shake: chance per gate passed (any racer), most per race, warning, time on the ceiling, gravity toward the top
  shakeChance: 0.004,
  shakeMax: 2,
  shakeWarn: 1.5,
  shakeCeiling: 5,
  shakeLift: 2.5,
  // b97 (owner 2026-12-24 05:15): the real ceiling ride. on/off (off = the old weak pull); seconds of flight up and down;
  // how long before the warning ends a kart may leave the road, once the sky over it is open; the ceiling track's distance
  // from the dome's top against the floor track's distance from the middle; no shake starts when the leader is closer to the
  // finish than this (s at top speed), so nobody finishes upside down
  shakeRide: true,
  shakeUp: 1.4,
  shakeDown: 1.3,
  shakeEarly: 1.2,
  // longest the warning is drawn out for a kart still under a roof or lanterns (s)
  shakeWait: 1.0,
  // farthest from the road's middle a flight ends (world units; everyone flies the same distance along the road: a level race)
  shakeLat: 0.007,
  ceilScale: 0.92,
  // the ceiling track never hangs lower than this from the dome's top (along the glass)
  ceilReach: 0.29,
  shakeLast: 15,
  // rivals: how far ahead along the route they aim (world units, plus a share of speed), and when they spend surf
  // b52: 0.03 + 0.5 cut floor corners into props (village 4.8 prop hits per rival per lap; 0.02 + 0.3: 0.11)
  aiLook: 0.02,
  aiLookSpeed: 0.3,
  aiSurf: 0.6,
  // rivals' own lines: spread across the route (world units, either side), and passing: look ahead, side step
  // b52: kept inside the gate's lane (laneW 0.065 u = 7.2 mm each side; was 8 and 9 mm, from the old wide road)
  // b95: 0.004 -> 0.007 with the wider road
  aiLineSpread: 0.007,
  aiPassLook: 0.025,
  // b95: 0.0045 -> 0.0065
  aiPassSide: 0.0065,
  // b63 pinches (tracks.js `pinches`): near a prop that stands in the lane, rivals close their own line and their
  // passing step onto the route's centre line, which clears the prop by TRACK_CONFIG.pinchClear (owner 2026-12-13:
  // "some prop must disturb the player"). On/off, then the ramp (units of floor radius) from full squeeze at pinchR
  // to the normal line
  aiPinchLine: true,
  aiPinchRamp: 0.08,
  // b86 (deep snow beside the road): rivals' aim stays within this distance of the route centre on the floor (road half
  // 7.2 mm less a kart half width and a margin), and a rival out past it aims back in by this many times how far it is out
  // b95: 0.0042 -> 0.0075
  aiRoadKeep: 0.0075,
  aiSnowBack: 2,
  // b86: rivals aim further ahead by this many times their reaction time x speed (anticipation; reactions unchanged)
  aiReactLook: 1,
  // b63: least distance between the two snow-current rings of a layout, as a share of the lap (centre to centre) [team]
  curSpread: 0.3,
  // b117 (owner 2026-12-24 19:53 "is it because keep going up the tube and the sense of it being the same?"): tubes per lap. Every
  // layout had two, always over its sharpest bends: riding both flew over 22-37% of the lap. 2 = as before
  curMax: 1,
  // b119: route points (2 mm each) a gate keeps from a crossing
  crossGate: 24,
  // which of a layout's two picks to keep where it is not the first (late in the lap, a new player's first ride came after 70-91 s)
  curPick: { lny: { A: 1 }, nye: { A: 1, B: 1 }, easter: { A: 1, B: 1 }, halloween: { A: 1, B: 1 }, workshop: { A: 1 } },
};

// Driver styles and vehicle classes and quirks (GDD 6). Numbers are [start].
// weight: shove share in bumps; accel: acceleration multiple; extra fields switch a style on.
// b52 route border (owner 2026-12-12: props border the route instead of the white line and green gate bar; low, karts
// drive over them; a festival set per globe). Globes without a set keep the painted line. All sizes world units.
// b86 road and deep snow (owner 2026-12-20 21:24 "slow areas beside the track and maybe a different colour for the track";
// 21:41 "snow outside of track should pile higher"). Sizes in world units (1 mm = 0.001). Look first; slow-down after OK.
export const ROAD_SNOW = {
  // on/off (off: the floor as before, no road strip, no banks)
  on: true,
  // road: inset from the border line, lift off the surface, darker edge stripe width, roughness, sample spacing
  roadInset: 0.0003,
  lift: 0.0002,
  edgeW: 0.0012,
  roadRough: 0.9,
  every: 0.0015,
  // snow banks beside the road on the floor: height, start / rise / width / fall (from the road edge), columns, clearance
  // from other parts of the same route (plus ramp), fade toward the fillet (floor arc length), top lighter than the floor by
  bank: { h: 0.003, start: 0.0005, rise: 0.004, width: 0.02, fall: 0.008, cols: 9, clear: 0.002, clearRamp: 0.004, floorFade: 0.01, topLift: 0.12 },
  // route samples nearer than this along the route are the same stretch (not a crossing)
  selfSkip: 0.04,
  // deep snow slows a kart: share of top speed lost at the bank's full height (scales with snow depth under the kart)
  slow: 0.35,
  // b117 (owner 2026-12-24 19:44 "going on glass i can just ignore track"): anywhere off the road is slow, on the glass and on the
  // floor past the banks too (measured: 84-100% of off-road glass cost nothing). Share of top speed lost; where it starts and where
  // it is full (world units outside the road's edge); every how many route points the nearest road is looked for; the pill
  far: { on: true, slow: 0.45, start: 0.002, full: 0.014, stride: 4, text: 'Off the road: slow! Get back on it' },
  // road colour per globe (owner 2026-12-20 23:12 picked look B, festival colour per globe; banks take the globe's floor
  // colour from GLOBES). NYE and Easter changed from the sample: their first road colours matched their floors.
  looks: {
    village: { road: '#8a7f74', edge: '#6b6159' },
    workshop: { road: '#9a6a43', edge: '#75502f' },
    ice: { road: '#7fb3d9', edge: '#5e8fb5' },
    nye: { road: '#b9b2c9', edge: '#e2b85a' },
    lny: { road: '#b5312d', edge: '#d9a93b' },
    valentine: { road: '#e48aa8', edge: '#c4607f' },
    easter: { road: '#b79ad8', edge: '#8f6fb8' },
    halloween: { road: '#6a4a8c', edge: '#e07a1f' },
  },
};

// b99 deep snow stretches on the road itself (owner 2026-12-20 21:24 "both": slow areas beside the track and slower road
// sections; 12-24 08:33 "start"): snow covers the road but for one clear line that sweeps across. On the line: full speed. Off it: slowed
// like the banks (ROAD_SNOW.slow by depth). BOOST ploughs through.
export const SNOW_ROAD = {
  // on/off (page: ?snowroad=0)
  on: true,
  // globes that have them, and how many per lap at most (fewer where the road has no room clear of rides, crossings and the
  // start)
  // (2 a lap until b117: owner 2026-12-24 19:48, too many obstacles for the lane)
  // (b118: ice and valentine none: no road calm enough for a driver who reacts in 0.5 s)
  // (b119: nye none: on the figure eight a driver 0.5 s late was stuck in it in 37% of passes, and the road has the crossing now)
  globes: { village: 1, workshop: 1, ice: 0, nye: 0, lny: 1, valentine: 0, easter: 1, halloween: 1 },
  // length of a stretch, snow depth, ramp in and out along the road (world units)
  // (0.1 until b118: the shorter one fits on straighter road)
  len: 0.08,
  h: 0.003,
  ramp: 0.012,
  // the clear line: half width, soft edge, and how far from the road's centre it starts (left) and ends (right): one sweep across
  // (half width 0.005, sweep 0.0045 until b117: 10 of 21 mm clear)
  // (sweep 0.0035 until b118: a driver who reacts in 0.5 s was stuck in the snow in up to 50% of passes; now it runs straight down the middle,
  // owner 2026-12-24 21:25 "avoidable by human reaction?")
  lineHalf: 0.0072,
  lineEdge: 0.0016,
  swing: 0,
  // a road turning more than this over a stretch (radians) gets a straight lane down the middle
  sharp: 1.75,
  // share of the slow-down left while BOOST burns
  plough: 0.15,
  // placing: kept clear of the start line, and of the rings and landings of snow rides; least distance between two (world units)
  fromStart: 0.2,
  fromRide: 0.05,
  // b118: this much road before a stretch counts too when the straightest place is chosen (world units)
  calm: 0.09,
  // most the road may turn over a stretch and that run-up (radians); a layout with no such place has none
  turnMax: 2.45,
  // b117: and of the globe's own set-piece: one thing at a time on the road
  fromPiece: 0.2,
  apart: 0.35,
  // rivals: how far before a stretch they line up (world units), share of their own line kept beside the clear line. They
  // get no special BOOST for the snow: with one, new players fell from 74% to 61% top 4 (80 races; without it 69%)
  aiLineUp: 0.06,
  aiKeep: 0.1,
  // columns across the road in the drawing; the snow's colour (cooler and brighter than the banks, so it reads on the road)
  cols: 21,
  color: '#f4fbff',
  // snow stakes along both edges, so a stretch shows from afar: distance between them, height, half width (world units),
  // distance outside the road's edge, colours from the foot up in bands
  stake: { every: 0.025, h: 0.0105, w: 0.00045, out: 0.003, bands: ['#ff7a1a', '#ffffff', '#ff7a1a', '#ffffff', '#ff7a1a'] },
  // the pill the first time a stretch comes up in a race: how far ahead (world units), words
  // (0.07 until b118; 0.1 is about 2 s)
  tellAhead: 0.1,
  tell: 'Deep snow! Take the clear line or BOOST',
};
// b103 set-pieces, one per globe (owner 2026-12-20 "G2", 12-24 "all go"). Page: ?setpiece=0 = off
export const SET_PIECE = {
  on: true,
  // b117 (owner 2026-12-24 19:44 "fire in the cny do what"): passing a hazard while it is live without touching it fills the BOOST meter
  // by this much (seconds of BOOST) for whoever does it; the pill
  dodge: { surf: 0.35, text: 'Dodged! BOOST filled' },
  // b117: flames on a kart that was caught (fire: flames, fireworks: coloured sparks): how many per kart, size, height
  burn: { n: 5, r: 0.0017, rise: 0.0065 },
  // Snow Village: the parked toy train whistles, rolls out over the road, waits and backs up
  train: {
    on: true,
    globe: 'village',
    // seconds: first whistle after GO, parked between runs, warning, rolling out, across the road, backing up; least wait after
    // a Globe Shake
    first: 11,
    wait: 6.5,
    tell: 1.3,
    out: 0.8,
    hold: 1.1,
    back: 1.0,
    afterShake: 4,
    // the train's box parked (world units): back and front along x, middle and half width in z, height; how far it rolls out
    x0: -0.0145,
    x1: 0.084,
    z: 0.15,
    halfZ: 0.014,
    h: 0.055,
    // (0.054 until b117: its nose closed the whole road; owner 2026-12-24 19:48 "the lane is not wide to have so much obstacle")
    reach: 0.034,
    // kart size added round the box; share of the speed into it that comes back
    pad: 0.0035,
    bounce: 0.35,
    // b117: a kart that meets the last bit of its nose (this long) slides round it: sideways speed (share of top speed), share of speed
    // kept each step
    round: 0.013,
    roundV: 1.6,
    roundKeep: 0.985,
    // where the road crosses the rails (x); rivals: how far before it they look, and how far short of it they stop
    crossX: 0.124,
    aiLook: 0.09,
    aiStop: 0.024,
    // how far to the outside of the road a driver swings to pass its nose (world units)
    swing: 0.0055,
    // the rails over the road: from, to (x), height; colours of rail and boards
    railTo: 0.146,
    railH: 0.0011,
    rail: '#8d8f99',
    board: '#6b4a35',
    // crossing lamps: distance outside the road's edge and before the rails, pole height, lamp size, flashes a second, colours
    lamp: { out: 0.005, before: 0.018, h: 0.016, r: 0.0021, rate: 4, on: '#ff2b2b', off: '#4a1414', pole: '#f2f2f2', stripe: '#d23a44' },
    // steam puffs while it moves or whistles: how many at once, a second, size, life in seconds
    puff: { n: 10, rate: 9, r: 0.0045, life: 0.9 },
    // loudness of the whistle and the wheels
    whistle: 0.5,
    chug: 0.35,
    // the pill the first time it whistles with the player on the way to it
    text: 'Train! Swing round its nose',
  },
  // b104 Lunar New Year: the dance dragon breathes fire over one side of the road; the glow on the road shows which side first
  fire: {
    on: true,
    globe: 'lny',
    // seconds: first run after GO, rest between runs, warning, fire; least rest after a Globe Shake
    first: 9,
    wait: 4,
    // b117: it breathes when the player is this far before it (world units, from and to): on a clock it was often missed
    near: [0.1, 0.16],
    tell: 1.2,
    burn: 1.8,
    afterShake: 4,
    // its mouth, and where on the road it aims (world units)
    mouth: [0.1445, 0.086, 0.0528],
    aim: [0.193, 0.067],
    // the burning patch: length along the road; how far past the middle it reaches (the rest of the road stays clear)
    len: 0.028,
    // (0.0012 until b117: over half the road; now its outer third: starts 3 mm to that side of the middle)
    past: -0.003,
    // a kart caught in it: share of top speed, for so many seconds. BOOST blows through unhurt
    // (0.62 for 1.2 s until b117, when it met the player in few races)
    slow: 0.7,
    slowT: 1.0,
    // drivers: how far before it they pick the clear side, and how far from the middle they drive there
    // b117: share of times a rival misjudges it and is caught, so a player sees what it does
    aiMiss: 0.4,
    aiLook: 0.1,
    lane: 0.0062,
    // the drawing: flames in the air and on the road, size, colours from the inside out; glow colour, eyes
    jet: 16,
    patch: 20,
    r: 0.0048,
    colours: ['#fff1a8', '#ffc23d', '#ff8a1f', '#f2541b'],
    glow: '#ffd24a',
    // in the warning small flames already stand on the side that will burn (share of their full height): the flat glow alone
    // could not be seen from behind a kart
    ember: 0.55,
    eye: '#ff3b1f',
    smoke: { n: 6, r: 0.0028, life: 0.8 },
    // loudness of the breath in and the roar
    huff: 0.9,
    roar: 0.6,
    text: 'Dragon fire! It burns: take the clear side',
    caught: 'On fire! Slowed down',
    blown: 'Blew right through!',
  },
  // b105 New Year's Eve: three rockets fly up from the stage and land one after the other on the last straight, left, right,
  // left (the other way round every time); the landing spots light up first
  fireworks: {
    on: true,
    globe: 'nye',
    // seconds: first launch after GO, least rest between runs, launch to first landing, from one landing to the next, how long each
    // burst burns; least rest after a Globe Shake
    first: 8,
    wait: 4.5,
    tell: 1.4,
    gap: 0.9,
    burn: 1.2,
    afterShake: 4,
    // they go up when the player is this far from the first landing spot (world units, from and to; owner 12-24 13:00): on a
    // fixed clock they met 3.4 karts a race and caught the player in one race in five
    near: [0.05, 0.095],
    // where on the road they land, in driving order (x, z), and where they start (x, y, z), distance between them there
    // (three, 44 mm apart, until b117)
    // (b119: the start line moved 13 mm on with the figure eight, the landing spots with it)
    aim: [[-0.036, 0.1733], [-0.12, 0.166]],
    from: [-0.03, 0.02, 0.1],
    fromGap: 0.01,
    // how high they fly over the straight line, rocket length (world units)
    arc: 0.085,
    rocket: 0.013,
    // a burst: length along the road that slows; how far past the middle it reaches (the rest of the road stays clear)
    len: 0.014,
    past: -0.003,
    // a kart caught in one: share of top speed, for so many seconds; once per run. BOOST blows through unhurt
    // (0.62 for 1 s until b108: once the rockets waited for the player it cost them 11-14 points of top 4)
    slow: 0.74,
    slowT: 0.8,
    // drivers: how far before a burst they pick the clear side, how far from the middle they drive there, seconds of doubt about
    // whether it will still burn (or burn already) when they arrive
    // b117: share of times a rival misjudges it and is caught, so a player sees what it does
    aiMiss: 0.3,
    aiLook: 0.06,
    lane: 0.0045,
    aiDoubt: 0.2,
    // how hard a driver steers back to that line when the bend pulls the kart off it (0: not at all)
    aiHold: 1.2,
    // the drawing: sparks per burst, spark size, how wide it is at kart height, how wide the palm spreads over their heads, how
    // high, sparks in a rocket's tail
    sparks: 60,
    r: 0.0011,
    wide: 0.006,
    palm: 0.013,
    high: 0.027,
    tail: 7,
    // the light standing on each landing spot in the warning: height, half width, strength
    beamH: 0.03,
    beamR: 0.0042,
    beam: 0.55,
    // one colour per landing spot
    colours: ['#ffc93d', '#ff5fa8', '#4fc3ff'],
    // loudness of the rockets going up and of a burst
    whizz: 0.8,
    bang: 0.6,
    text: 'Fireworks! Weave through or BOOST',
    caught: 'Singed! Slowed down',
    blown: 'Blew right through!',
  },
  // b107 Halloween: three ghosts rise beside the road and drift across it; the lights dip as a warning, and go out for a while
  // around whoever touches one
  ghosts: {
    on: true,
    globe: 'halloween',
    // seconds: first time after GO, least rest between hauntings, rising beside the road, one ghost's way across, how much later each
    // next ghost sets off; least rest after a Globe Shake
    first: 8,
    wait: 4.5,
    tell: 1.4,
    cross: 3,
    later: 0.9,
    afterShake: 4,
    // they rise when the player is this far from the first of them (world units, from and to): on a fixed clock they met the pack
    // in less than one race in two
    near: [0.07, 0.125],
    // where on the road they cross, in driving order (x, z)
    // (three, 45 mm apart, until b117)
    aim: [[-0.162, 0.09], [-0.138, 0.0]],
    // how far from the middle of the road they rise and end (world units)
    reach: 0.017,
    // b117: how near the middle of the road it comes before it slips back
    peek: 0.0066,
    // touching one: distance along and across the road between ghost and kart
    along: 0.006,
    touch: 0.0036,
    // a kart that touched one: share of top speed, for so many seconds; once per haunting. BOOST goes through unhurt
    slow: 0.74,
    slowT: 1.0,
    // drivers: how far before a ghost they pick a side, how far from the middle they drive there, how hard they hold that line
    // b117: share of times a rival misjudges it and is caught, so a player sees what it does
    aiMiss: 0.3,
    aiLook: 0.07,
    lane: 0.0055,
    // (1.2 until b113: they swerved so hard that a new player ended 2.7 s behind the winner; 0.5: 2.2 s)
    aiHold: 0.5,
    // the lights (share of normal): while the ghosts are out; for a player who touched one, and for how many seconds; how fast
    // they change (a second)
    dip: 0.72,
    dark: 0.22,
    darkT: 2.6,
    ease: 5,
    // the drawing: ghost height, how high it floats, how far it bobs, colours of body and glow, glow strength and size
    h: 0.0135,
    lift: 0.0022,
    bob: 0.0012,
    colour: '#eef0ff',
    glow: '#9fb4ff',
    glowOp: 0.5,
    glowR: 0.012,
    // loudness of the ghosts rising and of the "boo"
    wooo: 0.4,
    boo: 0.5,
    text: 'Ghosts! Take the free side',
    caught: 'Boo! Who turned off the lights?',
    blown: 'Blew right through!',
  },
  // b108 the ice palace: sheets of bare ice over the road, always there. Tyres slide on, the way the kart was going; the ice is
  // a little faster, and holding GRIP bites
  ice: {
    on: true,
    globe: 'ice',
    // where each sheet starts on the road (x, z), its length along it, and the ramp at both ends (world units)
    at: [[0.122, 0.149], [0.108, -0.086]],
    len: 0.095,
    ramp: 0.01,
    // share of the usual tyre hold left on the ice, and with GRIP held
    hold: 0.17,
    holdGrip: 1,
    // extra top speed on the ice (share), lost while GRIP is held
    fast: 0.1,
    // rivals: they hold GRIP once they slide this fast (share of top speed); on snow it is aiGripSlide
    aiSlide: 0.22,
    // the drawing: height over the road, columns across, colours of the ice, its cracks and its rim of snow, share of cells that
    // glint
    lift: 0.0006,
    cols: 25,
    colour: '#9fe9ff',
    deep: '#28a8ee',
    crack: '#ffffff',
    rim: '#ffffff',
    rough: 0.08,
    // blue ice spikes along both edges, so a sheet shows from afar: distance between them, height, half width, distance outside
    // the road's edge
    spike: { every: 0.016, h: 0.011, w: 0.0016, out: 0.0032, colour: '#e4fbff' },
    // the slide: heard and felt from this sideways speed (share of top speed); loudness
    slideFrom: 0.2,
    scrape: 0.4,
    // the pill the first time a sheet comes up: how far ahead (world units)
    tellAhead: 0.07,
    text: 'Bare ice! Hold GRIP to keep your line',
  },
  // b109 the toy workshop: stretches of road made of two conveyor belts side by side, one running forward, one backward; every few
  // seconds they swap, after their lamps have blinked and the belts have slowed down
  belts: {
    on: true,
    globe: 'workshop',
    // where each stretch starts on the road (x, z), its length along it (world units)
    at: [[-0.2, -0.052], [-0.114, 0.155]],
    len: 0.088,
    // seconds: running one way, the warning before they swap, getting up to speed again
    run: 4.4,
    tell: 1.3,
    start: 0.35,
    // belt speed as a share of a kart's top speed: with you, against you. BOOST beats the belt against you
    fwd: 0.32,
    back: 0.26,
    // strip in the middle of the road that belongs to neither belt (half width)
    seam: 0.0006,
    // drivers: how far before a stretch they pick the belt, how far from the middle they drive there, how hard they hold that line
    aiLook: 0.07,
    lane: 0.0055,
    aiHold: 0.8,
    // share of swaps a rival misreads (it stays on its old belt that time)
    aiMiss: 0.35,
    // the drawing: height over the road, belt colour, arrow length along the belt, arrow colours with you and against you
    lift: 0.0007,
    dark: '#34343f',
    arrow: 0.013,
    go: '#5dff6a',
    stop: '#ff4a3a',
    // rails along both edges and the seam: height, half width, colour
    rail: { h: 0.0011, w: 0.0005, colour: '#a9a9b8' },
    // lamps on posts beside each belt at its start: height, lamp size, distance outside the road's edge, blinks a second in the
    // warning, stripes of the post
    lamp: { h: 0.017, r: 0.0026, out: 0.0036, rate: 5, a: '#f4f4f4', b: '#d23a44' },
    // loudness of the swap (a clunk and the motor starting)
    clunk: 0.45,
    // the pill the first time a stretch comes up: how far ahead (world units)
    tellAhead: 0.08,
    text: 'Conveyor belts! Take the green one',
  },
  // b110 Valentine: puddles of melted chocolate, each on one half of the road; while nobody is near they sink and well up in a new
  // pattern
  puddles: {
    on: true,
    globe: 'valentine',
    // seconds: first time after GO, welling up, sinking, least time a pattern stays
    first: 7,
    rise: 0.9,
    sink: 0.6,
    stay: 6,
    // a new pattern only when no kart is this far before the first or between them (world units): nobody is ever surprised
    clear: 0.16,
    // where they lie on the road, in driving order (x, z); how far from the middle; size
    // (four, 40 mm apart, each nearly half the road, until b117: owner 2026-12-24 19:44 "block the road too much")
    at: [[0, -0.068], [0, -0.146]],
    side: 0.0066,
    r: 0.0036,
    // in the chocolate: share of top speed, and how long it still sticks after leaving. BOOST splashes through
    slow: 0.58,
    stick: 0.35,
    // drivers: how far before a puddle they pick the free half, how far from the middle they drive there, how hard they hold that
    // line, share of puddles a rival misjudges
    aiLook: 0.06,
    lane: 0.0052,
    aiHold: 1.1,
    aiMiss: 0.12,
    // the drawing: height of the blob, colours, the heart on a stick that marks each one (height, size, colour), bubbles each
    h: 0.0011,
    colour: '#5a2a16',
    light: '#8d4a2a',
    // b117: it stands outside the road's edge (out), no longer in the lane, and is smaller (h 0.0125, r 0.0031 before)
    heart: { out: 0.0035, h: 0.0095, r: 0.0023, colour: '#ff4f7d', stick: '#fff3e6' },
    bubbles: 5,
    // chocolate on the screen after a splash: seconds, strength
    splatT: 1.6,
    splat: 0.85,
    // loudness
    squelch: 0.5,
    tellAhead: 0.1,
    text: 'Chocolate puddles! Steer round',
  },
  // b110 Easter: giant painted eggs come rolling down the road toward the karts, one on each side
  eggs: {
    on: true,
    globe: 'easter',
    // seconds: first time after GO, least rest between runs, wobbling at the top before the first sets off, how much later the
    // next one does; least rest after a Globe Shake
    first: 8,
    wait: 5,
    tell: 1.2,
    later: 0.8,
    afterShake: 4,
    // where they start (x, z), how far they roll back along the road, how fast (world units a second), how many
    // ([-0.052, 0.191] until b118: it met the karts in a bend that carried them wide, into it: 28% of a 0.5 s driver's eggs hit)
    from: [-0.1, 0.166],
    roll: 0.17,
    // (0.034 until b118: at a 0.3 s reaction a third of the eggs still hit)
    speed: 0.02,
    // (two, 27 mm apart, one on each side, until b117: owner 2026-12-24 19:44 "the egg stop too much")
    n: 1,
    // they set off when the player is this far before their start (world units, from and to)
    near: [0.13, 0.19],
    // how far from the middle of the road they roll, and how far they sway
    side: 0.008,
    sway: 0.0006,
    // touching one: distance along and across the road between egg and kart
    along: 0.006,
    touch: 0.005,
    // a bumped kart: share of top speed, for so many seconds, push to the side (share of top speed). BOOST smashes the egg
    // (0.7 for 0.8 s and a push of 0.7 until b117: it threw the kart off the road)
    slow: 0.86,
    slowT: 0.5,
    push: 0.3,
    // drivers: how far before an egg they pick the free half, how far from the middle they drive there, how hard they hold that line
    // b117: share of times a rival misjudges it and is bumped
    aiMiss: 0.15,
    aiLook: 0.1,
    lane: 0.0055,
    aiHold: 1.1,
    // the drawing: thickness (half), length against thickness, colours (shell, band, dots) per egg, bits of shell when smashed
    r: 0.0052,
    long: 1.16,
    colours: [['#ff8fc0', '#fff27a', '#8fd4ff'], ['#8fd4ff', '#ff8fc0', '#fff6e0']],
    bits: 22,
    bitT: 0.7,
    // loudness of the rumble, the bump and the crack
    rumble: 0.45,
    crack: 0.55,
    text: 'Giant eggs! Dodge them or smash them with BOOST',
    caught: 'Egg bump!',
    blown: 'CRACK! Smashed it!',
  },
};
export const BORDER = {
  // on/off (off: the painted line and gate bar come back)
  on: true,
  // distance of each border from the route's centre line: the gate's lane edge (laneW 0.065 u x 0.222 / 2 = 0.0072)
  // b95 (owner 2026-12-24 00:21 "road need to widen"): 0.0075 -> 0.011, 15 mm -> 22 mm wide, three karts abreast with room.
  // Measured first: 96-100% of the wider road is clear of props on all 16 routes, no overlaps but 4 samples on lny B
  side: 0.011,
  // spacing of border props along the route
  step: 0.006,
  // lift off the surface
  lift: 0.0002,
  // no edge props this close to a gate along the route (the gate's lanterns stand there)
  gateClear: 0.006,
  // the next gate's lantern pair glows in this colour
  nextGlow: '#9dffb0',
  // picket fence run: height, rail and picket thickness, pickets per run, colour (green paint reads on white snow)
  fence: { h: 0.0014, rail: 0.00025, picket: 0.0004, pickets: 3, colour: '#2e7d4f' },
  // candy cane: height, stem radius, hook radius, stripe band height, colours
  cane: { h: 0.0024, r: 0.00022, hookR: 0.0005, band: 0.0004, red: '#d32f2f', white: '#fbf7f0' },
  // gate lantern on a post: post height and thickness, lamp size, extra distance out from the border, colours
  lantern: { h: 0.0036, post: 0.0004, lamp: 0.0011, out: 0.0008, postColour: '#2b2b2b', lampColour: '#ffd27a' },
  // per globe: edge props repeated along each side, and the gate prop (one pair per gate)
  // b67 props for the other seven globes (world units; the kart is about 0.0046 wide, the cane 0.0024 tall) [team start]
  props: { block: 0.0012, crystal: { r: 0.00075, tall: 1.8 }, popper: { r: 0.0006, h: 0.0018 }, coin: { r: 0.0008, t: 0.00025 },
    paperlantern: { r: 0.0007, cap: 0.00022, gold: '#f2c14e' }, heart: { r: 0.00045 }, egg: { r: 0.00065, tall: 1.35 }, pumpkin: { r: 0.0008, stem: '#3b6b2a' } },
  sets: { village: { edge: ['fence', 'fence', 'cane'], gate: 'lantern' },
    // b67 (owner 2026-12-14 02:45: props line every track, no painted lines): one festival set per globe
    workshop: { edge: ['block:#e53935', 'block:#1e88e5', 'block:#fdd835', 'block:#43a047'], gate: 'lantern' },
    ice: { edge: ['crystal:#bfe6ff', 'crystal:#e8f6ff', 'crystal:#8fcff5'], gate: 'lantern:#cfefff' },
    nye: { edge: ['popper:#ffd54f', 'popper:#ab47bc', 'coin:#ffd54f'], gate: 'lantern:#fff2a8' },
    lny: { edge: ['paperlantern:#e53935', 'coin:#ffc94d'], gate: 'lantern:#ff5a4d' },
    valentine: { edge: ['heart:#e91e63', 'heart:#ffb3cf'], gate: 'lantern:#ff9ccc' },
    easter: { edge: ['egg:#ffd54f', 'egg:#81d4fa', 'egg:#f48fb1', 'egg:#aed581'], gate: 'lantern:#fff3b0' },
    halloween: { edge: ['pumpkin:#ff8a1e', 'pumpkin:#ff8a1e', 'pumpkin:#ffa94d'], gate: 'lantern:#ff9d3c' } },
};

export const RACE_DRIVERS = {
  santa: { weight: 1.4, accel: 0.92, shove: 1.5 },
  elf: { weight: 1.0, accel: 1.0 },
  frost: { weight: 1.0, accel: 1.0 },
  time: { weight: 1.4, accel: 0.92 },
  lion: { weight: 1.0, accel: 1.0 },
  cupid: { weight: 0.75, accel: 1.1 },
  bunny: { weight: 0.75, accel: 1.1, turn: 1.08 },
  jack: { weight: 1.4, accel: 0.92 },
};
// class: top speed and turning multiples (RACE_CLASSES)
export const RACE_VEHICLES = {
  sleigh: { cls: 'fast' },
  tincar: { cls: 'nimble' },
  skate: { cls: 'balanced' },
  rocket: { cls: 'fast' },
  dragon: { cls: 'fast' },
  choco: { cls: 'balanced' },
  egg: { cls: 'nimble' },
  cauldron: { cls: 'balanced' },
};
// b101: gaps halved (top 1.04 / 0.97, turn 0.88 / 1.12 before): on the wider b95 road weak turning costs little, so a new
// player in a slow car made top 4 in 7-21% of Halloween races against 57-71% in a fast one
export const RACE_CLASSES = { fast: { top: 1.02, turn: 0.92 }, balanced: { top: 1.0, turn: 1.0 }, nimble: { top: 0.99, turn: 1.08 } };

// b67 (owner 2026-12-14 01:51: more lines so they don't repeat, name who and where, the moments the race has now, kid
// suitable, outdated lines out): the Kid's race lines, one list per moment, voiced as assets/voice/<key>_<n>.mp3 (n from 1).
// Lines first in a list are his own Google AI Studio clips where he made one; the rest are cloned from his clips
// (tools/voice). Every line: 8 words or fewer, simple words, roasts aim at the toys' driving, never at bodies, looks or the
// player (claude/TONE.md); tests/config_check.mjs fails a banned word. Which moment plays: race.js CALL_OF and PRIO.
// b67: moments that come often are called only every Nth time (3 races at fast speed: tilt was called 26 times, BOOST 9)
// b69 (owner 2026-12-14 09:42 "after race end should have a race end banner, while rider continue to lap"): the finish
// banner. The race keeps running behind it (every kart laps on); the results card comes after it.
export const FINISH = {
  // banner on (false = the old way: results when every kart is home or after resultsMaxT)
  on: true,
  // seconds the banner stays at least, before a tap or every kart being home brings the results
  minT: 3.5,
  // seconds after which the results come even if karts are still out
  maxT: 12,
  // seconds after the banner appears before a tap or key can skip to the results (a steering press must not skip it)
  tapGuard: 0.8,
  // seconds after the last kart is home before the results, when the banner has had its minT
  allHomeHold: 1.5,
  // seconds the results waited for when the banner is off (the old 15 s)
  resultsMaxT: 15,
  // the next globe's song and start line are downloaded during the banner (the next race page then has them cached)
  // (read as a stream, never as one whole-file buffer: whole-file reads cost a GC frame, b66b)
  prefetchNext: true,
};
// b71 (owner 2026-12-14 14:11 "opening the candy shop for driving through, with a fading wall"): the shell of a drive-through
// building (tools/interiors.py fade(): walls, roof, trims, sign) fades while the camera or the player's kart is in it
export const SHOP_FADE = {
  // fade on (false: the shell stays solid; the road still runs through it)
  on: true,
  // per globe: the shell's footprint in race units (x and z, from interiors.py open_shop: centre (0, -0.1), 0.12 x 0.07) and its top
  shops: { valentine: { x: [-0.062, 0.062], z: [-0.137, -0.063], top: 0.14 } },
  // the fade starts when the kart is this close to the footprint (race units), so the walls are faded as it enters
  near: 0.012,
  // opacity of the shell while faded (0 = gone, 1 = solid)
  alpha: 0.18,
  // seconds for a full fade out or back in
  time: 0.25,
};
// b69: every finish and results string the player sees (tests/config_check.mjs checks the keys are used and exist)
export const RACE_TEXT = {
  // b75d: shown above the loading film while the race waits for it (keyboard, touch)
  filmSkipKey: 'Press Enter to skip',
  filmSkipTap: 'Tap to skip',
  // b75e: over the player's kart at the start
  you: 'YOU',
  finish: 'FINISH!',
  // {p} is the place: 1st, 2nd ...
  // the Kid already says "Top of the tree" when you win, so the banner does not repeat it
  placeWin: 'You came 1st!',
  place: 'You came {p}!',
  // {n} globe number, {m} globes in the cup
  globeOf: 'Globe {n} of {m}',
  tapResults: 'Tap for results',
  keyResults: 'Press Enter for results',
  resWin: 'You win! Top of the tree!',
  resPlace: 'You finished {p}',
  // b76 result board: the round line, the player's row, the cup button and the cup board
  resRound: 'Race {n} of {m}',
  resYou: '(you)',
  cupBtn: 'Cup standings',
  cupHead: 'Cup final',
  cupWin: 'You win the cup!',
  cupPlace: 'Cup: you came {p}',
  cupPoints: 'Points',
  nextGlobe: 'Next globe ({n} of {m})',
};
export const CALL_EVERY = { tilt: 3, boost: 2 };
export const RACE_CALLS = {
  // WHERE: the start line names the globe
  start_village: ['Christmas village! Engines on, my toys!'],
  start_workshop: ['Toy workshop! Back to work, racers!'],
  start_ice: ['Ice palace! Slippy socks on!'],
  start_nye: ['New Year globe! Ten, nine... just GO!'],
  start_lny: ['Lantern street! Red and gold, GO!'],
  start_valentine: ['Candy hearts! Race you to the sweets!'],
  start_easter: ['Egg hills! Hop to it, racers!'],
  start_halloween: ['Spooky globe! Ooooh... GO!'],
  overtake: ['Ooh, sneaky pass!', 'Zoom! Up you go!', 'Bye-bye, slowpoke!', 'Excuse me! Coming through!'],
  // WHO: the player just passed this rider
  passed_santa: ['Sorry Santa! Too slow for presents!'],
  passed_elf: ['Bye, little elf! Back to work!'],
  passed_frost: ['Jack Frost, you got cold feet!'],
  passed_time: ['Father Time is running late!'],
  passed_lion: ['The lion dancer lost the beat!'],
  passed_cupid: ['Cupid missed! Ha ha!'],
  passed_bunny: ['Hopped right over the bunny!'],
  passed_jack: ['Bye, pumpkin! Roll on home!'],
  overtaken: ['Nooo, they got you!', 'Hey! Get back up there!', 'Rude! Totally rude!', "Don't let them win!"],
  // WHO: this rider just passed the player
  passedBy_santa: ['Santa sneaked past! Naughty list!'],
  passedBy_elf: ['The elf zoomed right past you!'],
  passedBy_frost: ['Jack Frost froze you out!'],
  passedBy_time: ['Father Time passed you! No fair!'],
  passedBy_lion: ['The lion danced right past you!'],
  passedBy_cupid: ['Cupid shot past! Ouch!'],
  passedBy_bunny: ['The bunny hopped right over you!'],
  passedBy_jack: ['Pumpkin got you! Spooky!'],
  fall: ['Oopsie! I got you!', 'Off you pop... back on!', 'You fell off my globe! Mom!', 'Whoops! Butter wheels!'],
  missGate: ['You missed the gate! Back you go!', 'Wrong way, silly! I fix it.', 'Nope! Do that gate again!', 'Gates are for driving THROUGH!'],
  shake: ['SHAKE SHAKE SHAAAKE!', 'Hold on to your hats!', 'Snow storm! Everybody up!', 'Upside down time!'],
  tilt: ['Tilty time!', 'Hold on, I am tipping!', 'Whoa! Hold on tight!', 'Downhill is the fast way!'],
  knock: ['Bonk! Oops, that was me!', 'Wobble wobble! Stay on!', 'Sorry! My elbow did that.', 'Whoa! Bumpy globe!'],
  slingshot: ['SLINGSHOT! Bye-bye!', 'Boing! Look at it go!', 'Zoooom! Fastest toy ever!', 'Hold, hold... and GO!', 'Wheee! Like a rubber band!'],
  boost: ['Boost! Zippy zip!', 'Turbo button! Nice!', 'Vroom vroom, extra vroom!', 'Blue bar, go go go!'],
  ride: ['Wheee! Look at it fly!', 'Snow ride! Catch the flakes!', 'Flying on snow! So cool!', 'Up, up and away!'],
  lastLap: ['Last lap! Go go go!', 'Final lap, my toys!', "Last lap! Don't mess it up!"],
  comeback: ['What a comeback!', 'From the back to the front!', 'Zero to hero! Wow!'],
  win: ['WINNER! Top of the tree!', 'You did it, champ!', 'Gold for my best toy!', 'Crowd goes wild! I am the crowd!'],
  lose: ['Next time, little racer!', 'Still my favourite toy.', "It's okay. You still get a hug."],
};

// b91 (owner 2026-12-23 21:56 "all 4 they work best together"): the Kid's eyes and shake as play. Rules in kid_play.js.
// Replaces the random shake chance of 2026-12-10 (DOME.shakeChance is used only with earn off). race.html?kidplay=0 = all off.
export const KID_PLAY = {
  // on/off for the whole block
  on: true,
  // 1 read the eyes: press GRIP while the eyes turn, hold it until the globe tips
  brace: {
    // on/off
    on: true,
    // seconds the eyes turn before the mittens show (the time to react; 0.6 before b91)
    eyesLead: 1.0,
    // head start on the slingshot, share of a full wind
    wind: 0.4,
    // chance that a glance is a bluff (never two in a row), and how many real tilts come before the first one
    bluff: 0.25,
    firstReal: 2,
    // seconds from a bluff to the next glance
    bluffWait: 2.5,
    // bots: seconds of thinking on top of their reaction time (x 0.5 to 1.5)
    botThink: 0.25,
  },
  // 2 show off: the watched stretch of road and what each move there adds to the shake meter (1 = full)
  show: {
    // on/off
    on: true,
    // half the length of the stretch, and how far ahead of the chosen toy it starts (world units along the road)
    half: 0.2,
    ahead: 0.08,
    // meter for a slingshot, a ring ride, a BOOST and a pass on the stretch; a perfect brace counts anywhere
    sling: 0.18,
    ride: 0.15,
    boost: 0.06,
    pass: 0.04,
    brace: 0.08,
    // least seconds between two passes that count
    passGap: 1.5,
  },
  // 3 earn the shake: a full meter makes the Kid shake (at most DOME.shakeMax a race; if nobody earns one, one on the last lap)
  // from: no shake before this race time (s), so everyone meets each ring once first (b95: shakes at 20-32 s took a new
  // player's first snow ride on Halloween past 45 s); a full meter waits
  earn: { on: true, from: 36 },
  // 4 ride the shake: taps of GRIP on the beat while on the ceiling
  ride: {
    // on/off
    on: true,
    // beats in a shake, seconds from lift-off to the first one, seconds between beats, and how far off a tap may be
    beats: 4,
    // b97: 1.2 -> 2.2: the first beat comes once everyone is on the ceiling
    first: 2.2,
    gap: 1.0,
    window: 0.2,
    // landing: share of beats for a boost, its speed (x top) and seconds at a full score
    good: 0.5,
    top: 1.3,
    hold: 1.4,
    // the kart that earned the shake lands at least this well
    earner: 0.5,
    // no beat hit: speed share and seconds of the slow landing
    daze: 0.85,
    dazeTime: 1.0,
  },
  // drawing: the glow on the watched road (colour, strength, slow pulses a second, height over the road), and seconds a
  // message stays up
  // b120 (owner 2026-12-26 11:30, review: the strip hid each globe's road colour for half a race): solid gold on the edges only; the middle keeps this
  // share of it, and the running arrows add this much
  look: { colour: '#ffc21a', opacity: 0.8, middle: 0.1, arrows: 0.22, pulse: 0.8, lift: 0.0009, toast: 1.3 },
  // texts on the pill under the top bar: [keyboard, touch] where the button is named
  text: {
    watch: 'The Kid is watching: show off!',
    brace: 'PERFECT BRACE!',
    stunt: ['', 'Slingshot! Kid loves it', 'Snow ride! Kid loves it', 'Boost! Kid loves it', 'Nice pass! Kid loves it', 'PERFECT BRACE!'],
    earned: 'YOU made the Kid shake it!',
    beat: ['Tap GRIP on the beat!', 'Tap GRIP on the beat!'],
    hit: ['', 'On the beat! 1', 'On the beat! 2', 'On the beat! 3', 'On the beat! 4'],
    miss: 'Off the beat!',
    landGood: 'SUPER LANDING!',
    landBad: 'Bumpy landing!',
  },
};

// b92 (owner 2026-12-20 21:24 "more sparkle ... lights, emissive"): halos on lit parts and glints on the snow (sparkle.js).
// No real lights are added. race.html?sparkle=0 = all off.
export const SPARKLE = {
  // on/off for the whole block
  on: true,
  // halo: a soft glow round each lit window, bulb and sign of the globe
  halo: {
    // on/off
    on: true,
    // most halos in a globe (the largest lit parts first), and lit corners closer than this count as one part (world units)
    max: 90,
    merge: 0.0012,
    // glow radius = the part's radius (kept between sizeMin and sizeMax) times spread; largest size on screen in pixels
    sizeMin: 0.0022,
    sizeMax: 0.012,
    spread: 2.6,
    pxMax: 150,
    // strength, how much of it twinkles, and twinkles a second
    opacity: 0.5,
    twinkle: 0.45,
    rate: 0.5,
  },
  // glint: small four-point stars that flash on the snow banks beside the road
  glint: {
    // on/off
    on: true,
    // stars per layout, how far from the road edge they lie, their size (world units), largest size in pixels
    count: 420,
    reach: 0.014,
    size: 0.0011,
    pxMax: 26,
    // strength, flashes a second, and the share of the cycle spent dark (-1 never dark, 0.9 brief flashes)
    opacity: 0.9,
    rate: 0.45,
    dark: 0.55,
  },
};

// b93 (owner 2026-12-13 11:25 "one perk per rider and per vehicle that works with what the race has now"; 2026-12-20 00:46 F4
// perks instead of items): one perk each, on top of weight, acceleration and class. Values checked by tests/perk_report.mjs.
export const PERKS = {
  // on/off for all perks (race.html?perks=0 = off)
  on: true,
  rider: {
    // Santa: share of the speed lost in a bump that he keeps
    santa: { bumpKeep: 0.6 },
    // Elf: GRIP winds the slingshot this much faster
    elf: { windRate: 1.25 },
    // Jack Frost: each snowflake on a ring ride fills the BOOST bar this many times over
    frost: { flakeMul: 2 },
    // Father Time: top speed on the last lap
    time: { lastTop: 1.03 },
    // Lion Dancer: seconds of BOOST added by each gate passed while boosting
    lion: { gateBoost: 0.4 },
    // Cupid: beats given free in every Globe Shake
    cupid: { freeBeats: 1 },
    // Easter Bunny: blue rings catch her from this much further away
    bunny: { ringR: 1.3 },
    // Jack-o'-Lantern: how hard his bumps shove others (weight in a hit, x)
    jack: { hitMul: 1.6 },
  },
  vehicle: {
    // Sleigh: share of the deep-snow slow-down it feels
    sleigh: { snowFeel: 0.4 },
    // Wind-up car: seconds added to a full slingshot
    tincar: { slingMore: 0.4 },
    // Ice skate: speed share while GRIP is held (others DOME.gripTop 0.75)
    skate: { gripTop: 0.87 },
    // Rocket: BOOST speed cap (x), and how fast its bar fills (x)
    rocket: { boostMul: 1.08, fill: 0.8 },
    // Dragon: ring rides fly this much faster
    dragon: { rideMul: 1.15 },
    // Chocolate kart: a full BOOST bar at the start and at each new lap (share of the bar)
    choco: { lapFill: 1 },
    // Egg: bounces off a bump with a burst of speed: seconds, and speed (x)
    egg: { bounce: 0.6, bounceTop: 1.08 },
    // Cauldron: share of the Kid's tilt knock it feels (holding the glass better was tried first: it cost 0.87 places)
    cauldron: { knockFeel: 0.3 },
  },
};

// b94 (owner 2026-12-24 00:22 "the kid does not read as outside globe"): what makes the glass and the globe's edge visible in
// front of him (kid_glass.js). The rim is part of the globe all race long (an extra rim that came and went with the Kid was
// turned down on 2026-12-12). race.html?kidglass=0 = the old plain glass.
// b120 the Kid's things on the table outside the glass (room_art.js). at: direction from the globe's middle (degrees), far: distance,
// sizes in world units (the globe's radius is 0.28)
export const ROOM_THINGS = {
  // on/off, height of the table's top, how matt they are
  on: true,
  table: -0.14,
  rough: 0.45,
  // while the Kid is in, a thing within reach of his head (cosine between its way and his) is pushed this much further out, at this rate (per
  // second), so nothing ever stands before his face
  push: 0.75,
  pushFrom: 0.05,
  pushRate: 7,
  list: [
    { make: 'mug', at: 40, far: 0.66, turn: 2.2, r: 0.17, h: 0.42, cup: '#f4ead6', band: '#c8323c', dot: '#ffffff', cocoa: '#5a3320', mallow: '#fff6e8' },
    { make: 'jar', at: 165, far: 0.68, r: 0.12, h: 0.3, len: 0.52, pr: 0.022, cup: '#2f7fb8', trim: '#f2c14e', wood: '#e8c08a', pencils: ['#e2574c', '#f2b632', '#4fa86a', '#7a5fc0', '#ef8a3c', '#3f9fd6'] },
    { make: 'books', at: 285, far: 0.72, turn: 0.35, page: '#f6ecd4', gold: '#e8bd55', list: [[0.46, 0.34, 0.1, '#7a3148', 0], [0.42, 0.32, 0.08, '#2f6b5a', 0.16], [0.38, 0.3, 0.11, '#c9772e', -0.12], [0.32, 0.26, 0.07, '#35508f', 0.22]] },
    { make: 'bauble', at: 100, far: 0.62, turn: 0.8, r: 0.17, glass: '#2c8c78', band: '#f3ead8', gold: '#e8bd55' },
    { make: 'gift', at: 228, far: 0.68, turn: 0.5, w: 0.34, h: 0.36, d: 0.34, paper: '#3a63b8', ribbon: '#f3c34b' },
  ],
};
// b120 the dive (review "start each race outside the globe and dive in"): the camera starts outside, sees the whole globe on the table and is at the
// grid view before "2". on/off, seconds, distance from the globe's middle, how much from above (0-1), extra height half way
export const DIVE = { on: true, time: 1.45, far: 0.78, above: 0.52, arc: 0.1 };
// b120 soft shadows where props stand on the floor (review "props seem to float"): on/off, darkness, how far they spread (grid cells of 2 mm),
// how low a prop must reach to cast one (world units over the floor)
export const PROP_SHADE = { on: true, dark: 0.42, spread: 5, low: 0.006, span: 0.46 };
export const KID_GLASS = {
  // on/off
  on: true,
  // haze on everything beyond the glass (0-1), between tells and while he is in, and its colour
  haze: { rest: 0.05, kid: 0.2, colour: '#cfe0f2' },
  // slanted glare on the glass, between tells and while he is in
  glare: { rest: 0.04, kid: 0.34 },
  // brighter where the glass is seen edge-on (b120: 0.3 -> 0.5)
  edge: 0.5,
  // b120 the foot of the dome: how bright, how high it reaches (radians); the mirrored windows: brightness, first one's direction (three, a
  // third of a turn apart), height of the middle, half width and half height (radians)
  foot: { bright: 0.34, high: 0.16 },
  window: { bright: 0.2, at: 0.6, high: 0.62, w: 0.2, h: 0.24 },
  // his breath on the glass: strength, size (radians), how far below the middle, breaths a second
  breath: { opacity: 0.55, size: 0.42, drop: 0.42, rate: 0.45 },
  // the globe's rim outside the foot of the glass: height over the floor, width, gap to the glass (units), colour where the
  // globe's base colour would vanish against its floor (others use the base colour), own light so it reads in dark globes
  rim: { height: 0.013, width: 0.014, gap: 0.0025, colours: { nye: '#d2a64a' }, glow: 0.25 },
};

// b97: the glowing track on the dome during a Globe Shake (ceil_road.js), and the words on the pill in the ride
export const CEIL_ROAD = {
  // a row of points every this far, and how far the strip floats off the glass (world units)
  every: 0.006,
  off: 0.0009,
  // how solid the road is between its edges; how much lighter than the floor road; edge, arrow colour
  opacity: 0.72,
  lift: 0.35,
  edge: '#ffd23f',
  // arrows: distance between them (world units) and how many pass a spot a second; seconds to fade in and out
  arrowGap: 0.03,
  arrowRate: 1.2,
  fade: 0.6,
  // words in the top slot: flying up, on the ceiling, coming down
  text: ['', 'UP WE GO!', 'HERE WE COME!'],
  ceiling: 'UPSIDE DOWN!',
};
