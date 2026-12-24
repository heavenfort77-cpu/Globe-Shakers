// b86 deep snow beside the road: the shape shared by the sim (slow-down, kart lift) and the drawing (road_snow.js).
// No three.js: runs in node tests too. Sizes in world units. Owner 2026-12-20 21:24 "slow areas beside the track",
// 21:41 "snow outside of track should pile higher", 23:12 road look B (festival colour per globe).
import { ROAD_SNOW as RS, BORDER as BD, SNOW_ROAD as SR } from './race_config.js';
import { surfaceAt, WALL } from './track_geom.js';

const S = {};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// road half width (border line less the inset)
export const ROAD_HALF = BD.side - RS.roadInset;
// bank height at distance d outside the road's edge, before the per-place factor
export function bankH(d) { const b = RS.bank; return b.h * smooth(b.start, b.start + b.rise, d) * (1 - smooth(b.width - b.fall, b.width, d)); }

// per route sample, per side (0: -B, 1: +B), per column across the bank: how much of the bank stands there (0..1):
// none near the fillet (snow lies on the floor only) and none where another part of the same route runs close by
// (crossings, hairpins), so the bank never buries a road. Built once per route (cached on the route object).
const CACHE = new Map();
export function prepBanks(rt) {
  if (rt.bankK) return rt.bankK;
  const ck = `${rt.n}:${rt.pos[0]}:${rt.pos[1]}:${rt.pos[2]}:${rt.pos[30]}`;
  if (CACHE.has(ck)) { rt.bankK = CACHE.get(ck); return rt.bankK; }
  const cols = RS.bank.cols, K = new Float32Array(rt.n * 2 * cols), clearR = ROAD_HALF + RS.bank.clear, ramp = RS.bank.clearRamp;
  const skip = Math.ceil(RS.selfSkip / rt.step), cell = RS.bank.width + ROAD_HALF + 0.004, g = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < rt.n; i++) { const k = key(rt.pos[i * 3], rt.pos[i * 3 + 1], rt.pos[i * 3 + 2]); if (!g.has(k)) g.set(k, []); g.get(k).push(i); }
  function nearOther(x, y, z, i0) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); let best = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = g.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
      for (const j of l) { const di = Math.abs(j - i0); if (Math.min(di, rt.n - di) < skip) continue;
        const d = Math.hypot(rt.pos[j * 3] - x, rt.pos[j * 3 + 1] - y, rt.pos[j * 3 + 2] - z); if (d < best) best = d; }
    }
    return best;
  }
  for (let i = 0; i < rt.n; i++) {
    const i3 = i * 3, nx = rt.nrm[i3], ny = rt.nrm[i3 + 1], nz = rt.nrm[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
    let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    surfaceAt(rt.pos[i3], rt.pos[i3 + 1], rt.pos[i3 + 2], S); const floorK = 1 - smooth(WALL.sFloor - RS.bank.floorFade, WALL.sFloor, S.s);
    for (let s = 0; s < 2; s++) for (let c = 0; c < cols; c++) {
      const o = (s ? 1 : -1) * (ROAD_HALF + RS.bank.width * c / (cols - 1));
      surfaceAt(rt.pos[i3] + bx * o, rt.pos[i3 + 1] + by * o, rt.pos[i3 + 2] + bz * o, S);
      const other = floorK > 0 ? nearOther(S.x, S.y, S.z, i) : 0;
      K[(i * 2 + s) * cols + c] = floorK * smooth(clearR, clearR + ramp, other);
    }
  }
  rt.bankK = K; CACHE.set(ck, K); return K;
}

