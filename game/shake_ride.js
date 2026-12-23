// b97 the Globe Shake as a real ceiling ride (owner 2026-12-24 05:15 "yes": every kart is carried up along a clear path, races
// upside down for about 5 seconds, then drops onto the changed track). Cause it replaces: the old lift was a weak pull (0.01
// u/s2): 0 of 322 karts reached the ceiling, 248 stayed under 5 cm. Logic only (no three, no allocation in a race).
// Up: each kart leaves the road at the first spot with open sky (sky_picks.js) in the last part of the warning, at the latest
// when it ends. Ceiling: race.route becomes the twin of the same route on the dome: same points, gates and order, so driving,
// rivals, gates and places go on. Down: the layout swaps; every kart keeps its exact share of the lap.
import { WALL, meridian } from './track_geom.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { DOME as G } from './race_config.js';
import { SKY_PICKS } from './sky_picks.js';

const TOP = WALL.sFillet + TC.globeR * (Math.PI / 2 - WALL.phiC);
// the twin of a route on the dome: each point goes to the same direction from the middle, as far from the dome's top along
// the glass as it lies from the floor's middle along the ground (x ceilScale)
export function ceilingTwin(rt) {
  // a road that climbs the glass (Easter) is drawn in, so no point of its twin hangs lower than ceilReach from the dome's top
  let far = 0; for (let i = 0; i < rt.n; i++) far = Math.max(far, rt.s[i]); const scale = Math.min(G.ceilScale, G.ceilReach / far);
  const n = rt.n, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tan = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const i3 = i * 3, th = Math.atan2(rt.pos[i3 + 2], rt.pos[i3]), c = Math.cos(th), z = Math.sin(th); s[i] = TOP - rt.s[i] * scale; const m = meridian(s[i]);
    pos[i3] = m[0] * c; pos[i3 + 1] = m[1]; pos[i3 + 2] = m[0] * z; nrm[i3] = m[2] * c; nrm[i3 + 1] = m[3]; nrm[i3 + 2] = m[2] * z;
  }
  let L = 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + n - 1) % n) * 3, b = ((i + 1) % n) * 3, i3 = i * 3; let x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2]; const d = x * nrm[i3] + y * nrm[i3 + 1] + z * nrm[i3 + 2];
    x -= d * nrm[i3]; y -= d * nrm[i3 + 1]; z -= d * nrm[i3 + 2]; const l = Math.hypot(x, y, z) || 1; tan[i3] = x / l; tan[i3 + 1] = y / l; tan[i3 + 2] = z / l;
    L += Math.hypot(pos[b] - pos[i3], pos[b + 1] - pos[i3 + 1], pos[b + 2] - pos[i3 + 2]);
  }
  return { n, step: L / n, L, pos, nrm, tan, gates: rt.gates, s, th: rt.th, currents: [], room: rt.room, ceiling: true };
}
// ways to fly: 1 straight (height leads); 2.. first out sideways by R in one of 8 directions, low, then up (out from under
// a string of lanterns or a roof)
export const WAYS = [null, [0, 0]]; for (const r of [0.02, 0.035, 0.055]) for (let d = 0; d < 8; d++) WAYS.push([Math.cos(d * Math.PI / 4) * r, Math.sin(d * Math.PI / 4) * r]);
// the way open per route point (0 = none), from sky_picks.js ('up' to leave the road, 'down' to land on it); no list or a stale one: all open
export function skyOf(id, layout, n) {
  if (SKY_PICKS.making) return { up: new Uint8Array(n).fill(1), down: new Uint8Array(n).fill(1) };
  const p = (SKY_PICKS[id] || {})[layout], un = (t) => { const a = new Uint8Array(n); let i = 0; for (const m of t.matchAll(/([0-9]+)([a-z.])/g)) for (let j = 0; j < +m[1]; j++) a[i++] = m[2] === '.' ? 0 : m[2].charCodeAt(0) - 96; return a; };
  return p && p.n === n ? { up: un(p.up), down: un(p.down) } : { up: new Uint8Array(n).fill(1), down: new Uint8Array(n).fill(1), stale: true };
}
// per kart: m 0 not flying, 1 going up, 2 coming down
export function createFlight() { return { m: 0, t: 0, T: 1, lead: 1, bx: 0, bz: 0, i0: 0, i1: 0, sp: 0, p0: [0, 0, 0], p1: [0, 0, 0], q0: [0, 0, 0, 1], q1: [0, 0, 0, 1] }; }
const X = [0, 0, 0], NN = [0, 1, 0], FF = [0, 0, 1], QT = [0, 0, 0, 1];

