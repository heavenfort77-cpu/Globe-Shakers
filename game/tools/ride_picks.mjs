// b72 (owner 2026-12-14 17:11 "fix it", "existing fault should be found and eliminated"): snow-current rides must not fly
// through or graze props, and the chase camera along a ride must not either (and must keep the kart in sight). Runs the game's own ride selection (dome_sim.js buildCurrents) for every globe and layout with a
// clearance test plugged in (RIDE_BANS.check): every arc that comes within CLEAR of a baked prop triangle (assets/interiors.json,
// triangles reaching above PROP_MIN_Y: the snow floor and the base are not props for a ride) is rejected and recorded; the
// rides chosen that way are written to ride_picks.js ('i:k:try' per globe and layout, with the route's sample count), which the
// game builds directly. Independent check: python3 -I tools/ride_picks.py --check.
// Usage (from game/): node tools/ride_picks.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { RIDE_PICKS } from '../ride_picks.js';
import { createDomeRace } from '../dome_sim.js';
import { RACE as R, DOME } from '../race_config.js';
// b119: always write two picks a layout; the game takes DOME.curMax of them (DOME.curPick says which)
DOME.curMax = 2;
import { camBlocked, armReach } from '../cam_arm.js';
// a ride stays this far (m) from any prop triangle: the kart's bounding sphere is 4.7 mm (race_config kartHalfW/H/L 2.3, 2.5, 3.2 mm)
const CLEAR = 0.005;
// triangles reaching above this height (m over the base top) are props
const PROP_MIN_Y = 0.02;
// arc points are tested every STEP metres
const STEP = 0.001;
// b72: the chase camera during a ride sits camBack behind along the ride's chord and camUp above its mean normal (race.js):
// along the whole ride it must stay this far (m) from any prop, and see the kart (no prop between them)
const CAM_CLEAR = 0.004;
// the race camera's prop grid (assets/camgrid.json): a ride's camera must not make the spring arm act (cam_arm.js)
const CG = JSON.parse(readFileSync(new URL('../assets/camgrid.json', import.meta.url))), CAMG = {};
const u16 = (t) => new Uint16Array(new Uint8Array(gunzipSync(Buffer.from(t, 'base64'))).buffer);
for (const [g, v] of Object.entries(CG.globes)) CAMG[g] = { cell: CG.cell, n: CG.n, low: u16(v.low), top: u16(v.top) };
const GLOBES = ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween'];
const J = JSON.parse(readFileSync(new URL('../assets/interiors.json', import.meta.url)));
const RAW = gunzipSync(Buffer.from(J.buffers[0].uri.split(',')[1], 'base64'));
const TA = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC3: 3, VEC4: 4 }, NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
function acc(i) {
  const a = J.accessors[i], bv = J.bufferViews[a.bufferView], T = TA[a.componentType], nc = NC[a.type], sz = T.BYTES_PER_ELEMENT, st = bv.byteStride || sz * nc;
  const dv = new DataView(RAW.buffer, RAW.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0)), out = new Float64Array(a.count * nc);
  const get = { 1: (o) => (sz === 1 ? (T === Int8Array ? dv.getInt8(o) : dv.getUint8(o)) : null), 2: (o) => (T === Int16Array ? dv.getInt16(o, true) : dv.getUint16(o, true)), 4: (o) => (T === Float32Array ? dv.getFloat32(o, true) : dv.getUint32(o, true)) }[sz];
  for (let k = 0; k < a.count; k++) for (let e = 0; e < nc; e++) { let v = get(k * st + e * sz); if (a.normalized) v /= NORM[a.componentType]; out[k * nc + e] = v; }
  return out;
}
// per globe: prop triangles in race units (y above the base top) and a 1 cm grid of them for lookups
const CELL = 0.01, GRID = {};
for (const g of GLOBES) {
  const tri = [];
  for (const n of J.nodes) {
    if (!n.name.startsWith(g + '__')) continue;
    const pr = J.meshes[n.mesh].primitives[0], P = acc(pr.attributes.POSITION), I = acc(pr.indices), s = n.scale, t = n.translation;
    for (let f = 0; f < I.length; f += 3) {
      const v = []; for (let e = 0; e < 3; e++) { const q = I[f + e] * 3; v.push(P[q] * s[0] + t[0], P[q + 1] * s[1] + t[1] - 0.14, P[q + 2] * s[2] + t[2]); }
      if (Math.max(v[1], v[4], v[7]) > PROP_MIN_Y) tri.push(v);
    }
  }
  const cells = new Map();
  for (const v of tri) {
    const x0 = Math.floor((Math.min(v[0], v[3], v[6]) - CLEAR) / CELL), x1 = Math.floor((Math.max(v[0], v[3], v[6]) + CLEAR) / CELL);
    const y0 = Math.floor((Math.min(v[1], v[4], v[7]) - CLEAR) / CELL), y1 = Math.floor((Math.max(v[1], v[4], v[7]) + CLEAR) / CELL);
    const z0 = Math.floor((Math.min(v[2], v[5], v[8]) - CLEAR) / CELL), z1 = Math.floor((Math.max(v[2], v[5], v[8]) + CLEAR) / CELL);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const k = x + ',' + y + ',' + z; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(v); }
  }
  GRID[g] = cells;
}
function ptTri(px, py, pz, v) {  // distance from a point to a triangle (Ericson, closest point)
  const ax = v[0], ay = v[1], az = v[2], abx = v[3] - ax, aby = v[4] - ay, abz = v[5] - az, acx = v[6] - ax, acy = v[7] - ay, acz = v[8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const cl = (x, y, z) => Math.hypot(px - x, py - y, pz - z);
  if (d1 <= 0 && d2 <= 0) return cl(ax, ay, az);
  const bpx = px - v[3], bpy = py - v[4], bpz = pz - v[5], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return cl(v[3], v[4], v[5]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const w = d1 / (d1 - d3); return cl(ax + abx * w, ay + aby * w, az + abz * w); }
  const cpx = px - v[6], cpy = py - v[7], cpz = pz - v[8], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cl(v[6], v[7], v[8]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return cl(ax + acx * w, ay + acy * w, az + acz * w); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return cl(v[3] + (v[6] - v[3]) * w, v[4] + (v[7] - v[4]) * w, v[5] + (v[8] - v[5]) * w); }
  const den = 1 / (va + vb + vc), b = vb * den, c = vc * den; return cl(ax + abx * b + acx * c, ay + aby * b + acy * c, az + abz * b + acz * c);
}
function segHits(g, ax, ay, az, bx, by, bz) {  // does the segment a-b cross a prop triangle? (Moller-Trumbore, grid cells along it)
  const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(L / (CELL / 2))), seen = new Set();
  for (let s = 0; s <= n; s++) {
    const x = ax + (bx - ax) * s / n, y = ay + (by - ay) * s / n, z = az + (bz - az) * s / n;
    const list = GRID[g].get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL) + ',' + Math.floor(z / CELL)); if (!list) continue;
    for (const v of list) {
      if (seen.has(v)) continue; seen.add(v);
      const dx = bx - ax, dy = by - ay, dz = bz - az, e1x = v[3] - v[0], e1y = v[4] - v[1], e1z = v[5] - v[2], e2x = v[6] - v[0], e2y = v[7] - v[1], e2z = v[8] - v[2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
      const iv = 1 / det, sx = ax - v[0], sy = ay - v[1], sz = az - v[2], u = (sx * px + sy * py + sz * pz) * iv; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * iv; if (w < 0 || u + w > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * iv; if (t >= 0 && t <= 1) return true;
    }
  }
  return false;
}
export function camOk(g, pts, n0, n1) {  // the ride camera path: clear of props by CAM_CLEAR, sees the kart, and the race's spring
  // arm stays at full length all along (cam_arm.js on the camera grid)
  const M = pts.length / 3 - 1, e = M * 3; let fx = pts[e] - pts[0], fy = pts[e + 1] - pts[1], fz = pts[e + 2] - pts[2]; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let nx = n0[0] + n1[0], ny = n0[1] + n1[1], nz = n0[2] + n1[2]; const d = nx * fx + ny * fy + nz * fz; nx -= fx * d; ny -= fy * d; nz -= fz * d; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  for (let q = 0; q <= M; q++) {
    const a = q * 3, cx = pts[a] - fx * R.camBack + nx * R.camUp, cy = pts[a + 1] - fy * R.camBack + ny * R.camUp, cz = pts[a + 2] - fz * R.camBack + nz * R.camUp;
    const list = GRID[g].get(Math.floor(cx / CELL) + ',' + Math.floor(cy / CELL) + ',' + Math.floor(cz / CELL));
    if (list) for (const v of list) if (ptTri(cx, cy, cz, v) < CAM_CLEAR) return false;
    const G2 = CAMG[g], kx = pts[a] + nx * R.camPivotUp, ky = pts[a + 1] + ny * R.camPivotUp, kz = pts[a + 2] + nz * R.camPivotUp;
    if (G2 && (camBlocked(G2, cx, cy, cz) || armReach(G2, kx, ky, kz, cx, cy, cz) < 1)) return false;
    if (segHits(g, pts[a] + nx * 0.003, pts[a + 1] + ny * 0.003, pts[a + 2] + nz * 0.003, cx, cy, cz)) return false;
  }
  return true;
}
export function nearest(g, pts) {  // least distance from the arc (inner part, as the game tests it: samples 2..M-2) to a prop
  let best = 1, M = pts.length / 3 - 1;
  for (let q = 2; q < M - 2; q++) {
    const a = q * 3, L = Math.hypot(pts[a + 3] - pts[a], pts[a + 4] - pts[a + 1], pts[a + 5] - pts[a + 2]), n = Math.max(1, Math.ceil(L / STEP));
    for (let s = 0; s < n; s++) {
      const f = s / n, x = pts[a] + (pts[a + 3] - pts[a]) * f, y = pts[a + 1] + (pts[a + 4] - pts[a + 1]) * f, z = pts[a + 2] + (pts[a + 5] - pts[a + 2]) * f;
      const list = GRID[g].get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL) + ',' + Math.floor(z / CELL)); if (!list) continue;
      for (const v of list) { const d = ptTri(x, y, z, v); if (d < best) best = d; }
    }
  }
  return best;
}
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
if (process.argv[1] && process.argv[1].endsWith('ride_picks.mjs')) {
  const picks = {}, report = []; let banned = 0;
  for (const g of Object.keys(RIDE_PICKS)) delete RIDE_PICKS[g];
  RIDE_PICKS.check = (g, lay, key, pts, n0, n1) => { if (nearest(g, pts) >= CLEAR && camOk(g, pts, n0, n1)) return false; banned++; return true; };
  for (const g of GLOBES) for (const layout of ['A', 'B']) {
    banned = 0;
    const race = createDomeRace({ track: g, layout, seed: 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'fair' });
    const rides = race.route.currents.map((c) => c.i + ':' + c.k + ':' + c.tr);
    (picks[g] ||= {})[layout] = { n: race.route.n, rides };
    report.push(`${g}/${layout}: ${rides.length} rides ${rides.join(' ')}, ${banned} arcs skipped: too close to a prop, or the ride camera would be (both layouts are prepared per race)`);
  }
  delete RIDE_PICKS.check;
  const body = Object.keys(picks).map((g) => `  ${g}: { ${Object.keys(picks[g]).map((l) => `${l}: ${JSON.stringify(picks[g][l]).replace(/"(\w+)":/g, '$1: ')}`).join(', ')} }`).join(',\n');
  writeFileSync(new URL('../ride_picks.js', import.meta.url), "// Generated by tools/ride_picks.mjs (b72): the snow-current rides of each globe and layout, chosen at least 5 mm clear of every\n// prop, as 'i:k:try' (route sample where the ride starts, where it lands, which arc height) with the route's sample count n.\n// Do not edit by hand: rerun the tool after any route, prop or ride setting change; python3 -I tools/ride_picks.py --check\n// (in the suite) fails when a built ride is too close to a prop or the list is stale.\nexport const RIDE_PICKS = {\n" + body + '\n};\n');
  console.log(report.join('\n'));
}