// b99: the deep snow stretches of a route: rt.sdK depth share per sample (0 none), rt.sdL the clear line's place across the road.
// Placed where the road is on the floor, crosses nothing and bends least; the same places every race
export function prepStretches(rt, count) {
  if (rt.sdK) return;
  const n = rt.n, K = rt.sdK = new Float32Array(n), Lt = rt.sdL = new Float32Array(n), aim = rt.sdAim = new Uint8Array(n); rt.sdAt = [];
  const w = Math.round(SR.len / rt.step), cols = RS.bank.cols, bad = new Uint8Array(n), start = Math.round(SR.fromStart / rt.step), ride = Math.round(SR.fromRide / rt.step), apart = Math.round(SR.apart / rt.step);
  prepBanks(rt);
  for (let i = 0; i < n; i++) if (Math.min(i, n - i) < start || rt.bankK[i * 2 * cols] < 0.99 || rt.bankK[(i * 2 + 1) * cols] < 0.99) bad[i] = 1;
  if (rt.busy) for (const [a, l] of rt.busy) for (let d = -Math.round(SR.fromPiece / rt.step); d <= l + Math.round(SR.fromPiece / rt.step); d++) bad[(a + d + 2 * n) % n] = 1;
  for (const c of rt.currents) { const end = c.i + Math.round(c.D / rt.step); for (const m of [c.i, end]) for (let d = -ride; d <= ride; d++) bad[(m + d + n) % n] = 1; for (let m = c.i; m <= end; m++) bad[m % n] = 1; }
  // how far the road turns over a stretch starting at i (radians)
  const bendOf = (i) => { let t = 0; for (let j = i; j <= i + w; j++) { const a = (j % n) * 3, b = ((j + 1) % n) * 3; t += Math.acos(Math.min(1, rt.tan[a] * rt.tan[b] + rt.tan[a + 1] * rt.tan[b + 1] + rt.tan[a + 2] * rt.tan[b + 2])); } return t; };
  const turnOver = (i, len) => { let t = 0; for (let j = i + n; j <= i + n + len; j++) { const a = (j % n) * 3, b = ((j + 1) % n) * 3; t += Math.acos(Math.min(1, rt.tan[a] * rt.tan[b] + rt.tan[a + 1] * rt.tan[b + 1] + rt.tan[a + 2] * rt.tan[b + 2])); } return t; };
  const cand = [];
  for (let i = 0; i + w < n; i++) {
    let ok = true; for (let j = i; j <= i + w && ok; j++) if (bad[j]) ok = false;
    // b118: the road before it counts as well, so nobody meets it still coming out of a bend (ice and valentine: a driver 0.5 s late was
    // stuck in it in 23% of passes)
    // no calm place on a layout: no deep snow on it
    if (ok) { const q = turnOver(i - Math.round(SR.calm / rt.step), w + Math.round(SR.calm / rt.step)); if (q <= SR.turnMax) cand.push([q, i]); }
  }
  cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  rt.sdTurn = cand.length ? cand[0][0] : -1;
  for (const [, i] of cand) { if (rt.sdAt.length >= count) break; if (rt.sdAt.every((q) => { const d = Math.abs(q - i); return Math.min(d, n - d) >= apart; })) rt.sdAt.push(i); }
  const r = SR.ramp / SR.len;
  // rivals line up on the approach already (sdAim: aim along sdL here)
  // the lane sweeps against the bend's turn (sg), so the short way round lies in the snow at one end only; in a sharp bend
  // (over SR.sharp) it runs down the middle: swept either way there, the snow cost 12% or 58% (valentine)
  const ap = Math.round(SR.aiLineUp / rt.step), sgn = rt.sdAt.map((i) => { const a = i * 3, b = ((i + w) % n) * 3, N = rt.nrm, T = rt.tan; return Math.sign((N[a + 1] * T[a + 2] - N[a + 2] * T[a + 1]) * T[b] + (N[a + 2] * T[a] - N[a] * T[a + 2]) * T[b + 1] + (N[a] * T[a + 1] - N[a + 1] * T[a]) * T[b + 2]) || 1; });
  rt.sdAt.forEach((i, q) => { sgn[q] = bendOf(i) > SR.sharp ? 0 : -sgn[q]; });
  rt.sdAt.forEach((i, q) => { for (let j = -ap; j <= w; j++) { const m = (i + j + n) % n; aim[m] = 1; if (j < 0) Lt[m] = SR.swing * sgn[q]; } });
  rt.sdAt.forEach((i, q) => { for (let j = 0; j <= w; j++) { const u = j / w; K[(i + j) % n] = smooth(0, r, u) * (1 - smooth(1 - r, 1, u)); Lt[(i + j) % n] = SR.swing * sgn[q] * Math.cos(u * Math.PI); } });
}
// snow height on the road at sample i, lat across it
export function stretchAt(rt, i, lat) {
  const k = rt.sdK ? rt.sdK[i] : 0; if (k <= 0 || Math.abs(lat) > ROAD_HALF) return 0;
  return SR.h * k * smooth(SR.lineHalf, SR.lineHalf + SR.lineEdge, Math.abs(lat - rt.sdL[i]));
}

// snow height (world units) under a point lat across the route at sample i (lat: signed, along nrm x tan)
export function snowAt(rt, i, lat) {
  const d = Math.abs(lat) - ROAD_HALF; if (d <= 0 || d >= RS.bank.width) return 0;
  const cols = RS.bank.cols, f = d / RS.bank.width * (cols - 1), c = Math.floor(f), u = f - c, base = (i * 2 + (lat > 0 ? 1 : 0)) * cols;
  const k = rt.bankK[base + c] * (1 - u) + rt.bankK[base + Math.min(cols - 1, c + 1)] * u;
  return bankH(d) * k;
}

// b117: how far off every part of the road a point is: 0 on it (or just beside it), 1 well away from it. Only looked for when the
// point is outside the road at its own sample; the nearest point of the whole route counts, so another strand is road too
export function offRoad(rt, i, x, y, z) {
  const F = RS.far; if (Math.abs(latAt(rt, i, x, y, z)) <= ROAD_HALF + F.start) return 0;
  const P = rt.pos; let best = 1; for (let j = 0; j < rt.n; j += F.stride) { const a = j * 3, dx = P[a] - x, dy = P[a + 1] - y, dz = P[a + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
  return smooth(F.start, F.full, Math.sqrt(best) - ROAD_HALF);
}

// b119: at a crossing, whether a point lies on the other strand's road (within r of its middle); i: the point's own sample
export function onOther(rt, i, x, y, z, r) {
  if (!rt.cross2 || rt.cross2.length < 2) return false; const n = rt.n, P = rt.pos, near = (a, b) => Math.min(Math.abs(a - b), n - Math.abs(a - b));
  for (const c of rt.cross2) { if (near(c, i) < 40) continue; if (!rt.cross2.some((o) => near(o, i) < 40)) return false; for (let j = c - 30; j <= c + 30; j++) { const a = ((j + n) % n) * 3; if (Math.hypot(P[a] - x, P[a + 1] - y, P[a + 2] - z) < r) return true; } }
  return false;
}

// signed distance of a world point across the route at sample i
export function latAt(rt, i, x, y, z) {
  const i3 = i * 3, nx = rt.nrm[i3], ny = rt.nrm[i3 + 1], nz = rt.nrm[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
  const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, bl = Math.hypot(bx, by, bz) || 1;
  return ((x - rt.pos[i3]) * bx + (y - rt.pos[i3 + 1]) * by + (z - rt.pos[i3 + 2]) * bz) / bl;
}
