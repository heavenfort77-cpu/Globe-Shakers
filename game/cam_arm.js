// b72 camera spring arm, shared by the race (race.js) and the ride chooser (tools/ride_picks.mjs) so both judge a camera spot
// the same way. The grid (assets/camgrid.json, tools/camgrid.py) holds per floor cell the lowest and highest prop surface (mm
// above the snow), widened 4 mm sideways. No allocation: callers pass numbers.
import { mound } from './track_geom.js';
import { RACE as R } from './race_config.js';
// is (x, y, z) (race units, y above the base top) inside a prop's height band, plus camClear?
export function camBlocked(G, x, y, z) {
  const ix = Math.round(x / G.cell + G.n / 2), iz = Math.round(z / G.cell + G.n / 2);
  if (ix < 0 || iz < 0 || ix >= G.n || iz >= G.n) return false;
  const q = iz * G.n + ix, top = G.top[q]; if (!top) return false;
  const h = (y - mound(Math.hypot(x, z))) * 1000, m = R.camClear * 1000; return h > G.low[q] - m && h < top + m;
}
// how far along the line from the kart's top (px, py, pz) to the camera spot (cx, cy, cz) the arm may reach, as a share (1 = all
// the way). Blocked samples within camSkip of the kart before the line reaches clear air are the kart's own margin (the grid is
// wider than the props); any other blocked sample ends the arm one step earlier.
export function armReach(G, px, py, pz, cx, cy, cz) {
  const dx = cx - px, dy = cy - py, dz = cz - pz, L = Math.hypot(dx, dy, dz), steps = Math.max(1, Math.ceil(L / R.camArmStep)); let out = false;
  for (let s = 1; s <= steps; s++) {
    const f = s / steps, b = camBlocked(G, px + dx * f, py + dy * f, pz + dz * f);
    if (!b || f * L > R.camSkip) out = true;
    if (b && out) return (s - 1) / steps;
  }
  return 1;
}
