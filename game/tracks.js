// Globe Shakers GP: the eight tracks (owner 2026-12-12: "8 tracks of various difficulty, each assigned to one globe").
// Design notes and references: claude/TRACKS.md in the Project. Geometry: track_geom.js. Gate: tests/track_check.py.
// Control points are [x, z, h] in the unrolled globe (units of the floor radius): x right, z toward the shelf front,
// radius past ~0.94 climbs the glass (glass run). h lifts the road (bridges, belt tops), in units. The race runs in point order.
// Layout B swaps the points between A[from] and A[to] for B.pts (GDD: layouts differ in one section).
export const TRACK_CONFIG = {
  // one unrolled unit in world units: the globe floor radius (game/tools/interiors.py FLOOR_R)
  unit: 0.222,
  // globe glass radius, dome centre height above the base top (game/config.js globeR, domeLift)
  globeR: 0.28,
  domeLift: 0.17,
  // radius of the curved fillet where the floor meets the glass (world units) [start]
  filletR: 0.03,
  // snow mound profile [radius, height above the base top] (matches interiors.py floor_z)
  mound: [[0, 0.016], [0.1, 0.014], [0.18, 0.009], [0.224, 0.002]],
  // base top height in the baked interiors file (BASE_H)
  baseTop: 0.14,
  // sample spacing along the road (world units)
  step: 0.002,
  // base top speed of a kart, world units per second [start]: sets the lap time
  vMax: 0.048,
  // radius a kart takes flat out at top speed (world units) [start]: tighter bends need a lift
  fullSpeedR: 0.078,
  // seconds from stop to top speed, and braking as a multiple of acceleration [start]
  accelTime: 2.5,
  brakeMul: 2,
  // lap time window in seconds (GDD 3: laps of about 40 s)
  lapRange: [36, 46],
  // tightest bend allowed anywhere (world units): a Melco-style hairpin, still drivable
  minR: 0.02,
  // largest change of direction between two samples (degrees): above this the road has a kink (minR alone turns 5.7)
  maxTurnPerStep: 8,
  // shortest share of a lap on the glass (GDD 7: every track has a glass run)
  glassMin: 0.08,
  // highest glass angle a road may reach (degrees above the globe's equator); the ceiling is for the Globe Shake only
  phiMax: 25,
  // straight length each side of the start line for the 8-kart grid (world units), and its smallest radius
  gridLen: 0.05,
  startR: 0.12,
  // race model 2 (2026-12-12): the route is a painted line, karts drive anywhere; the gate keeps a lane this wide (units)
  // clear of props and of other stretches of route: room for three karts side by side [team]
  laneW: 0.065,
  // least share of a lap on the floor (owner 2026-12-12: "mostly floor", about 70%, road weaves between props)
  floorMin: 0.65,
  // layout B lap time may differ from A by at most this share
  layoutLapGap: 0.1,
  // props: lowest height that counts as a prop, kart height that must fit under an overhang, sideways margin (world units)
  propMinH: 0.004,
  kartClear: 0.012,
  // half the width of a kart (world units) [start]: an overhang must clear the whole kart, not its centre line
  kartHalfW: 0.003,
  propMargin: 0.003,
  // two stretches of road closer than width plus this margin overlap, unless one passes this far above the other
  overlapMargin: 0.004,
  bridgeClear: 0.02,
  // samples either side used to measure a bend
  curvWin: 3,
  // difficulty index: reference road width (units) and the weight of one hazard level
  refWidth: 0.13,
  hazardWeight: 1.5,
};

