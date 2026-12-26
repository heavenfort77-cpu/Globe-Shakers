// Globe Shakers GP: select scene CONFIG. Every tunable value lives here.
// Numbers marked [start] are first guesses to tune by hand.
export const CONFIG = {
  // quality tier: 'medium' is the default (owner rule 31); 'low' for phones that measure slow
  tier: 'medium',
  // b66 (owner 2026-12-14 "merge all together"): the approved riders and vehicles in the select scene
  // model metres to select-scene units: standing riders about 0.27 tall; vehicles (and the rider seated in one) 0.15,
  // so the sleigh is about 0.3 long and the row of eight does not overlap at rowGap [start]
  art: { riderScale: 0.19, scale: 0.15,
    // vehicles turned toward the camera (radians)
    turn: 0.5,
    // height above the vehicle where the rider's hop ends before he is swapped for his seated pose
    hopSeat: 0.03 },
  // b74 (owner 2026-12-15 05:27 "base on these, place a difficulty label on each globe during choosing"): the label beside the
  // globe's name on the select screen comes from the track gate's measured difficulty index (tests/track_check.py DI: time lost
  // to bends, narrowness, grip, rails, hazard). measured = the gate's numbers (b72 run on 9e9a76b); the gate fails when they go
  // stale. Easter's is from its old glass road: its label changes when the hills go in.
  difficulty: {
    measured: { village: 16.7, workshop: 19.6, easter: 24.4, lny: 25.6, valentine: 42.1, nye: 33.4, halloween: 34.7, ice: 48.6 },
    // tier = first entry whose upper bound the DI is under: [upper bound, label key in TEXT.diffTiers, colour]
    tiers: [[22, 0, '#5fbf6a'], [40, 1, '#e8b23a'], [Infinity, 2, '#e0564a']],
  },
  // b66 flow: V logo, title, select, the Kid's play line, race (seconds unless marked)
  flow: {
    // logo: draw-in, stitches, shine, hold, fade
    logoDraw: 0.7, logoStitch: 0.45, logoShine: 0.5, logoHold: 0.7, logoFade: 0.35,
    // title song volume (0-1), and its share while the Kid speaks
    musicVol: 0.55, duck: 0.35,
    // the Kid's voice volume (0-1)
    voiceVol: 1.0,
    // pause after his last line ("RACE TIME!") before the race page opens
    afterLine: 0.35,
    // longest wait for that line once the kart is in the globe (a failed clip never blocks the race)
    lineMax: 6,
    // b66 (owner 01:28 "loading was slow"): files only the race needs, fetched quietly one by one while the player picks,
    // so the race page finds them in the browser's cache (the shelf, three.js and the kart art are already there)
    prefetch: ['race.html', 'race.js', 'race_config.js', 'cam_arm.js', 'room_art.js', 'see_through.js', 'ride_picks.js', 'dome_sim.js', 'dome_phys.js', 'race_map.js', 'route_border.js', 'kid3d.js',
      'vendor/addons/environments/RoomEnvironment.js', 'vendor/jolt/jolt-physics.wasm.js', 'vendor/jolt/jolt-physics.wasm.wasm',
      'assets/kid.json', 'assets/colliders.json', 'assets/camgrid.json', 'assets/tex/eye_kid.png', 'assets/tex/room.jpg'],
  },
  // pixel ratio cap on the medium tier (owner rule 31)
  maxPixelRatio: 1.25,
  // frame time (ms) that, held for stepDownFrames frames, drops the tier one step
  stepDownMs: 20,
  // frames above stepDownMs before stepping down
  stepDownFrames: 90,
  // largest frame step in seconds (owner rule 27)
  maxDt: 0.05,

  // snow globe radius in metres-like scene units; the approved mitten wraps a 2.8 glass, scaled to this
  globeR: 0.28,
  // base height of every snow globe
  baseH: 0.14,
  // base radius at the bottom and the top
  baseR: [0.31, 0.27],
  // how far the dome centre sits above the base top (dome is cut by the base)
  domeLift: 0.17,
  // glass opacity (plain stand-in, not the final glass)
  glassOpacity: 0.12,
  // glass edge (owner 2026-12-11 "do all 6"): the dome is clear in the middle and shows a bright rim at its edge
  // rim colour, brightness added at the edge, extra opacity at the edge, and how tight the rim is (higher = thinner)
  glassRim: { colour: '#FFFFFF', strength: 0.55, alpha: 0.45, power: 3.0 },

  // shelf plank heights (top = Winter Cup, bottom = World Festival Cup)
  shelfY: [0.98, 0.18],
  // x spacing between globes on a shelf
  shelfGap: 0.74,
  // depth of the shelf unit (globes stand at this z)
  shelfZ: -0.42,
  // the Kid picks this many globes before driver and vehicle (owner 2026-12-11)
  cupSize: 3,
  // where the picked globes are set down on the table, in race order; the first is where the kart goes in
  tableSpots: [[-0.62, 0, 0.12], [0, 0, 0.12], [0.62, 0, 0.12]],
  // the mitten works faster when it carries a picked globe to the table or back (time multiplier)
  toTableRate: 1.5,
  // after a pick the camera goes back up to the shelf in this many seconds
  camBackTime: 0.45,
  // each globe's own track floating above it (b118; the same oval on every globe before): largest width and depth, ribbon width, size of the
  // start arrow, height above the dome, tilt toward the camera (radians), points round the lap, colour when not picked and when picked
  trackPh: { w: 0.26, d: 0.17, band: 0.015, arrow: 0.017, lift: 0.02, tilt: 0.95, points: 110, colour: '#CFE0FF', picked: '#F2C14E' },
  // b118 the track card beside the globe: canvas size (px), empty rim, road and edge width, arrow size (shares of it), colours
  trackCard: { px: 300, pad: 0.13, road: 0.05, edge: 0.012, arrow: 0.055, colour: '#ffffff', rim: '#2a1710', floor: 'rgba(255,255,255,0.13)', start: '#F2C14E' },
  // the race-order number badge beside each picked globe's track: size, sideways offset, height above the dome
  badge: { size: 0.07, dx: -0.165, lift: 0.075 },
  // row of drivers or vehicles on the table (z), spacing in x
  rowZ: 0.62,
  rowGap: 0.29,
  // spot in front where the chosen driver waits
  driverSpot: [-0.2, 0, 1.02],
  // spot where the chosen vehicle is set down
  vehicleSpot: [0.12, 0, 1.02],

  // camera on one shelf at a time, so four globes show in detail (owner, 2026-12-11): [position, look-at] per shelf
  camRows: [[[0, 1.56, 1.86], [0, 1.29, -0.42]], [[0, 0.76, 1.86], [0, 0.49, -0.42]]],
  // how fast the camera moves between shelves (share of the gap closed per second)
  rowSpeed: 6,
  // a vertical swipe longer than this (px) switches shelf; shorter is a tap
  swipePx: 40,
  // table view [position, look-at]
  camTable: [[0, 1.05, 2.45], [0, 0.12, 0.5]],
  // vertical field of view in degrees
  fov: 42,
  // visible width (scene units) the shelf camera fits to on any screen, so one shelf of four fills it
  shelfViewWidth: 3.0,
  // closest the shelf camera may come on very wide screens (share of its set distance)
  minShelfFit: 0.55,
  // one globe at a time (owner 2026-12-11: "do as individual globe, we lose too much detail when stack"): the shelf camera
  // centres on the focused globe and fits this width and height around it; false goes back to the whole shelf of four
  single: true,
  // visible width and height (scene units) round the focused globe: globe plus its track above, room for the HUD below
  singleViewW: 0.72,
  singleViewH: 1.15,
  // move the aim up (+) or down (-) from the globe's centre (scene units): down lifts the globe clear of the bottom bar
  singleLift: -0.08,
  // the same on an upright screen, where the details card sits above the globe: aim higher so the globe sits lower, under the card
  singleLiftUpright: 0.07,
  // globe alone (owner 2026-12-11: "Globe alone, no shelf"): no shelf, garland or bulb halos; while choosing only the
  // focused globe shows on the warm backdrop (plus the one sliding away and the picked ones on the table)
  alone: true,
  // how fast the camera slides to the next globe (share of the gap closed per second)
  panSpeed: 7,
  // narrowest visible width the table camera keeps, for upright phones
  tableViewWidth: 2.9,

  // mitten size per kind of grab, as a share of a globe wrap; one Kid hand size for everything [start]
  handScale: { globe: 1.0, driver: 1.0, vehicle: 1.0 },
  // mitten turn [tilt forward, turn sideways] in radians: both mittens hold a globe from the sides;
  // one mitten comes over the front of a small toy (picked from a render grid, 2026-12-11) [start]
  handTurn: { globe: [0.6, 0], small: [0.5, -0.85] },
  // mitten offset from the item's grab point (x, up, toward the shelf), so it closes over a small toy [start]
  handOffset: { globe: [0, 0, 0], small: [0, 0.07, -0.05] },
  // where the mitten waits off screen, relative to the camera (right, down, forward)
  handHome: [1.25, -0.9, -0.6],

  // grab timeline in seconds [start]: reach, grip, carry, release, exit
  grab: { reach: 0.42, grip: 0.16, carry: 0.7, release: 0.14, exit: 0.36 },
  // carry arc height above the straight line
  carryArc: 0.32,
  // driver hop into the seat: rise, hover, snap (piece-snap style) [start]
  hop: { rise: 0.18, hover: 0.12, snap: 0.14 },
  // hop height above the seat
  hopH: 0.24,
  // swell on landing (share of size) and how long it rings out
  pop: 0.07,
  popTime: 0.2,
  // kart goes into the globe: carry, shrink through the glass, camera push
  enter: { carry: 0.6, shrink: 0.35, push: 0.8 },
  // how long a Back move takes (no mitten, quick slide home)
  backTime: 0.28,
  // focused item bob height and speed
  bobH: 0.03,
  bobHz: 1.6,
  // snow flakes in the focused globe
  flakes: 56,
  // flake fall speed
  flakeFall: 0.06,
  // falling flake size (scene units; soft round puffs)
  flakeSize: 0.018,
  // snow drifts as soft particles (owner 2026-12-11): puffs per drift at size 1, puff size, drift radius and height at size 1,
  // and the top and bottom whites (puffs low in a drift take the bluer white, so each heap reads as a mound)
  drift: { puffs: 70, size: 0.024, radius: 0.027, height: 0.02, tint: ['#FFFFFF', '#DCE6F8'] },

  // caption time on screen in seconds
  captionTime: 2.4,

  // stat bars [start]: per vehicle class (speed, turning, acceleration), out of 5
  classBars: { Fast: [5, 2, 3], Balanced: [4, 4, 3], Nimble: [3, 5, 4] },
  // driver weight moves acceleration by this many bars [start]
  weightAccel: { Heavy: -1, Medium: 0, Light: 1 },

  // light: hemisphere sky, ground, strength; key light colour, strength, direction
  // owner 2026-12-11 "detail look like blob": less fill and a stronger key so every piece shows a lit and a shaded side (was 1.55 and 2.5)
  hemi: ['#fff4e6', '#5a3a2a', 1.1],
  key: ['#ffe2c0', 3.2, [-1.2, 2.4, 2.0]],
  // room colours: wall, shelf wood, table
  room: { wall: '#6b4020', shelf: '#a9704e', table: '#7f4a34', fog: '#4a2c18' },
  // focus ring colour
  ring: '#fff3a0',

  // glowing lights like the reference's blurred room (owner 2026-12-11, look A on every device): soft additive sprites
  glow: {
    // sprites on the wall behind the shelf: how many, size range (scene units), where they may sit, colours (warm bokeh, a few cool)
    wallCount: 60, wallSize: 0.22, wallArea: [[-3.2, 0.15], [3.2, 2.6]], seed: 7,
    colours: ['#FFD08A', '#F2C14E', '#FF9A6A', '#FFE6B8', '#FFB070', '#A6C8FF', '#FF8FA6'],
    // how bright the wall sprites are (0..1)
    wallStrength: 0.55,
    // halo round each garland bulb: size and strength; bulb positions [x, y] (z is in front of the shelf crown)
    haloSize: 0.22, haloStrength: 0.8, haloZ: -0.12,
    bulbs: [[-1.087, 1.6], [0, 1.6], [1.087, 1.6], [-1.63, 1.76], [-0.543, 1.76], [0.543, 1.76], [1.63, 1.76]],
  },
  // desktop look B (owner 2026-12-11): the wall and its glows rendered small, blurred, and redrawn only when the camera moves;
  // phones keep look A (no blur). scale = blur layer size as a share of the screen; passes = blur rounds; spread = blur step in texels
  dof: { desktop: true, scale: 0.25, passes: 2, spread: 1.6 },

  // modelled props (game/tools/props.py, Forma). Colours measured from the approved reference GIF (2026-12-11, 256-colour, so rounded)
  props: {
    // z of the wall's front face (just behind the shelf's back panel)
    wallZ: -0.68,
    // one culling bound [centre, radius] covering the shelf and the table, for the instanced globe parts
    globeBound: [[0, 0.7, 0.2], 2.6],
    mats: {
      // globe base wood: the reference rim #633C2A
      wood: { color: '#633C2A', roughness: 0.45 },
      // festival band: white here, each globe's base colour is applied per instance
      festival: { color: '#ffffff', roughness: 0.3 },
      // gold line: the reference highlight is #FCE9B9; this is its lit base
      gold: { color: '#D9B26A', metalness: 0.8, roughness: 0.3 },
      // snow mound: felt snow ramp base
      snow: { color: '#F1F6FF', roughness: 0.85 },
      // baked interiors (owner 2026-12-11 "do all 6"): matte = snow, felt, wood, grass, walls; gloss = painted toys, ice, candy
      inMatte: { roughness: 0.85 },
      inGloss: { roughness: 0.3 },
      // glass: plain transparent standard material (no transmission: frame rate first)
      glass: { color: '#dff0ff', roughness: 0.05, metalness: 0.1, opacity: 0.12 },
      // shelf wood and its darker back panel
      shelf_wood: { color: '#633C2A', roughness: 0.5 },
      shelf_back: { color: '#3A1F2A', roughness: 0.8 },
      // garland beads: reference cream and amber
      bead_cream: { color: '#EBC7A5', roughness: 0.6 },
      bead_amber: { color: '#D89B6A', roughness: 0.6 },
      // bulbs glow with emissive colour instead of real lights (owner rule: 2-3 real lights)
      bulb: { color: '#FFE6B8', emissive: '#FFC878', emissiveIntensity: 1.4, roughness: 0.4 },
      // wall: reference wallpaper and panelling
      wallpaper: { color: '#BF7D48', roughness: 0.9 },
      wainscot: { color: '#975429', roughness: 0.7 },
      wood_trim: { color: '#633C2A', roughness: 0.5 },
      // window: the reference's cool glow, emissive
      window: { color: '#73728F', emissive: '#5A6FB0', emissiveIntensity: 0.9 },
    },
  },
};

