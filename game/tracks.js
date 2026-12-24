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
  // b63 pinches (owner 2026-12-13: "some prop must disturb the player"): declared spots where an approved prop stands
  // inside the lane, so a kart off the line hits it. Least clearance from the route's centre line to that prop
  // (world units): a kart on the line passes (kart half width 3 mm + 2 mm) [team]
  pinchClear: 0.005,
  // radius round a declared pinch where the lane may be narrowed (units) [team]
  pinchR: 0.1,
  // fewest pinches a layout must have [team]; 0 since the owner said the disturbance he means is active hazards
  // ("like the dragon spit fire", 2026-12-13, next batch); declared pinches are still checked
  pinchMin: 0,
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
    zones: [],
    pinches: [{ x: 0.46, z: -0.12, why: 'the canopy post at the end of the long straight' }, { x: 0.5, z: 0.4, why: 'the toy at the mouth of the lower lane' }, { x: 0.3, z: -0.79, why: 'the little toy behind the workshop', lay: 'A' }],
    A: [[-0.15, -0.06, 0], [0.01, -0.065, 0], [0.17, -0.078, 0], [0.329, -0.035, 0], [0.469, -0.09, 0], [0.511, -0.24, 0], [0.475, -0.394, 0], [0.433, -0.548, 0], [0.424, -0.707, 0], [0.296, -0.795, 0], [0.138, -0.816, 0], [-0.019, -0.843, 0], [-0.179, -0.847, 0], [-0.339, -0.838, 0], [-0.495, -0.87, 0], [-0.644, -0.823, 0], [-0.741, -0.698, 0], [-0.771, -0.542, 0], [-0.829, -0.393, 0], [-0.897, -0.248, 0], [-0.912, -0.096, 0], [-0.9, 0.063, 0], [-0.911, 0.223, 0], [-0.948, 0.376, 0], [-0.887, 0.522, 0], [-0.816, 0.648, 0], [-0.685, 0.697, 0], [-0.536, 0.694, 0], [-0.38, 0.722, 0], [-0.23, 0.779, 0], [-0.072, 0.8, 0], [0.088, 0.8, 0], [0.248, 0.8, 0], [0.405, 0.78, 0], [0.526, 0.678, 0], [0.547, 0.529, 0], [0.453, 0.404, 0], [0.299, 0.35, 0], [0.142, 0.319, 0], [-0.017, 0.32, 0], [-0.177, 0.334, 0], [-0.337, 0.34, 0], [-0.496, 0.337, 0], [-0.614, 0.245, 0], [-0.634, 0.087, 0], [-0.543, -0.036, 0], [-0.384, -0.046, 0]],
    B: { from: 4, to: 23, pts: [[0.515, -0.24, 0], [0.479, -0.395, 0], [0.494, -0.551, 0], [0.486, -0.695, 0], [0.392, -0.799, 0], [0.262, -0.875, 0], [0.107, -0.914, 0], [-0.041, -0.934, 0], [-0.196, -0.896, 0], [-0.352, -0.86, 0], [-0.511, -0.875, 0], [-0.67, -0.873, 0], [-0.757, -0.757, 0], [-0.751, -0.597, 0], [-0.801, -0.447, 0], [-0.865, -0.3, 0], [-0.924, -0.155, 0], [-0.902, 0.003, 0], [-0.901, 0.163, 0]] },
  },
  {
    // b115 (owner 2026-12-24 17:34): left fence out, so the left side runs on the meadow; points set by hand, not from
    // tools/routes/easter.json (rebuilding from the spec undoes this)
    id: 'easter', rank: 3, name: 'Easter Meadow', width: 0.1, grip: 1.0, rails: 0.75, hazardLevel: 2,
    refs: 'Laguna Seca (Andretti hairpin, the Corkscrew: blind left-right drop), Mario Kart Moo Moo Meadows (rolling hills)',
    zones: [],
    pinches: [],
    A: [[0.0, 0.885, 0], [0.16, 0.875, 0], [0.341, 0.846, 0], [0.451, 0.761, 0], [0.571, 0.66, 0], [0.633, 0.527, 0], [0.564, 0.384, 0], [0.437, 0.318, 0], [0.378, 0.234, 0], [0.389, 0.131, 0], [0.471, 0.06, 0], [0.592, 0.051, 0], [0.73, 0.033, 0], [0.859, -0.006, 0], [1.007, -0.076, 0], [1.044, -0.251, 0], [1.093, -0.385, 0], [1.058, -0.537, 0], [0.945, -0.637, 0], [0.846, -0.726, 0], [0.672, -0.721, 0], [0.516, -0.713, 0], [0.363, -0.789, 0], [0.199, -0.761, 0], [0.036, -0.767, 0], [-0.122, -0.758, 0], [-0.277, -0.829, 0], [-0.437, -0.799, 0], [-0.566, -0.859, 0], [-0.741, -0.874, 0], [-0.891, -0.792, 0], [-0.982, -0.669, 0], [-1.006, -0.56, 0], [-0.968, -0.453, 0], [-0.9, -0.337, 0], [-0.858, -0.19, 0], [-0.841, -0.037, 0], [-0.842, 0.099, 0], [-0.836, 0.215, 0], [-0.816, 0.335, 0], [-0.747, 0.456, 0], [-0.684, 0.557, 0], [-0.559, 0.659, 0], [-0.439, 0.754, 0], [-0.358, 0.851, 0], [-0.132, 0.88, 0]],
    B: { from: 13, to: 23, pts: [[1.013, -0.052, 0], [1.127, -0.147, 0], [1.176, -0.281, 0], [1.177, -0.432, 0], [1.147, -0.593, 0], [1.083, -0.724, 0], [0.952, -0.805, 0], [0.784, -0.816, 0], [0.618, -0.786, 0], [0.474, -0.752, 0]] },
  },
  {
    // b68 (owner 2026-12-14 04:06 "some of the track are too easy to hit prop"): A points 33-41 moved by hand (not from
    // tools/routes/lny.json) to pass south of the dragon poles and round the far end of the pole row; slalom and hairpin
    // pinches dropped. Hand-steering player (0.4 s): prop hits 28-48 -> 5-14 a race. Rebuilding from the spec undoes this.
    id: 'lny', rank: 4, name: 'Lunar New Year', width: 0.095, grip: 1.0, rails: 0.65, hazardLevel: 2,
    refs: 'Macau Guia Circuit (Lisboa bend, Melco hairpin, walls), Mario Kart 8 Dragon Driftway',
    zones: [],
    pinches: [{ x: 0.3, z: -0.52, why: 'the temple gate post: through the gate into lantern street' }],
    A: [[0.0, 0.77, 0], [0.16, 0.765, 0], [0.32, 0.756, 0], [0.487, 0.74, 0], [0.617, 0.64, 0], [0.75, 0.571, 0], [0.855, 0.449, 0], [0.871, 0.297, 0], [0.9, 0.149, 0], [0.923, -0.008, 0], [0.954, -0.164, 0], [0.985, -0.32, 0], [0.939, -0.47, 0], [0.907, -0.625, 0], [0.813, -0.742, 0], [0.659, -0.784, 0], [0.506, -0.763, 0], [0.393, -0.651, 0], [0.345, -0.492, 0], [0.28, -0.362, 0], [0.128, -0.316, 0], [-0.031, -0.31, 0], [-0.191, -0.31, 0], [-0.351, -0.31, 0], [-0.511, -0.301, 0], [-0.67, -0.33, 0], [-0.819, -0.286, 0], [-0.923, -0.166, 0], [-0.921, -0.012, 0], [-0.828, 0.094, 0], [-0.704, 0.112, 0], [-0.583, 0.067, 0], [-0.446, 0.043, 0], [-0.318, -0.005, 0], [-0.214, 0.02, 0], [-0.091, 0.04, 0], [0.095, 0.068, 0], [0.286, 0.097, 0], [0.35, 0.195, 0], [0.316, 0.28, 0], [0.188, 0.336, 0], [0.04, 0.385, 0], [-0.127, 0.401, 0], [-0.285, 0.421, 0], [-0.437, 0.47, 0], [-0.533, 0.568, 0], [-0.505, 0.688, 0], [-0.386, 0.773, 0], [-0.227, 0.778, 0]],
    B: { from: 17, to: 29, pts: [[0.345, -0.496, 0], [0.311, -0.354, 0], [0.268, -0.225, 0], [0.152, -0.152, 0], [0.004, -0.12, 0], [-0.156, -0.12, 0], [-0.316, -0.122, 0], [-0.468, -0.157, 0], [-0.577, -0.274, 0], [-0.718, -0.344, 0], [-0.856, -0.313, 0], [-0.926, -0.169, 0], [-0.921, -0.01, 0]] },
  },
  {
    id: 'valentine', rank: 7, name: "Valentine's", width: 0.09, grip: 1.0, rails: 0.8, hazardLevel: 2,
    refs: 'Monaco (Ste Devote, tunnel, swimming-pool chicane, Rascasse), Mario Kart Sweet Sweet Canyon',
    zones: [],
    pinches: [],
    A: [[-0.002, -0.17, 0], [-0.006, -0.33, 0], [-0.011, -0.5, 0], [0.014, -0.588, 0], [-0.059, -0.803, 0], [-0.102, -0.951, 0], [-0.248, -1.055, 0], [-0.407, -1.056, 0], [-0.554, -1.08, 0], [-0.708, -1.122, 0], [-0.858, -1.083, 0], [-1.01, -1.015, 0], [-1.076, -0.876, 0], [-1.198, -0.764, 0], [-1.204, -0.594, 0], [-1.121, -0.448, 0], [-1.098, -0.29, 0], [-0.967, -0.193, 0], [-0.839, -0.093, 0], [-0.661, -0.088, 0], [-0.559, 0.003, 0], [-0.407, 0.065, 0], [-0.364, 0.21, 0], [-0.432, 0.352, 0], [-0.413, 0.521, 0], [-0.288, 0.582, 0], [-0.134, 0.55, 0], [-0.009, 0.632, 0], [0.07, 0.756, 0], [0.224, 0.802, 0], [0.373, 0.785, 0], [0.425, 0.686, 0], [0.403, 0.585, 0], [0.337, 0.533, 0], [0.261, 0.447, 0], [0.181, 0.295, 0], [0.037, 0.216, 0], [0.003, 0.066, 0], [-0.0, -0.076, 0]],
    B: { from: 6, to: 20, pts: [[-0.351, -1.18, 0], [-0.496, -1.228, 0], [-0.641, -1.241, 0], [-0.787, -1.183, 0], [-0.93, -1.12, 0], [-1.024, -0.963, 0], [-1.138, -0.847, 0], [-1.186, -0.705, 0], [-1.27, -0.572, 0], [-1.274, -0.423, 0], [-1.158, -0.322, 0], [-1.061, -0.202, 0], [-0.903, -0.13, 0], [-0.747, -0.1, 0]] },
  },
  {
    id: 'nye', rank: 5, name: "New Year's Eve", width: 0.075, grip: 1.0, rails: 0.5, hazardLevel: 3,
    refs: 'Suzuka (figure-eight crossover, Esses, Spoon), Monza Parabolica, Trackmania',
    zones: [],
    pinches: [],
    crossings: [{ x: 0.428, z: -0.077 }],
    A: [[-0.09, 0.775, 0], [-0.189, 0.783, 0], [-0.293, 0.792, 0], [-0.405, 0.789, 0], [-0.523, 0.757, 0], [-0.658, 0.716, 0], [-0.842, 0.73, 0], [-0.973, 0.658, 0], [-1.036, 0.559, 0], [-1.072, 0.432, 0], [-1.054, 0.279, 0], [-0.995, 0.153, 0], [-0.914, 0.027, 0], [-0.757, -0.099, 0], [-0.586, -0.153, 0], [-0.414, -0.099, 0], [-0.234, 0.005, 0], [-0.054, -0.045, 0], [0.126, -0.135, 0], [0.297, -0.117, 0], [0.495, -0.068, 0], [0.676, -0.059, 0], [0.842, -0.036, 0], [0.982, -0.063, 0], [1.063, -0.171, 0], [1.086, -0.315, 0], [1.041, -0.459, 0], [0.932, -0.541, 0], [0.802, -0.514, 0], [0.685, -0.446, 0], [0.586, -0.432, 0], [0.491, -0.459, 0], [0.405, -0.423, 0], [0.369, -0.333, 0], [0.378, -0.216, 0], [0.414, -0.095, 0], [0.464, 0.027, 0], [0.559, 0.135, 0], [0.676, 0.198, 0], [0.811, 0.243, 0], [0.878, 0.347, 0], [0.865, 0.477, 0], [0.775, 0.613, 0], [0.671, 0.689, 0], [0.572, 0.703, 0], [0.468, 0.673, 0], [0.374, 0.676, 0], [0.284, 0.718, 0], [0.194, 0.749, 0], [0.099, 0.759, 0], [0.005, 0.767, 0]],
    B: { from: 22, to: 42, pts: [[0.923, -0.086, 0], [0.959, -0.198, 0], [0.919, -0.324, 0], [0.811, -0.419, 0], [0.685, -0.446, 0], [0.586, -0.432, 0], [0.491, -0.459, 0], [0.405, -0.423, 0], [0.369, -0.333, 0], [0.378, -0.216, 0], [0.414, -0.095, 0], [0.464, 0.027, 0], [0.559, 0.126, 0], [0.685, 0.207, 0], [0.856, 0.243, 0], [1.0, 0.279, 0], [1.09, 0.378, 0], [1.054, 0.505, 0], [0.919, 0.568, 0]] },
  },
  {
    // b68: A points 31-32 and B points 0-1 moved 0.04 u west at Les Combes (away from the palace tower): prop hits 6-19 -> 4-9
    id: 'ice', rank: 8, name: 'Ice Palace', width: 0.09, grip: 0.9, rails: 0.5, hazardLevel: 2,
    refs: 'Spa-Francorchamps (La Source, Eau Rouge and Raidillon, Kemmel, Pouhon, Bus Stop), Initial D Akina downhill (hairpins), Mario Kart Sherbet Land',
    zones: [],
    pinches: [{ x: 0.43, z: -0.58, why: 'Raidillon: the squeeze between the palace tower and the ice crystals' }, { x: -0.43, z: -0.56, why: 'Les Combes: between the palace tower and the frozen tree' }],
    A: [[-0.16, 0.125, 0], [0.016, 0.126, 0], [0.16, 0.119, 0], [0.331, 0.163, 0], [0.37, 0.324, 0], [0.333, 0.471, 0], [0.21, 0.577, 0], [0.011, 0.609, 0], [-0.05, 0.741, 0], [0.036, 0.842, 0], [0.2, 0.826, 0], [0.361, 0.828, 0], [0.495, 0.714, 0], [0.635, 0.629, 0], [0.755, 0.524, 0], [0.824, 0.39, 0], [0.918, 0.27, 0], [0.928, 0.113, 0], [0.896, -0.02, 0], [0.785, -0.098, 0], [0.63, -0.154, 0], [0.531, -0.267, 0], [0.455, -0.407, 0], [0.471, -0.565, 0], [0.412, -0.731, 0], [0.281, -0.823, 0], [0.187, -0.953, 0], [0.033, -0.983, 0], [-0.125, -0.969, 0], [-0.23, -0.858, 0], [-0.366, -0.775, 0], [-0.456, -0.638, 0], [-0.457, -0.478, 0], [-0.477, -0.327, 0], [-0.538, -0.18, 0], [-0.601, -0.044, 0], [-0.561, 0.072, 0], [-0.45, 0.132, 0], [-0.298, 0.127, 0]],
    B: { from: 30, to: 37, pts: [[-0.448, -0.668, 0], [-0.458, -0.502, 0], [-0.574, -0.387, 0], [-0.669, -0.386, 0], [-0.798, -0.405, 0], [-0.868, -0.379, 0], [-0.918, -0.307, 0], [-0.935, -0.178, 0], [-0.856, -0.026, 0], [-0.766, 0.051, 0], [-0.623, 0.113, 0]] },
  },
  {
    // b68: A points 31-33 moved by hand away from the big pumpkin (pinch dropped): prop hits 10-24 -> 5-11 a race
    id: 'halloween', rank: 6, name: 'Halloween', width: 0.085, grip: 1.0, rails: 0.35, hazardLevel: 3,
    refs: 'Nurburgring Nordschleife (blind crests, Karussell, Flugplatz jump), Mario Kart Twisted Mansion and Boo Lake',
    zones: [],
    pinches: [{ x: -0.66, z: -0.09, why: 'a gravestone on the narrow left run' }, { x: 0.34, z: 0.62, why: 'the lamp the last hairpin turns round' }, { x: -0.32, z: 0.77, why: 'the gravestone beside the start straight' }, { x: -0.66, z: 0.63, why: 'the lamp on the front-left bend' }],
    A: [[-0.15, 0.81, 0], [-0.355, 0.812, 0], [-0.53, 0.8, 0], [-0.611, 0.712, 0], [-0.733, 0.577, 0], [-0.713, 0.433, 0], [-0.719, 0.274, 0], [-0.655, 0.143, 0], [-0.621, -0.015, 0], [-0.623, -0.176, 0], [-0.594, -0.332, 0], [-0.521, -0.472, 0], [-0.428, -0.58, 0], [-0.29, -0.636, 0], [-0.146, -0.696, 0], [0.008, -0.732, 0], [0.161, -0.762, 0], [0.296, -0.846, 0], [0.445, -0.885, 0], [0.583, -0.839, 0], [0.73, -0.788, 0], [0.83, -0.666, 0], [0.913, -0.53, 0], [0.948, -0.374, 0], [0.998, -0.224, 0], [1.0, -0.064, 0], [1.0, 0.094, 0], [0.99, 0.256, 0], [0.862, 0.328, 0], [0.71, 0.285, 0], [0.584, 0.188, 0], [0.49, 0.03, 0], [0.341, -0.04, 0], [0.198, -0.01, 0], [0.025, 0.045, 0], [-0.127, 0.093, 0], [-0.212, 0.213, 0], [-0.213, 0.368, 0], [-0.1, 0.478, 0], [0.057, 0.5, 0], [0.219, 0.498, 0], [0.369, 0.538, 0], [0.428, 0.676, 0], [0.331, 0.794, 0], [0.173, 0.817, 0], [0.05, 0.808, 0]],
    B: { from: 12, to: 29, pts: [[-0.293, -0.634, 0], [-0.15, -0.704, 0], [-0.095, -0.831, 0], [-0.006, -0.896, 0], [0.135, -0.906, 0], [0.287, -0.91, 0], [0.411, -1.009, 0], [0.553, -1.046, 0], [0.684, -0.963, 0], [0.822, -0.876, 0], [0.925, -0.755, 0], [0.973, -0.602, 0], [1.0, -0.446, 0], [1.036, -0.291, 0], [1.05, -0.132, 0], [1.05, 0.028, 0], [1.045, 0.187, 0], [0.953, 0.311, 0]] },
  },
];
