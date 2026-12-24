// b103 set-pieces: one moving hazard per globe (owner 2026-12-20 picks G2; first: Snow Village's toy train). The sim part, no
// three.js: runs in node tests. The drawing is train_art.js. Values: race_config SET_PIECE.
import { SET_PIECE as SP, RACE as R, DOME as G } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { latAt, ROAD_HALF } from './road_shape.js';

const T = SP.train, F = SP.fire, W = SP.fireworks, H = SP.ghosts, I = SP.ice;
export const hasIce = (track) => SP.on && I.on && I.globe === track;
export const hasGhosts = (track) => SP.on && H.on && H.globe === track;
export const hasWorks = (track) => SP.on && W.on && W.globe === track;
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
    // the nose rolls out at twice a kart's top speed: shoved aside by place, but never sent off faster than its own boost limit
    // (cause: dome_sim_test village/B 2.59x / removed by: this cap / proof: its speed-cap line)
    const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), cap = TC.vMax * k.cl.top * R.boostCap; if (sp > cap) { const q = cap / sp; k.vel[0] *= q; k.vel[1] *= q; k.vel[2] *= q; }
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
// the route point nearest to a place on the floor (x, z)
function routeAt(rt, aim) { let best = 0, bd = 1e9; for (let i = 0; i < rt.n; i++) { const d = Math.hypot(rt.pos[i * 3] - aim[0], rt.pos[i * 3 + 2] - aim[1]); if (d < bd) { bd = d; best = i; } } return best; }
export const fireAt = (rt) => routeAt(rt, F.aim);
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
    fi.hits++; k.burnT = F.slowT; k.burnV = F.slow; if (i === race.player) emit(race, 'burn', i, -1);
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

// b107/b108: the player is on the road, `near` (from, to) before the first of these route points (none on the ceiling)
// FRAME-START
function playerNear(race, at, near) { const rt = race.route, q = race.karts[race.player]; if (rt.ceiling || q.finished) return false; const d = ((at[0] - q.ri + rt.n) % rt.n) * rt.step; return d >= near[0] && d <= near[1]; }
// FRAME-END