// The eight snow globes (GDD section 7, owner 2026-12-11). base = base colour, floor = snow floor colour,
// flake = what swirls in a shake, props = plain stand-in landmark: [shape, colour, x, y, z, sx, sy, sz]
export const GLOBES = [
  { id: 'village', watch: 'Toy train', song: 'Sleigh, Sleigh, Overdrive', name: 'Christmas village', cup: 'Winter Cup', driver: 'santa', base: '#b8323c', floor: '#f1f6ff', flake: '#ffffff',
    // snow drifts [x, z, size] on the globe floor (soft particles)
    drifts: [[0.03, 0.07, 1.0], [-0.13, 0.13, 1.2], [0.13, 0.13, 0.9], [-0.06, 0.1, 0.7], [0.16, -0.0, 0.8], [-0.16, -0.02, 0.9]],
    props: [['cone', '#4fa374', -0.08, 0.1, -0.02, 0.07, 0.16, 0.07], ['box', '#d8935a', 0.08, 0.05, 0.03, 0.1, 0.08, 0.08], ['cone', '#a40d26', 0.08, 0.12, 0.03, 0.08, 0.06, 0.07]] },
  { id: 'workshop', watch: 'Conveyor belts', song: 'Elbows on the Wheel', name: 'Toy workshop', cup: 'Winter Cup', driver: 'elf', base: '#2f7a58', floor: '#e8d2b0', flake: '#f2c14e',
    drifts: [[-0.17, -0.06, 0.8], [0.17, -0.05, 0.9], [0.05, 0.16, 0.7]],
    props: [['box', '#a9704e', 0, 0.06, -0.04, 0.2, 0.1, 0.12], ['box', '#3a3a48', 0, 0.015, 0.08, 0.22, 0.03, 0.05], ['box', '#d23a44', -0.05, 0.04, 0.08, 0.04, 0.04, 0.04]] },
  { id: 'ice', watch: 'Bare ice', song: 'Above the Frostline', name: 'Ice palace', cup: 'Winter Cup', driver: 'frost', base: '#3e6fbf', floor: '#dff0ff', flake: '#bfe6ff',
    drifts: [[-0.08, 0.12, 1.0], [0.1, 0.16, 0.9], [-0.05, 0.07, 0.6], [0.06, 0.08, 0.7], [0.16, -0.1, 0.8]],
    props: [['cone', '#cfeaff', -0.07, 0.11, 0, 0.05, 0.2, 0.05], ['cone', '#9cccff', 0.03, 0.14, -0.04, 0.06, 0.26, 0.06], ['cone', '#cfeaff', 0.1, 0.09, 0.03, 0.04, 0.16, 0.04]] },
  { id: 'nye', watch: 'Crossroads and fireworks', song: 'Ticking at the Redline', name: "New Year's Eve", cup: 'Winter Cup', driver: 'time', base: '#2b2b4a', floor: '#3a3a5c', flake: '#f2d36b',
    props: [['box', '#c9b68a', 0, 0.1, -0.03, 0.08, 0.2, 0.08], ['cyl', '#fff3e6', 0, 0.17, 0.015, 0.06, 0.012, 0.06], ['box', '#e06fd0', 0.1, 0.01, 0.06, 0.06, 0.02, 0.06]] },
  { id: 'lny', watch: 'Dragon fire', song: '油门到底', name: 'Lunar New Year', cup: 'World Festival Cup', driver: 'lion', base: '#a40d26', floor: '#e8c99a', flake: '#ff3b30',
    props: [['sphere', '#e0302a', -0.07, 0.14, 0, 0.06, 0.05, 0.06], ['sphere', '#e0302a', 0.07, 0.14, 0, 0.06, 0.05, 0.06], ['box', '#7f4a34', 0, 0.06, -0.06, 0.22, 0.12, 0.05]] },
  { id: 'valentine', watch: 'Chocolate puddles', song: 'Candy Heart Drift', name: "Valentine's", cup: 'World Festival Cup', driver: 'cupid', base: '#e86c9a', floor: '#ffe0ea', flake: '#ff8fb5',
    props: [['sphere', '#e0305a', -0.035, 0.13, 0, 0.05, 0.05, 0.05], ['sphere', '#e0305a', 0.035, 0.13, 0, 0.05, 0.05, 0.05], ['cone', '#e0305a', 0, 0.07, 0, 0.075, -0.09, 0.05]] },
  { id: 'easter', watch: 'Rolling egg', song: 'Hop Hop Redline', name: 'Easter', cup: 'World Festival Cup', driver: 'bunny', base: '#9fd88a', floor: '#bfe8a0', flake: '#f6c6f0',
    props: [['sphere', '#f6d36b', -0.06, 0.06, 0, 0.045, 0.06, 0.045], ['sphere', '#a6c8ff', 0.05, 0.05, 0.03, 0.04, 0.05, 0.04], ['sphere', '#f2a9c6', 0.01, 0.05, -0.07, 0.04, 0.05, 0.04]] },
  { id: 'halloween', watch: 'Ghosts', song: 'Globe on Fire', name: 'Halloween', cup: 'World Festival Cup', driver: 'jack', base: '#3a2050', floor: '#4a4a3a', flake: '#ff8a1e',
    // low ground fog at the back only (owner 2026-12-11: the big front puffs read as blobs): soft particles in fog colours
    drifts: [[-0.15, 0.06, 0.9], [0.15, 0.08, 0.9], [-0.05, 0.13, 0.8]], driftTint: ['#9AA896', '#5E6A5C'],
    props: [['sphere', '#ff8a1e', 0.05, 0.05, 0.03, 0.07, 0.055, 0.07], ['box', '#5e5a6a', -0.07, 0.08, -0.04, 0.07, 0.16, 0.07], ['cone', '#2a2a36', -0.07, 0.19, -0.04, 0.07, 0.07, 0.07]] },
];

