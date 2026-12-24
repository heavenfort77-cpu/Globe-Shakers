// b103 set-pieces: one moving hazard per globe (owner 2026-12-20 picks G2; first: Snow Village's toy train). The sim part, no
// three.js: runs in node tests. The drawing is train_art.js. Values: race_config SET_PIECE.
import { SET_PIECE as SP, RACE as R, DOME as G } from './race_config.js';
import { latAt } from './road_shape.js';

const T = SP.train, F = SP.fire;
export const hasFire = (track) => SP.on && F.on && F.globe === track;
export const hasTrain = (track) => SP.on && T.on && T.globe === track;
// phase 0 parked, 1 warning (whistle, lamps), 2 rolling out, 3 across the road, 4 backing up; off: how far out (world units)
export function createTrain() { return { ph: 0, t: T.first, off: 0, v: 0, hits: 0, runs: 0 }; }
const DUR = [T.wait, T.tell, T.out, T.hold, T.back];
// where the road crosses the rails, and which route points a rival looks at before it
export function crossingOf(rt) {
  let best = -1, bd = 1e9;
  for (let i = 0; i < rt.n; i++) { const d = Math.hypot(rt.pos[i * 3] - T.crossX, rt.pos[i * 3 + 2] - T.z); if (d < bd) { bd = d; best = i; } }
  // which side of the road lies past the train's nose (+1: along normal x tangent)
  const a = best * 3; rt.crossSide = Math.sign(rt.nrm[a + 1] * rt.tan[a + 2] - rt.nrm[a + 2] * rt.tan[a + 1]) || 1;
  return best;
}
// FRAME-START
export function trainStep(race, dt, emit) {
  const tr = race.train; if (race.phase === 'countdown') return;
  // no new run while a Globe Shake is on or the karts fly; one already out backs up as usual
  if (tr.ph === 0 && race.shake.phase) { tr.t = Math.max(tr.t, T.afterShake); return; }
  tr.t -= dt;
  if (tr.t <= 0) { tr.ph = (tr.ph + 1) % 5; tr.t += DUR[tr.ph]; if (tr.ph === 1) { tr.runs++; emit(race, 'train', -1, 1); } else if (tr.ph === 2) emit(race, 'train', -1, 2); }
  const u = 1 - Math.max(0, tr.t) / DUR[tr.ph], e = u * u * (3 - 2 * u), was = tr.off;
  tr.off = T.reach * (tr.ph === 2 ? e : tr.ph === 3 ? 1 : tr.ph === 4 ? 1 - e : 0); tr.v = (tr.off - was) / dt;
}
// karts against the train's box, wherever it stands: pushed out the short way, the speed into it is lost (some comes back)
export function trainHit(race, emit) {
  const tr = race.train, x0 = T.x0 + tr.off - T.pad, x1 = T.x1 + tr.off + T.pad, z0 = T.z - T.halfZ - T.pad, z1 = T.z + T.halfZ + T.pad;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i], p = k.p; if (k.putT > 0 || k.hop || k.fl.m || p[1] > T.h || race.route.ceiling) continue;
    if (p[0] <= x0 || p[0] >= x1 || p[2] <= z0 || p[2] >= z1) continue;
    const a = p[0] - x0, b = x1 - p[0], c = p[2] - z0, d = z1 - p[2], m = Math.min(a, b, c, d), ax = m === a || m === b ? 0 : 2, sg = m === b || m === d ? 1 : -1;
    p[ax] += sg * m; const vb = ax === 0 ? tr.v : 0, into = (k.vel[ax] - vb) * sg;
    if (into < 0) k.vel[ax] = vb - into * T.bounce;
    if (race.t - k.lastHitT > R.hitGap) { k.propHits++; tr.hits++; if (tr.ph && i === race.player) emit(race, 'trainHit', i, Math.min(150, Math.round(-into / R.vMaxRef * 100))); }
    k.lastHitT = race.t; k.trainFix = true;
  }
}
// a driver who sees the train coming and would meet it: true (dome_sim: some lift off, some swing round). They judge it only once they have had time to see it
export function trainWait(race, k, sp) {
  const tr = race.train; if (!tr.ph || k.air || race.route.cross === undefined) return false;
  if (tr.ph === 1 && DUR[1] - tr.t < k.react) return false;
  const rt = race.route, d = ((rt.cross - k.ri + rt.n) % rt.n) * rt.step; if (d > T.aiLook || d < T.aiStop * 0.4) return false;
  // clear of the road again before they get there, or past before it reaches the road: drive on
  const to = (d - T.aiStop) / Math.max(0.01, sp), through = (d + T.aiStop) / Math.max(0.01, sp);
  const till = tr.ph === 1 ? tr.t + DUR[2] * 0.5 : tr.ph === 2 ? Math.max(0, tr.t - DUR[2] * 0.5) : 0;
  const free = tr.ph === 4 ? tr.t - DUR[4] * 0.5 : tr.t + (tr.ph < 3 ? DUR[3] + (tr.ph < 2 ? DUR[2] : 0) : 0) + DUR[4] * 0.5;
  return through > till && to < free;
}
// FRAME-END

// ---------- b104 the dragon's fire (Lunar New Year) ----------
// phase 0 rest, 1 warning (smoke, eyes, the glow on the road), 2 fire; side: which side of the road burns (+1: along normal x
// tangent), the other one every time
export function createFire() { return { ph: 0, t: F.first, side: 1, hits: 0, blown: 0, runs: 0 }; }
const FD = [F.wait, F.tell, F.burn];
export function fireAt(rt) { let best = 0, bd = 1e9; for (let i = 0; i < rt.n; i++) { const d = Math.hypot(rt.pos[i * 3] - F.aim[0], rt.pos[i * 3 + 2] - F.aim[1]); if (d < bd) { bd = d; best = i; } } return best; }
// FRAME-START
export function fireStep(race, dt, emit) {
  const fi = race.fire; if (race.phase === 'countdown') return;
  if (race.shake.phase && fi.ph !== 2) { fi.ph = 0; fi.t = Math.max(fi.t, F.afterShake); return; }
  fi.t -= dt;
  if (fi.t <= 0) { fi.ph = (fi.ph + 1) % 3; fi.t += FD[fi.ph]; if (fi.ph === 1) { fi.runs++; fi.side = -fi.side; } if (fi.ph) emit(race, 'fire', -1, fi.ph); }
  if (fi.ph !== 2 || race.route.ceiling) return;
  const rt = race.route, half = F.len / 2 / rt.step;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0 || k.fireRun === fi.runs) continue;
    let d = (k.ri - rt.fire + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; if (Math.abs(d) > half) continue;
    if (latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) * fi.side < -F.past) continue;
    k.fireRun = fi.runs; if (k.surfT > 0) { fi.blown++; if (i === race.player) emit(race, 'fireBlown', i, -1); continue; }
    fi.hits++; k.burnT = F.slowT; if (i === race.player) emit(race, 'burn', i, -1);
  }
}
// a driver on the way to it, once they have had time to see the glow: where across the road to drive (0: no matter)
export function fireLane(race, k, sp) {
  const fi = race.fire; if (!fi.ph || (fi.ph === 1 && FD[1] - fi.t < k.react) || race.route.ceiling) return 0;
  const rt = race.route, d = ((rt.fire - k.ri + rt.n) % rt.n) * rt.step; if (d > F.aiLook) return 0;
  // over before they get there: drive on
  const to = (d - F.len / 2) / Math.max(0.01, sp), left = fi.ph === 1 ? fi.t + FD[2] : fi.t; return to > left ? 0 : -fi.side * F.lane;
}
// FRAME-END
