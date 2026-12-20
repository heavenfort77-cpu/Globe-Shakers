// b86 deep snow beside the road: the shape shared by the sim (slow-down, kart lift) and the drawing (road_snow.js).
// No three.js: runs in node tests too. Sizes in world units. Owner 2026-12-20 21:24 "slow areas beside the track",
// 21:41 "snow outside of track should pile higher", 23:12 road look B (festival colour per globe).
import { ROAD_SNOW as RS, BORDER as BD } from './race_config.js';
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

// snow height (world units) under a point lat across the route at sample i (lat: signed, along nrm x tan)
export function snowAt(rt, i, lat) {
  const d = Math.abs(lat) - ROAD_HALF; if (d <= 0 || d >= RS.bank.width) return 0;
  const cols = RS.bank.cols, f = d / RS.bank.width * (cols - 1), c = Math.floor(f), u = f - c, base = (i * 2 + (lat > 0 ? 1 : 0)) * cols;
  const k = rt.bankK[base + c] * (1 - u) + rt.bankK[base + Math.min(cols - 1, c + 1)] * u;
  return bankH(d) * k;
}

// signed distance of a world point across the route at sample i
export function latAt(rt, i, x, y, z) {
  const i3 = i * 3, nx = rt.nrm[i3], ny = rt.nrm[i3 + 1], nz = rt.nrm[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
  const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, bl = Math.hypot(bx, by, bz) || 1;
  return ((x - rt.pos[i3]) * bx + (y - rt.pos[i3 + 1]) * by + (z - rt.pos[i3 + 2]) * bz) / bl;
}