// The eight drivers (GDD section 6). colour = body, trim = head accent.
export const DRIVERS = [
  { id: 'santa', name: 'Santa', weight: 'Heavy', home: 'sleigh', colour: '#d23a44', trim: '#ffffff', card: 'Heavy: hard to knock aside, bumps others hardest. Perk: bumps slow him less.' },
  { id: 'elf', name: 'Elf', weight: 'Medium', home: 'tincar', colour: '#3f9a5a', trim: '#d23a44', card: 'Medium weight, no weak spot. Perk: winds up the slingshot faster.' },
  { id: 'frost', name: 'Jack Frost', weight: 'Medium', home: 'skate', colour: '#9cccff', trim: '#ffffff', card: 'Medium weight, steady. Perk: snowflakes fill his BOOST bar double.' },
  { id: 'time', name: 'Father Time', weight: 'Heavy', home: 'rocket', colour: '#c2b4ca', trim: '#f2d36b', card: 'Heavy: hard to knock aside. Perk: faster on the last lap.' },
  { id: 'lion', name: 'Lion Dancer', weight: 'Medium', home: 'dragon', colour: '#e0302a', trim: '#f2c14e', card: 'Medium weight. Perk: gates passed while boosting make the BOOST longer.' },
  { id: 'cupid', name: 'Cupid', weight: 'Light', home: 'choco', colour: '#f2a9c6', trim: '#fff3e6', card: 'Light: quick off the line. Perk: one free beat in every Globe Shake.' },
  { id: 'bunny', name: 'Easter Bunny', weight: 'Light', home: 'egg', colour: '#f0f4fc', trim: '#f6c6f0', card: 'Light: quick off the line, turns sharpest. Perk: catches blue rings from further away.' },
  { id: 'jack', name: "Jack-o'-Lantern", weight: 'Heavy', home: 'cauldron', colour: '#ff8a1e', trim: '#2f7a58', card: 'Heavy: hard to knock aside. Perk: his bumps shove others harder.' },
];