// ---------- b105 fireworks that land on the road (New Year's Eve) ----------
// phase 0 rest, 1 warning (rockets in the air, the landing spots lit), 2 bursts one after the other; side: the side of the first
// landing (+1: along normal x tangent), the next ones change sides; down: how many have landed
export function createWorks() { return { ph: 0, t: W.first, side: 1, hits: 0, blown: 0, runs: 0, down: 0 }; }
const WN = W.aim.length, WD = [W.wait, W.tell, W.gap * (WN - 1) + W.burn];
export const worksAt = (rt) => W.aim.map((a) => routeAt(rt, a));
// FRAME-START
export function sideOf(fw, j) { return j % 2 ? -fw.side : fw.side; }
// seconds until burst j starts (negative: burning since)
export function burstIn(fw, j) { return (fw.ph === 1 ? fw.t : fw.t - WD[2]) + W.gap * j; }
export function worksStep(race, dt, emit) {
  const fw = race.fireworks; if (race.phase === 'countdown') return;
  if (race.shake.phase && fw.ph !== 2) { fw.ph = 0; fw.t = Math.max(fw.t, W.afterShake); return; }
  fw.t -= dt;
  // rested: the rockets wait for the player to come near
  if (fw.ph === 0 && fw.t <= 0 && !playerNear(race, race.route.works, W.near)) { fw.t = 0; return; }
  if (fw.t <= 0) { fw.ph = (fw.ph + 1) % 3; fw.t += WD[fw.ph]; if (fw.ph === 1) { fw.runs++; fw.side = -fw.side; fw.down = 0; emit(race, 'rockets', -1, 0); } }
  if (fw.ph !== 2) return;
  while (fw.down < WN && burstIn(fw, fw.down) <= 0) { emit(race, 'burst', -1, fw.down); fw.down++; }
  if (race.route.ceiling) return;
  const rt = race.route, half = W.len / 2 / rt.step;
  for (let j = 0; j < fw.down; j++) {
    if (burstIn(fw, j) <= -W.burn) continue;
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0 || k.fireRun === fw.runs) continue;
      let d = (k.ri - rt.works[j] + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; if (Math.abs(d) > half) continue;
      if (latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) * sideOf(fw, j) < -W.past) continue;
      k.fireRun = fw.runs; if (k.surfT > 0) { fw.blown++; if (i === race.player) emit(race, 'fireBlown', i, -1); continue; }
      fw.hits++; k.burnT = W.slowT; k.burnV = W.slow; if (i === race.player) emit(race, 'burn', i, -1);
    }
  }
}
// a driver on the way to a landing spot, once they have had time to see it lit: where across the road to drive (0: no matter)
export function worksLane(race, k, sp) {
  const fw = race.fireworks; if (!fw.ph || (fw.ph === 1 && WD[1] - fw.t < k.react) || race.route.ceiling) return 0;
  const rt = race.route, v = Math.max(0.01, sp);
  for (let j = 0; j < WN; j++) {
    let d = (rt.works[j] - k.ri + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step; if (d < v * k.react - W.len / 2) continue; if (d > W.aiLook) return 0;
    // (they start for the next one early by their own reaction time: turning only once past it, they slid 24 mm on before the kart
    // moved over, and 7 in 10 were caught)
    // burnt out before they get there, or not yet landed when they are past: no matter, look at the next one
    const s = burstIn(fw, j); if ((d - W.len / 2) / v > s + W.burn + W.aiDoubt || (d + W.len / 2) / v < s - W.aiDoubt) continue;
    const ln = -sideOf(fw, j) * W.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * W.aiHold;
  }
  return 0;
}
// FRAME-END

// ---------- b107 ghosts that turn the lights down (Halloween) ----------
// phase 0 rest and wait for the player, 1 warning (they rise beside the road, the lights dip), 2 drifting across; side: where the first one rises (+1:
// along normal x tangent), the next ones on the other side; dark: seconds the player's lights stay out
export function createGhosts() { return { ph: 0, t: H.first, side: 1, hits: 0, blown: 0, runs: 0, dark: 0 }; }
const HN = H.aim.length, HD = [H.wait, H.tell, H.cross + H.later * (HN - 1)];
export const ghostsAt = (rt) => H.aim.map((a) => routeAt(rt, a));
// FRAME-START
// how far across ghost j is (-1 where it rose, 1 at the far side), `ahead` seconds from now
export function ghostU(gh, j, ahead) { const el = (gh.ph === 1 ? -gh.t : HD[2] - gh.t) + ahead - H.later * j; return Math.max(0, Math.min(1, el / H.cross)) * 2 - 1; }
export function ghostLat(gh, j, ahead) { return -sideOf(gh, j) * ghostU(gh, j, ahead) * H.reach; }
export function ghostsStep(race, dt, emit) {
  const gh = race.ghosts; if (gh.dark > 0) gh.dark -= dt; if (race.phase === 'countdown') return;
  if (race.shake.phase) gh.dark = 0;
  if (race.shake.phase && gh.ph !== 2) { gh.ph = 0; gh.t = Math.max(gh.t, H.afterShake); return; }
  gh.t -= dt;
  // rested: they wait for the player to come near (on the road, not up on the ceiling)
  if (gh.ph === 0 && gh.t <= 0) {
    if (!playerNear(race, race.route.ghosts, H.near)) { gh.t = 0; return; }
  }
  if (gh.t <= 0) { gh.ph = (gh.ph + 1) % 3; gh.t += HD[gh.ph]; if (gh.ph === 1) { gh.runs++; gh.side = -gh.side; emit(race, 'ghosts', -1, 0); } }
  if (gh.ph !== 2 || race.route.ceiling) return;
  const rt = race.route, half = H.along / rt.step;
  for (let j = 0; j < HN; j++) {
    const u = ghostU(gh, j, 0); if (u <= -1 || u >= 1) continue;
    const at = ghostLat(gh, j, 0);
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0 || k.fireRun === gh.runs) continue;
      let d = (k.ri - rt.ghosts[j] + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; if (Math.abs(d) > half) continue;
      if (Math.abs(latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) - at) > H.touch) continue;
      k.fireRun = gh.runs; if (k.surfT > 0) { gh.blown++; if (i === race.player) emit(race, 'fireBlown', i, -1); continue; }
      gh.hits++; k.burnT = H.slowT; k.burnV = H.slow; if (i === race.player) { gh.dark = H.darkT; emit(race, 'burn', i, -1); }
    }
  }
}
// a driver on the way to a ghost, once they have had time to see it: the side with more room when they get there (0: no matter)
export function ghostLane(race, k, sp) {
  const gh = race.ghosts; if (!gh.ph || (gh.ph === 1 && HD[1] - gh.t < k.react) || race.route.ceiling) return 0;
  const rt = race.route, v = Math.max(0.01, sp);
  for (let j = 0; j < HN; j++) {
    let d = (rt.ghosts[j] - k.ri + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step; if (d < v * k.react - H.along) continue; if (d > H.aiLook) return 0;
    const at = ghostLat(gh, j, Math.max(0, d) / v); if (Math.abs(at) > H.reach * 0.8) continue;
    // in the middle of the road just then: pass behind it
    const ln = (Math.abs(at) < 0.001 ? sideOf(gh, j) : -Math.sign(at)) * H.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * H.aiHold;
  }
  return 0;
}
// FRAME-END

// ---------- b108 sheets of bare ice on the road (the ice palace) ----------
// rt.iceK: how much ice lies on the road at each sample (0..1); rt.iceAt: where the sheets start; rt.iceN: samples in one
export function prepIce(rt) {
  const K = rt.iceK = new Float32Array(rt.n), w = rt.iceN = Math.round(I.len / rt.step), r = Math.max(1, I.ramp / rt.step); rt.iceAt = I.at.map((a) => routeAt(rt, a));
  for (const i of rt.iceAt) for (let j = 0; j <= w; j++) K[(i + j) % rt.n] = Math.min(1, j / r, (w - j) / r);
}
// FRAME-START
// the ice under a kart (0: none)
export function iceUnder(race, k) {
  const rt = race.route; if (!rt.iceK || rt.ceiling || k.air || k.hop || k.fl.m) return 0;
  const q = rt.iceK[k.ri]; return q > 0 && Math.abs(latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) <= ROAD_HALF ? q : 0;
}
// FRAME-END
