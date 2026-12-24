// b72 camera spring arm, shared by the race (race.js) and the ride chooser (tools/ride_picks.mjs) so both judge a camera spot
// the same way. The grid (assets/camgrid.json, tools/camgrid.py) holds per floor cell the lowest and highest prop surface (mm
// above the snow), widened 4 mm sideways. No allocation: callers pass numbers.
import { mound } from './track_geom.js';
import { RACE as R } from './race_config.js';
// is (x, y, z) (race units, y above the base top) inside a prop's height band, plus camClear? With extra > 0 (b73, the soft
// arm): the band grows by extra up and down, and the cells within extra sideways count too
// b103: one moving box the camera keeps out of as well (the toy train; race.js moves it): off, x from-to, z from-to, height
export const MOVER = { on: false, x0: 0, x1: 0, z0: 0, z1: 0, h: 0 };
export function camBlocked(G, x, y, z, extra = 0) {
  if (MOVER.on && x > MOVER.x0 - extra && x < MOVER.x1 + extra && z > MOVER.z0 - extra && z < MOVER.z1 + extra && y < MOVER.h + extra) return true;
  const ix = Math.round(x / G.cell + G.n / 2), iz = Math.round(z / G.cell + G.n / 2), r = Math.round(extra / G.cell);
  const h = (y - mound(Math.hypot(x, z))) * 1000, m = (R.camClear + extra) * 1000;
  for (let a = iz - r; a <= iz + r; a++) for (let b = ix - r; b <= ix + r; b++) {
    if (a < 0 || b < 0 || a >= G.n || b >= G.n) continue;
    const q = a * G.n + b, top = G.top[q]; if (top && h > G.low[q] - m && h < top + m) return true;
  }
  return false;
}
// how far along the line from the kart's top (px, py, pz) to the camera spot (cx, cy, cz) the arm may reach, as a share (1 = all
// the way). Blocked samples within camSkip (+ extra) of the kart before the line reaches clear air are the kart's own margin
// (the grid is wider than the props); any other blocked sample ends the arm one step earlier. extra: as in camBlocked.
export function armReach(G, px, py, pz, cx, cy, cz, extra = 0) {
  const dx = cx - px, dy = cy - py, dz = cz - pz, L = Math.hypot(dx, dy, dz), steps = Math.max(1, Math.ceil(L / R.camArmStep)), skip = R.camSkip + extra; let out = false;
  for (let s = 1; s <= steps; s++) {
    const f = s / steps, b = camBlocked(G, px + dx * f, py + dy * f, pz + dz * f, extra);
    if (!b || f * L > skip) out = true;
    if (b && out) return (s - 1) / steps;
  }
  return 1;
}