// The eight vehicles (GDD section 6; Class belongs to the vehicle, team assumption). b74: the retired perks, quirks and
// hazards (from the old item-kart plan, never built) are deleted from drivers, vehicles and globes.
export const VEHICLES = [
  { id: 'sleigh', name: 'Sleigh', cls: 'Fast', colour: '#a40d26' },
  { id: 'tincar', name: 'Wind-up tin toy car', cls: 'Nimble', colour: '#5c9beb' },
  { id: 'skate', name: 'Giant ice skate', cls: 'Balanced', colour: '#dff0ff' },
  { id: 'rocket', name: 'Party-popper rocket', cls: 'Fast', colour: '#e06fd0' },
  { id: 'dragon', name: 'Dragon boat', cls: 'Fast', colour: '#e0302a' },
  { id: 'choco', name: 'Chocolate box', cls: 'Balanced', colour: '#7f4a34' },
  { id: 'egg', name: 'Giant egg', cls: 'Nimble', colour: '#f6d36b' },
  { id: 'cauldron', name: 'Cauldron', cls: 'Balanced', colour: '#3a3a48' },
];

// Every string the player sees. Placeholder captions, proposals until Haiku writes the real lines (claude/TONE.md).
export const TEXT = {
  stageTrack: 'Kid picks 3 globes',
  // b118: the track card's words
  trackCard: 'Track',
  lookOut: 'Look out for',
  pickBtn: 'Pick',
  putBack: 'Put back',
  go: 'Race these 3',
  raceN: 'Race ',
  // b80b (owner 2026-12-18 "nothing say there is 8"): the focused globe's number out of all globes, on its detail line while picking
  globeN: 'Globe ',
  globeOf: ' of ',
  emptySlot: 'empty',
  cupUp: '▲ ',
  cupDown: '▼ ',
  hintSwipe: 'Swipe sideways for the next globe, up or down for the other cup',
  stageDriver: 'Pick your driver',
  stageVehicle: 'Pick your ride',
  stageDone: 'Into the globe!',
  hintDesktop: 'Arrows to choose, Enter to grab, Esc to go back',
  hintTouch: 'Tap the globe to grab it',
  // the globe's details card (owner 2026-12-11: "details of globe"), from GDD sections 6 and 7
  cardDriver: 'Driver and ride',
  cardSong: 'Song',
  songToCome: 'Coming soon',
  // b74: difficulty labels on the select screen, easiest first (CONFIG.difficulty.tiers)
  diffTiers: ['Easy', 'Medium', 'Hard'],
  // arrow buttons either side of the globe (owner 2026-12-11)
  prevBtn: '◀',
  nextBtn: '▶',
  back: 'Back',
  grabBtn: 'Grab',
  again: 'Pick again',
  raceNext: 'The race in this globe is the next build',
  barSpeed: 'Top speed',
  barTurn: 'Turning',
  barAccel: 'Acceleration',
  homeRide: '(home ride)',
  error: 'Something broke. Reload the page.',
  // b67 (owner 2026-12-14 01:51: "the one word description tell nothing to a player"): what a ride's class does in the race
  // (race_config RACE_CLASSES: fast top 1.02 turn 0.92, balanced 1.0 / 1.0, nimble top 0.99 turn 1.08); drivers have their own card
  // b93: what each vehicle does on top of its class
  ridePerk: { sleigh: 'Perk: deep snow hardly slows it.', tincar: 'Perk: a longer slingshot.', skate: 'Perk: stays quick while you hold GRIP.', rocket: 'Perk: a faster BOOST that fills slower.', dragon: 'Perk: faster snow rides.', choco: 'Perk: a full BOOST bar every lap.', egg: 'Perk: bounces off bumps with a burst.', cauldron: 'Perk: the Kid\'s tilts hardly shove it.' },
  classCard: { Fast: 'Fast: the highest top speed, but wide turns.', Balanced: 'Balanced: normal top speed and turning.', Nimble: 'Nimble: the tightest turns, a little less top speed.' },
  // b66 title screen
  titleTap: 'Tap to play',
  titleKey: 'Press Enter to play',
  titleLoading: 'Setting up the shelf…',
};