// FRAME-START
// a kart's frame (side, up = n, ahead = f) as a quaternion
function frameQuat(n, f, q) {
  const xx = n[1] * f[2] - n[2] * f[1], xy = n[2] * f[0] - n[0] * f[2], xz = n[0] * f[1] - n[1] * f[0], tr = xx + n[1] + f[2];
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q[3] = 0.25 / s; q[0] = (n[2] - f[1]) * s; q[1] = (f[0] - xz) * s; q[2] = (xy - n[0]) * s; }
  else if (xx > n[1] && xx > f[2]) { const s = 2 * Math.sqrt(1 + xx - n[1] - f[2]); q[3] = (n[2] - f[1]) / s; q[0] = 0.25 * s; q[1] = (n[0] + xy) / s; q[2] = (f[0] + xz) / s; }
  else if (n[1] > f[2]) { const s = 2 * Math.sqrt(1 + n[1] - xx - f[2]); q[3] = (f[0] - xz) / s; q[0] = (n[0] + xy) / s; q[1] = 0.25 * s; q[2] = (f[1] + n[2]) / s; }
  else { const s = 2 * Math.sqrt(1 + f[2] - xx - n[1]); q[3] = (xy - n[0]) / s; q[0] = (f[0] + xz) / s; q[1] = (f[1] + n[2]) / s; q[2] = 0.25 * s; }
}
// place and frame at share u (0-1) of a flight: height leads on the way up and trails on the way down (never through a
// neighbouring roof); along the glass both go together, so the path stays inside the globe. The frame rolls over smoothly
export function flightAt(fl, u, p, n, f) {
  const e = u * u * (3 - 2 * u), up = fl.m === 1, a = up ? 1 - (1 - e) ** 2 : e * e, h = e + (a - e) * fl.lead, w = up ? e * e * fl.lead + e * (1 - fl.lead) : (1 - (1 - e) ** 2) * fl.lead + e * (1 - fl.lead);
  if (fl.bx || fl.bz) { const c = up ? e : 1 - e, b = 6.75 * c * (1 - c) * (1 - c), y = c * c * (1.6 - 0.6 * c); p[0] = fl.p0[0] + (fl.p1[0] - fl.p0[0]) * e + fl.bx * b; p[2] = fl.p0[2] + (fl.p1[2] - fl.p0[2]) * e + fl.bz * b; p[1] = fl.p0[1] + (fl.p1[1] - fl.p0[1]) * (up ? y : 1 - y); }
  else { p[0] = fl.p0[0] + (fl.p1[0] - fl.p0[0]) * w; p[1] = fl.p0[1] + (fl.p1[1] - fl.p0[1]) * h; p[2] = fl.p0[2] + (fl.p1[2] - fl.p0[2]) * w; }
  // never through the glass
  const gy = p[1] - TC.domeLift, gr = Math.hypot(p[0], gy, p[2]); if (gr > TC.globeR) { const c = TC.globeR / gr; p[0] *= c; p[2] *= c; p[1] = TC.domeLift + gy * c; }
  const A = fl.q0, B = fl.q1; let d = A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3]; const sg = d < 0 ? -1 : 1; d = Math.min(1, d * sg);
  const o = Math.acos(d), so = Math.sin(o), wa = so < 1e-4 ? 1 - e : Math.sin((1 - e) * o) / so, wb = (so < 1e-4 ? e : Math.sin(e * o) / so) * sg;
  for (let i = 0; i < 4; i++) QT[i] = A[i] * wa + B[i] * wb;
  const l = Math.hypot(QT[0], QT[1], QT[2], QT[3]) || 1, x = QT[0] / l, y = QT[1] / l, z = QT[2] / l, s = QT[3] / l;
  n[0] = 2 * (x * y - z * s); n[1] = 1 - 2 * (x * x + z * z); n[2] = 2 * (y * z + x * s); f[0] = 2 * (x * z + y * s); f[1] = 2 * (y * z - x * s); f[2] = 1 - 2 * (x * x + y * y);
}
// start a flight from place p, frame n, f to point i1 of route `to`, lat beside its middle
export function setFlight(fl, m, T, p, n, f, to, i1, lat, onGlass, way = 1) {
  const i3 = i1 * 3; fl.m = m; fl.t = 0; fl.T = T; fl.lead = onGlass ? 0 : 1; fl.bx = way > 1 ? WAYS[way][0] : 0; fl.bz = way > 1 ? WAYS[way][1] : 0; fl.i1 = i1;
  for (let a = 0; a < 3; a++) { fl.p0[a] = p[a]; NN[a] = to.nrm[i3 + a]; FF[a] = to.tan[i3 + a]; }
  X[0] = NN[1] * FF[2] - NN[2] * FF[1]; X[1] = NN[2] * FF[0] - NN[0] * FF[2]; X[2] = NN[0] * FF[1] - NN[1] * FF[0];
  for (let a = 0; a < 3; a++) fl.p1[a] = to.pos[i3 + a] + X[a] * lat;
  frameQuat(n, f, fl.q0); frameQuat(NN, FF, fl.q1);
}
// share of the lap driven (0-1), from the next gate and the nearest route point; and the route point at a share of a lap
export function lapShare(rt, gate, ri) {
  const g = rt.gates, ng = g.length, a = g[(gate - 1 + ng) % ng], b = g[gate], n = rt.n, span = (b - a + n) % n || n; let d = (ri - a + n) % n; if (d > span) d = d < (n + span) / 2 ? span : 0;
  return ((gate === 0 ? ng : gate) - 1 + d / span) / ng;
}
export function atShare(rt, share, out) {
  const g = rt.gates, ng = g.length, G1 = Math.min(ng - 1e-6, Math.max(0, share * ng)), k = Math.floor(G1), a = g[k], b = g[(k + 1) % ng], n = rt.n, span = (b - a + n) % n || n;
  out.gate = (k + 1) % ng; out.ri = Math.round(a + (G1 - k) * span) % n;
}
// FRAME-END
