// Track geometry shared by the game and the track checks (no three.js, runs in node too).
// A track is a closed curve in the "unrolled globe" plane: units of the floor radius (TRACK_CONFIG.unit),
// x right, z toward the front of the shelf. Radius <= ~0.94 is the floor; past it the road bends up a fillet
// and climbs the inside of the glass (the glass run): the unrolled radius is arc length along the globe's wall.
// Each control point is [x, z, h]: h lifts the road off the surface (bridges, jumps), in units.
import { TRACK_CONFIG as T } from './tracks.js';

// snow mound on the floor (matches game/tools/interiors.py floor_z), height above the base top at radius rho
export function mound(rho) {
  const p = T.mound;
  for (let i = 1; i < p.length; i++) if (rho <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (rho - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
  return p[p.length - 1][1];
}

// the wall profile: floor (the mound), then a fillet of radius filletR tangent to the mound's last slope and to
// the inside of the glass sphere, then the glass
const M = T.mound, k = M.length - 1, slope = (M[k][1] - M[k - 1][1]) / (M[k][0] - M[k - 1][0]);
const nl = Math.hypot(slope, 1), nx = -slope / nl, ny0 = 1 / nl;   // floor normal on the last mound segment
const centreAt = (rho) => [rho + T.filletR * nx, mound(rho) + T.filletR * ny0];
let lo = M[k - 1][0], hi = M[k][0];                                // bisect the floor point where the fillet touches
for (let i = 0; i < 60; i++) {
  const m = (lo + hi) / 2, c = centreAt(m);
  if (Math.hypot(c[0], c[1] - T.domeLift) < T.globeR - T.filletR) lo = m; else hi = m;
}
const sFloor = lo, [fx, fy] = centreAt(lo);
const a0 = Math.atan2(-ny0, -nx), a1 = Math.atan2(fy - T.domeLift, fx);  // fillet arc from the floor contact to the glass contact
const phiC = a1, sFillet = sFloor + T.filletR * (a1 - a0);
export const WALL = { sFloor, sFillet, phiC, fx, fy, a0 };

// closest point of the globe's drivable surface (floor, fillet, glass up to the top) to a world point:
// out = { x, y, z, nx, ny, nz, s, dist } where n points to the drivable side and dist is the signed height above it
export function surfaceAt(x, y, z, out) {
  const rho = Math.hypot(x, z), cx = rho > 1e-9 ? x / rho : 1, cz = rho > 1e-9 ? z / rho : 0;
  // floor candidate: straight down onto the mound
  let br = Math.min(rho, sFloor), by = mound(br), bn = [0, 1], bs = br, bd = Math.hypot(rho - br, y - by);
  // fillet candidate
  let a = Math.atan2(y - fy, rho - fx); if (a < a0) a = a0; if (a > phiC) a = phiC;
  let pr = fx + T.filletR * Math.cos(a), py = fy + T.filletR * Math.sin(a), d = Math.hypot(rho - pr, y - py);
  if (d < bd) { br = pr; by = py; bn = [-Math.cos(a), -Math.sin(a)]; bs = sFloor + T.filletR * (a - a0); bd = d; }
  // glass candidate
  let ph = Math.atan2(y - T.domeLift, rho); if (ph < phiC) ph = phiC; if (ph > Math.PI / 2) ph = Math.PI / 2;
  pr = T.globeR * Math.cos(ph); py = T.domeLift + T.globeR * Math.sin(ph); d = Math.hypot(rho - pr, y - py);
  if (d < bd) { br = pr; by = py; bn = [-Math.cos(ph), -Math.sin(ph)]; bs = sFillet + T.globeR * (ph - phiC); bd = d; }
  out.x = br * cx; out.y = by; out.z = br * cz; out.nx = bn[0] * cx; out.ny = bn[1]; out.nz = bn[0] * cz; out.s = bs;
  out.dist = (x - out.x) * out.nx + (y - out.y) * out.ny + (z - out.z) * out.nz;
  return out;
}

// meridian point at arc length s from the centre: [rho, y, normal rho, normal y] (normal points to the drivable side)
export function meridian(s) {
  // the floor: the mound's slope is gentle, so the road normal is straight up (raised roads and bridges stay smooth
  // across the mound's slope breaks)
  if (s <= sFloor) return [s, mound(s), 0, 1];
  if (s <= sFillet) {
    const a = a0 + (s - sFloor) / T.filletR;
    return [fx + T.filletR * Math.cos(a), fy + T.filletR * Math.sin(a), -Math.cos(a), -Math.sin(a)];
  }
  const phi = phiC + (s - sFillet) / T.globeR;
  return [T.globeR * Math.cos(phi), T.domeLift + T.globeR * Math.sin(phi), -Math.cos(phi), -Math.sin(phi)];
}

// meridian() into a caller's array (no allocation; per-step code); s past the top is held at the top
export const S_TOP = sFillet + T.globeR * (Math.PI / 2 - phiC);
export function meridianTo(s, out) {
  if (s <= sFloor) { out[0] = s; out[1] = mound(s); out[2] = 0; out[3] = 1; return out; }
  if (s <= sFillet) { const a = a0 + (s - sFloor) / T.filletR; out[0] = fx + T.filletR * Math.cos(a); out[1] = fy + T.filletR * Math.sin(a); out[2] = -Math.cos(a); out[3] = -Math.sin(a); return out; }
  const phi = phiC + (Math.min(s, S_TOP) - sFillet) / T.globeR;
  out[0] = T.globeR * Math.cos(phi); out[1] = T.domeLift + T.globeR * Math.sin(phi); out[2] = -Math.cos(phi); out[3] = -Math.sin(phi); return out;
}

// unrolled [x, z, h] (units) to world position and road normal
export function toWorld(x, z, h, outP, outN) {
  const s = Math.hypot(x, z) * T.unit, th = Math.atan2(z, x), c = Math.cos(th), sn = Math.sin(th);
  const [rho, y, nr, ny] = meridian(s), hw = h * T.unit;
  outP[0] = rho * c + hw * nr * c; outP[1] = y + hw * ny; outP[2] = rho * sn + hw * nr * sn;
  outN[0] = nr * c; outN[1] = ny; outN[2] = nr * sn;
}

// control points of one layout: A, or A with B's section swapped in
export function layoutPoints(track, layout) {
  if (layout === 'A') return track.A;
  const b = track.B;
  return track.A.slice(0, b.from + 1).concat(b.pts, track.A.slice(b.to));
}

// centripetal Catmull-Rom through closed control points, resampled every TRACK_CONFIG.step world units
export function buildLayout(track, layout) {
  const P = layoutPoints(track, layout), n = P.length, fine = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const d = (a, b) => Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
    const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < 40; k++) {
      const t = t1 + (t2 - t1) * k / 40, q = [0, 0, 0];
      for (let j = 0; j < 3; j++) {
        const a1 = (t1 - t) / t1 * p0[j] + t / t1 * p1[j], a2 = (t2 - t) / (t2 - t1) * p1[j] + (t - t1) / (t2 - t1) * p2[j];
        const a3 = (t3 - t) / (t3 - t2) * p2[j] + (t - t2) / (t3 - t2) * p3[j];
        const b1 = (t2 - t) / t2 * a1 + t / t2 * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
        q[j] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
      }
      fine.push(q);
    }
  }
  // world positions of the fine points, then resample by world arc length
  const W = fine.map((q) => { const p = [0, 0, 0], nn = [0, 0, 0]; toWorld(q[0], q[1], q[2], p, nn); return p; });
  const cum = [0];
  for (let i = 1; i <= W.length; i++) { const a = W[i - 1], b = W[i % W.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const length = cum[W.length], count = Math.round(length / T.step), step = length / count;
  const uv = new Float32Array(count * 3), pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), p = [0, 0, 0], nn = [0, 0, 0];
  for (let i = 0, j = 0; i < count; i++) {
    const want = i * step;
    while (cum[j + 1] < want) j++;
    const f = (want - cum[j]) / (cum[j + 1] - cum[j]), a = fine[j], b = fine[(j + 1) % fine.length];
    for (let k = 0; k < 3; k++) uv[i * 3 + k] = a[k] + (b[k] - a[k]) * f;
    toWorld(uv[i * 3], uv[i * 3 + 1], uv[i * 3 + 2], p, nn);
    pos.set(p, i * 3); nrm.set(nn, i * 3);
  }
  return { count, step, length, uv, pos, nrm, width: track.width * T.unit };
}