// b66 (owner 2026-12-14: "a why, what and how the kid start taking the globe, rider and vehicle to play", "must make sense"):
// the select scene is a short story the Kid tells out loud, in this order. Every line is voiced (assets/voice/sel_<key>.mp3,
// his Kid voice cloned from his own clips, tools/voice/clone_line.py) and shown as a caption of 8 words or fewer.
// No line names a feature the race does not have yet (hazards, items, perks).
// Owner 2026-12-14 01:19: "it is a kid. more endearing if mispronounced": takes that slur a word (Lion Dancer, cauldron) stay.
export const CAPTIONS = {
  // WHY: the shelf appears; a school-free day, he asks Mom, she says yes
  why: 'No school today! Mom, can I play?',
  why2: 'YAY! Toy races in my snow globes!',
  // HOW, step 1 (globes): a cup is three races, one per globe
  howGlobes: 'Pick three globes. One race in each!',
  // WHAT: said as the mitten takes that globe (what is inside it)
  village: 'Christmas village! Snowy roofs, tiny houses!',
  workshop: 'The toy workshop! Where my toys are made!',
  ice: 'Ice palace! Slippy socks on!',
  nye: 'New Year globe! Big clock, big party!',
  lny: 'Lantern street! Red and gold, so pretty!',
  valentine: 'Valentine globe! Candy shop and hearts!',
  easter: 'Easter meadow! Eggs everywhere! Hop hop!',
  halloween: 'Spooky globe! Ooooh. Pumpkins!',
  // HOW, step 2: who races
  howRider: 'Now, who races? Pick my best toy!',
  // WHAT: the rider he grabs (only what the race really does: weight, Bunny's quick turns)
  santa: 'Santa! Hard to push, big shoves!',
  elf: "Elf! Thumbs up, let's go!",
  frost: 'Jack Frost! Brrr, cold hands!',
  time: "Father Time! Tick tock, let's rock!",
  lion: 'Lion Dancer! Rawr! Here we go!',
  cupid: 'Cupid! Light and zippy! Aww!',
  bunny: 'Bunny! Quick turns! Boing boing!',
  jack: 'Pumpkin head! Heavy and spooky!',
  // HOW, step 3: every racer needs a ride
  howRide: 'Every racer needs a ride. Pick one!',
  // WHAT: the ride he grabs
  sleigh: 'The sleigh! Zoom zoom, jingle!',
  tincar: 'Wind-up car! Keep it wound!',
  skate: 'A skate? Bold. Very bold.',
  rocket: "Rocket! Please don't pop early.",
  dragon: 'Boat on a road? Love it.',
  choco: "Chocolate box! Don't eat it!",
  egg: 'Egg car! Do not crack!',
  cauldron: 'Cauldron car! Bubble bubble, vroom!',
  // the racer jumps in; then the kart is shrunk into the first globe and the race opens
  snap: "And they're in! Crowd goes wild!",
  push: 'Shrinking you down... RACE TIME!',
  backLine: 'Wait wait, I changed my mind!',
};