export const TRACKS = [
  {
    id: 'village', rank: 1, name: 'Christmas Village', width: 0.13, grip: 1.0, rails: 1.0, hazardLevel: 1,
    refs: 'Brands Hatch Indy (Paddock Hill drop, Druids hairpin), Mario Kart Mario Circuit (wide, forgiving)',
    zones: [{ x: 0.62, z: 0.68, r: 0.14, why: 'train crossing: the toy train runs along its rails across the road (hazard)' }],
    A: [[0.634, 0.336, 0], [0.665, 0.179, 0], [0.696, 0.022, 0], [0.808, -0.086, 0], [0.906, -0.198, 0], [0.982, -0.334, 0], [1.048, -0.476, 0], [1.035, -0.634, 0], [0.939, -0.761, 0], [0.826, -0.874, 0], [0.698, -0.968, 0], [0.539, -0.980, 0], [0.385, -1.015, 0], [0.243, -1.086, 0], [0.084, -1.088, 0], [-0.042, -1.008, 0], [-0.152, -0.908, 0], [-0.308, -0.875, 0], [-0.397, -0.748, 0], [-0.457, -0.600, 0], [-0.535, -0.465, 0], [-0.687, -0.414, 0], [-0.840, -0.368, 0], [-0.957, -0.261, 0], [-1.018, -0.117, 0], [-0.942, 0.012, 0], [-0.807, 0.092, 0], [-0.649, 0.066, 0], [-0.491, 0.046, 0], [-0.336, 0.009, 0], [-0.186, -0.042, 0], [-0.045, 0.027, 0], [0.067, 0.140, 0], [0.119, 0.288, 0], [0.090, 0.440, 0], [-0.049, 0.518, 0], [-0.148, 0.627, 0], [-0.114, 0.779, 0], [0.023, 0.854, 0], [0.182, 0.846, 0], [0.342, 0.831, 0], [0.490, 0.775, 0], [0.573, 0.645, 0], [0.604, 0.488, 0]],
    B: { from: 2, to: 13, pts: [[0.804, -0.092, 0], [0.867, -0.234, 0], [0.839, -0.387, 0], [0.708, -0.477, 0], [0.598, -0.592, 0], [0.524, -0.734, 0], [0.459, -0.880, 0], [0.343, -0.986, 0]] },
  },
  {
    id: 'workshop', rank: 2, name: 'Toy Workshop', width: 0.095, grip: 1.0, rails: 0.85, hazardLevel: 1,
    refs: "old Hockenheimring (forest straights out and back, Ostkurve, Motodrome), Mario Kart Toad's Factory (belts)",
    zones: [{ x0: -0.62, x1: 0.6, z0: 0.0, z1: 0.25, why: 'the conveyor belt: the road runs on its top, gifts ride it (hazard)' }],
    A: [[0.200, 0.780, 0], [-0.350, 0.780, 0], [-0.711, 0.683, 0], [-0.826, 0.448, 0], [-0.740, 0.225, 0.04], [-0.551, 0.118, 0.1], [-0.200, 0.120, 0.1], [0.300, 0.116, 0.1], [0.588, 0.058, 0.04], [0.869, -0.123, 0], [0.976, -0.407, 0], [0.759, -0.815, 0], [0.250, -1.050, 0], [-0.359, -0.921, 0], [-0.485, -0.966, 0], [-0.515, -1.159, 0], [0.085, -1.360, 0], [0.746, -1.147, 0], [1.199, -0.620, 0], [1.320, 0.050, 0], [1.200, 0.500, 0], [0.950, 0.750, 0], [0.600, 0.800, 0], [0.450, 0.790, 0]],
    B: { from: 11, to: 14, pts: [[0.300, -0.840, 0], [-0.220, -0.789, 0]] },
  },
  {
    id: 'easter', rank: 3, name: 'Easter Meadow', width: 0.1, grip: 1.0, rails: 0.75, hazardLevel: 2,
    refs: 'Laguna Seca (Andretti hairpin, the Corkscrew: blind left-right drop), Mario Kart Moo Moo Meadows (rolling hills)',
    zones: [],
    A: [[-0.030, 0.900, 0], [0.250, 0.890, 0], [0.594, 0.904, 0], [0.955, 0.759, 0], [1.209, 0.445, 0], [1.606, -0.152, 0], [1.501, -0.491, 0], [1.738, -1.000, 0], [1.000, -1.600, 0], [0.200, -1.951, 0], [-0.450, -1.750, 0], [-0.620, -1.250, 0], [-1.050, -1.050, 0], [-1.300, -0.450, 0], [-1.250, 0.200, 0], [-1.000, 0.650, 0], [-0.600, 0.880, 0], [-0.300, 0.899, 0]],
    B: { from: 5, to: 9, pts: [[1.406, -0.736, 0], [1.291, -1.280, 0], [0.722, -1.610, 0]] },
  },
  {
    id: 'lny', rank: 4, name: 'Lunar New Year', width: 0.095, grip: 1.0, rails: 0.65, hazardLevel: 2,
    refs: 'Macau Guia Circuit (Lisboa bend, Melco hairpin, walls), Mario Kart 8 Dragon Driftway',
    zones: [{ x0: -0.8, x1: 0.62, z0: 0.12, z1: 0.42, lay: 'B', why: "Dragon's back: the road rides along the dragon's body (hazard: it weaves)" }],
    A: [[-0.020, -0.680, 0], [-0.082, -1.191, 0], [-0.286, -1.276, 0], [-0.780, -1.127, 0], [-1.347, -1.412, 0], [-1.686, -0.851, 0], [-1.300, -0.250, 0], [-0.980, 0.320, 0], [-0.720, 0.450, 0], [-0.620, 0.700, 0], [-0.350, 0.880, 0], [0.300, 0.880, 0], [0.620, 0.750, 0], [0.920, 0.500, 0], [0.820, 0.220, 0], [0.499, 0.040, 0], [0.035, -0.119, 0], [-0.020, -0.399, 0]],
    B: { from: 7, to: 11, pts: [[-0.712, 0.322, 0.05], [-0.469, 0.286, 0.12], [-0.2, 0.3, 0.12], [-0.02, 0.4, 0.05], [0.03, 0.6, 0], [0.1, 0.78, 0]] },
  },
  {
    id: 'valentine', rank: 5, name: "Valentine's", width: 0.09, grip: 1.0, rails: 0.8, hazardLevel: 2,
    refs: 'Monaco (Ste Devote, tunnel, swimming-pool chicane, Rascasse), Mario Kart Sweet Sweet Canyon',
    zones: [],
    A: [[-0.500, 0.000, 0], [-0.139, -0.005, 0], [0.259, -0.015, 0], [0.322, 0.130, 0], [0.230, 0.279, 0], [0.201, 0.439, 0], [0.341, 0.594, 0], [0.383, 0.737, 0], [0.782, 0.891, 0], [1.252, 0.400, 0], [1.445, -0.424, 0], [1.009, -1.129, 0], [0.100, -1.421, 0], [-0.724, -1.255, 0], [-1.295, -0.657, 0], [-1.129, -0.046, 0], [-0.801, -0.002, 0]],
    B: { from: 13, to: 16, pts: [[-1.015, -1.166, 0], [-1.256, -0.898, 0], [-1.142, -0.595, 0], [-1.290, -0.286, 0], [-1.120, -0.056, 0]] },
  },
  {
    id: 'nye', rank: 6, name: "New Year's Eve", width: 0.075, grip: 1.0, rails: 0.5, hazardLevel: 3,
    refs: 'Suzuka (figure-eight crossover, Esses, Spoon), Monza Parabolica, Trackmania',
    zones: [{ x0: -0.55, x1: 0.5, z0: 0.12, z1: 0.65, why: 'the dance floor: the road runs across it; its tiles drop on the countdown (hazard)' }],
    A: [[-0.200, 0.380, 0], [0.019, 0.401, 0], [0.443, 0.394, 0], [0.770, 0.421, 0], [0.945, 0.277, 0], [1.027, -0.199, 0], [0.814, -0.580, 0], [0.466, -0.874, 0], [-0.005, -0.993, 0], [-0.575, -0.886, 0], [-1.006, -0.444, 0], [-0.976, -0.052, 0], [-0.705, -0.012, 0], [-0.454, -0.128, 0], [-0.203, -0.031, 0], [0.050, -0.078, 0.02], [0.299, 0.121, 0.12], [0.300, 0.500, 0.14], [0.299, 0.800, 0.03], [0.219, 0.999, 0], [-0.100, 1.080, 0], [-0.500, 1.030, 0], [-0.873, 0.777, 0], [-0.761, 0.486, 0], [-0.506, 0.390, 0]],
    B: { from: 7, to: 9, pts: [[0.122, -1.173, 0], [-0.079, -1.239, 0], [-0.282, -1.192, 0]] },
  },
  {
    id: 'ice', rank: 8, name: 'Ice Palace', width: 0.09, grip: 0.9, rails: 0.5, hazardLevel: 2,
    refs: 'Spa-Francorchamps (La Source, Eau Rouge and Raidillon, Kemmel, Pouhon, Bus Stop), Initial D Akina downhill (hairpins), Mario Kart Sherbet Land',
    zones: [],
    A: [[0.250, 0.790, 0], [0.650, 0.741, 0], [0.680, 0.583, 0], [0.594, 0.507, 0], [0.374, 0.463, 0], [0.328, 0.341, 0], [0.555, 0.097, 0], [0.813, -0.103, 0], [1.038, -0.443, 0], [1.300, -0.750, 0], [1.233, -1.449, 0], [0.571, -1.890, 0], [-0.354, -1.851, 0], [-0.650, -1.600, 0], [-1.050, -1.550, 0], [-1.452, -1.101, 0], [-1.048, -0.407, 0], [-0.709, -0.385, 0], [-0.540, -0.200, 0], [-0.529, 0.077, 0], [-0.350, 0.280, 0], [-0.317, 0.418, 0], [-0.187, 0.564, 0], [-0.104, 0.747, 0], [0.048, 0.787, 0]],
    B: { from: 12, to: 16, pts: [[-0.676, -1.772, 0], [-0.944, -1.325, 0], [-0.989, -1.195, 0], [-1.091, -1.082, 0], [-1.172, -0.744, 0]] },
  },
  {
    id: 'halloween', rank: 7, name: 'Halloween', width: 0.085, grip: 1.0, rails: 0.35, hazardLevel: 3,
    refs: 'Nurburgring Nordschleife (blind crests, Karussell, Flugplatz jump), Mario Kart Twisted Mansion and Boo Lake',
    zones: [{ x0: -0.27, x1: 0.22, z0: -0.57, z1: -0.06, lay: 'B', why: 'Haunted house: the road runs through the house (fake doors are the hazard)' }],
    A: [[0.220, 0.820, 0], [0.074, 0.813, 0], [-0.166, 0.756, 0], [-0.201, 0.641, 0], [-0.095, 0.526, 0], [0.126, 0.494, 0], [0.253, 0.451, 0], [0.410, 0.324, 0], [0.483, 0.131, 0], [0.397, -0.006, 0.04], [0.234, -0.020, 0], [-0.012, 0.088, 0], [-0.293, 0.083, 0], [-0.423, -0.054, 0], [-0.454, -0.357, 0], [-0.584, -0.589, 0], [-0.820, -0.788, 0], [-1.184, -0.897, 0], [-1.150, -1.300, 0], [-0.600, -1.450, 0], [-0.100, -1.250, 0], [0.351, -1.500, 0], [0.800, -1.200, 0], [1.200, -0.850, 0], [1.350, -0.300, 0], [1.301, 0.400, 0], [0.950, 0.848, 0], [0.481, 0.815, 0]],
    B: { from: 9, to: 14, pts: [[0.194, -0.113, 0], [-0.037, -0.307, 0], [-0.364, -0.276, 0]] },
  },
];
