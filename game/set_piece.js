// b103 set-pieces: one moving hazard per globe (owner 2026-12-20 picks G2; first: Snow Village's toy train). The sim part, no
// three.js: runs in node tests. The drawing is train_art.js. Values: race_config SET_PIECE.
import { SET_PIECE as SP, RACE as R, DOME as G } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { latAt, ROAD_HALF } from './road_shape.js';

const T = SP.train, F = SP.fire, W = SP.fireworks, H = SP.ghosts, I = SP.ice, C = SP.belts, U = SP.puddles, E = SP.eggs;
export const hasPuddles = (track) => SP.on && U.on && U.globe === track;
export const hasEggs = (track) => SP.on && E.on && E.globe === track;
export const hasBelts = (track) => SP.on && C.on && C.globe === track;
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
export function trainHit(race, dt, emit) {
  const tr = race.train, x0 = T.x0 + tr.off - T.pad, x1 = T.x1 + tr.off + T.pad, z0 = T.z - T.halfZ - T.pad, z1 = T.z + T.halfZ + T.pad;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i], p = k.p; if (k.putT > 0 || k.hop || k.fl.m || p[1] > T.h || race.route.ceiling) continue;
    if (p[0] <= x0 || p[0] >= x1 || p[2] <= z0 || p[2] >= z1) continue;
    // b117: near its nose a kart is steered round it and keeps rolling (it stopped dead: slowest 6% of top speed)
    if (x1 - p[0] < T.round) { p[0] += Math.min(x1 - p[0], TC.vMax * T.roundV * dt); if (k.vel[0] < 0) k.vel[0] = 0; k.vel[1] *= T.roundKeep; k.vel[2] *= T.roundKeep; if (race.t - k.lastHitT > R.hitGap) { k.propHits++; tr.hits++; if (tr.ph && i === race.player) emit(race, 'trainHit', i, 30); } k.lastHitT = race.t; k.trainFix = true; continue; }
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
  // b117: rested, it waits for the player to come near
  if (fi.ph === 0 && fi.t <= 0 && !playerNear(race, [race.route.fire], F.near)) { fi.t = 0; return; }
  if (fi.t <= 0) { fi.ph = (fi.ph + 1) % 3; fi.t += FD[fi.ph]; if (fi.ph === 1) { fi.runs++; fi.side = -fi.side; } if (fi.ph) emit(race, 'fire', -1, fi.ph); }
  if (fi.ph !== 2 || race.route.ceiling) return;
  const rt = race.route, half = F.len / 2 / rt.step;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue;
    let d = (k.ri - rt.fire + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; const hit = k.fireRun === fi.runs; meets(race, k, fi.runs, Math.abs(d) <= half, hit, emit); if (hit || Math.abs(d) > half) continue;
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
  const to = (d - F.len / 2) / Math.max(0.01, sp), left = fi.ph === 1 ? fi.t + FD[2] : fi.t; return to > left ? 0 : (k.i !== race.player && misses(k.i, fi.runs, F.aiMiss) ? fi.side : -fi.side) * F.lane;
}
// FRAME-END

// b117: a kart beside a live hazard (inside) has met it; past it without a touch it has dodged it and gets some BOOST. id: this hazard, this
// run (never 0)
// FRAME-START
function meets(race, k, id, inside, hit, emit) {
  if (inside) { k.meet = id; return; }
  if (k.meet !== id) return; k.meet = 0; if (hit || k.air || k.putT > 0) return;
  race.dodges++; k.surf = Math.min(G.surfMax, k.surf + SP.dodge.surf * k.pk.fill); if (k.i === race.player) emit(race, 'dodge', k.i, -1);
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
      const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue;
      let d = (k.ri - rt.works[j] + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; const hit = k.fireRun === fw.runs; meets(race, k, fw.runs * 8 + j, Math.abs(d) <= half, hit, emit); if (hit || Math.abs(d) > half) continue;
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
    const ln = (k.i !== race.player && misses(k.i + j * 11, fw.runs, W.aiMiss) ? 1 : -1) * sideOf(fw, j) * W.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * W.aiHold;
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
// b117: it peeks out over its own side of the road and slips back (it drifted right across: 7 mm free beside it)
export function ghostLat(gh, j, ahead) { return sideOf(gh, j) * (H.reach - (H.reach - H.peek) * Math.cos(ghostU(gh, j, ahead) * Math.PI / 2)); }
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
      const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue;
      let d = (k.ri - rt.ghosts[j] + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; const hit = k.fireRun === gh.runs; meets(race, k, gh.runs * 8 + j, Math.abs(d) <= half && Math.abs(at) < ROAD_HALF, hit, emit); if (hit || Math.abs(d) > half) continue;
      if (Math.abs(latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) - at) > H.touch) continue;
      k.fireRun = gh.runs; if (k.surfT > 0) { gh.blown++; if (i === race.player) emit(race, 'fireBlown', i, -1); continue; }
      gh.hits++; k.burnT = H.slowT; k.burnV = H.slow; if (i === race.player) { gh.dark = H.darkT; emit(race, 'burn', i, -1); }
    }
  }
}
// a driver on the way to a ghost, once they have had time to see it: the free side when they get there (0: no matter)
export function ghostLane(race, k, sp) {
  const gh = race.ghosts; if (!gh.ph || (gh.ph === 1 && HD[1] - gh.t < k.react) || race.route.ceiling) return 0;
  const rt = race.route, v = Math.max(0.01, sp);
  for (let j = 0; j < HN; j++) {
    let d = (rt.ghosts[j] - k.ri + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step; if (d < v * k.react - H.along) continue; if (d > H.aiLook) return 0;
    const at = ghostLat(gh, j, Math.max(0, d) / v); if (Math.abs(at) > H.reach * 0.8) continue;
    // in the middle of the road just then: pass behind it
    const ln = (k.i !== race.player && misses(k.i + j * 11, gh.runs, H.aiMiss) ? 1 : -1) * sideOf(gh, j) * H.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * H.aiHold;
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

// ---------- b109 conveyor belts (the toy workshop) ----------
// side: which half of the road runs forward (+1: along normal x tangent); warn: about to swap; t: seconds left; m: how fast the
// belts run (1 full, 0 standing); since: seconds since the lamps last changed
export function createBelts() { return { side: 1, warn: false, t: C.run, m: 1, since: 9, swaps: 0, good: 0, bad: 0 }; }
export const beltsAt = (rt) => C.at.map((a) => routeAt(rt, a));
// FRAME-START
// which stretch of belts route sample i lies in (-1: none)
function beltOf(rt, i) { if (!rt.belts || rt.ceiling) return -1; const w = C.len / rt.step; for (let j = 0; j < rt.belts.length; j++) if ((i - rt.belts[j] + rt.n) % rt.n <= w) return j; return -1; }
// the side to be on: the one running forward, or, once the lamps blink, the one about to
export function goodSide(b) { return b.warn ? -b.side : b.side; }
export function beltsStep(race, dt, emit) {
  const b = race.belts; if (race.phase === 'countdown') return;
  b.t -= dt; b.since += dt;
  if (b.t <= 0) { b.warn = !b.warn; b.since = 0; if (b.warn) b.t += C.tell; else { b.side = -b.side; b.t += C.run; b.swaps++; } emit(race, 'belts', -1, b.warn ? 1 : 0); }
  b.m = b.warn ? Math.min(1, b.t / C.tell * 1.4) : Math.min(1, b.since / C.start);
  const rt = race.route; if (rt.ceiling) return;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i]; k.belt = 0; if (k.air || k.hop || k.fl.m || k.putT > 0 || beltOf(rt, k.ri) < 0) continue;
    const lat = latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]); if (Math.abs(lat) > ROAD_HALF || Math.abs(lat) < C.seam) continue;
    const on = lat * b.side > 0 ? 1 : -1; if (on > 0) b.good += dt; else b.bad += dt;
    if (on < 0 && k.surfT > 0) continue;
    // the belt carries the kart along the road; its own speed stays its own
    k.belt = on * b.m; const v = (on > 0 ? C.fwd : -C.back) * b.m * TC.vMax * dt, a = k.ri * 3;
    k.p[0] += rt.tan[a] * v; k.p[1] += rt.tan[a + 1] * v; k.p[2] += rt.tan[a + 2] * v; k.trainFix = true;
  }
}
// a fixed roll of the dice per rival and event, so replays stay the same
function misses(i, n, share) { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) < share; }
// a driver on or before the belts: over to the good one, once they have had time to see the lamps change (0: no matter)
export function beltLane(race, k) {
  const b = race.belts, rt = race.route; if (rt.ceiling || !rt.belts) return 0; let near = beltOf(rt, k.ri) >= 0;
  for (let j = 0; j < rt.belts.length && !near; j++) near = ((rt.belts[j] - k.ri + rt.n) % rt.n) * rt.step < C.aiLook;
  if (!near) return 0;
  // some rivals miss a swap now and then: they stay where they were, and notice 2 s after it
  const lost = k.i !== race.player && (b.warn ? misses(k.i, b.swaps, C.aiMiss) : b.since < 2 && misses(k.i, b.swaps - 1, C.aiMiss)), g = b.warn ? (lost || b.since < k.react ? b.side : -b.side) : lost ? -b.side : b.side, ln = g * C.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * C.aiHold;
}
// FRAME-END

// ---------- b110 chocolate puddles (Valentine) ----------
// ph: 0 none yet, 1 welling up, 2 there, 3 sinking; up: how far up (0..1); lay: which half each lies on; in: which one the player
// is in (-1: none)
export function createPuddles(seed) { return { ph: 0, t: U.first, up: 0, lay: new Int8Array(U.at.length).fill(1), n: seed % 997, laid: 0, hits: 0, blown: 0, passes: 0, in: -1 }; }
export const puddlesAt = (rt) => U.at.map((a) => routeAt(rt, a));
// FRAME-START
export function puddlesStep(race, dt, emit) {
  const q = race.puddles, rt = race.route; if (race.phase === 'countdown') return;
  q.t -= dt;
  if (q.ph === 1) { q.up = Math.min(1, 1 - q.t / U.rise); if (q.t <= 0) { q.ph = 2; q.t = U.stay; q.up = 1; } }
  else if (q.ph === 3) { q.up = Math.max(0, q.t / U.sink); if (q.t <= 0) { q.ph = 0; q.t = 0; } }
  else if (q.t <= 0 && !rt.ceiling && !race.shake.phase) {
    // a new pattern only while the road before and between them is empty
    const w = ((rt.puddles[U.at.length - 1] - rt.puddles[0] + rt.n) % rt.n) * rt.step + U.clear; let free = true;
    for (let i = 0; i < race.karts.length; i++) { const k = race.karts[i], d = ((k.ri - rt.puddles[0] + rt.n) % rt.n) * rt.step + U.clear; if (d % (rt.n * rt.step) < w + 0.01) free = false; }
    if (free) {
      if (q.ph === 2) { q.ph = 3; q.t = U.sink; }
      else { q.ph = 1; q.t = U.rise; q.n++; q.laid++; let run = 0; for (let j = 0; j < U.at.length; j++) { let v = misses(j + 3, q.n, 0.5) ? 1 : -1; run = j && v === q.lay[j - 1] ? run + 1 : 1; if (run > 2) { v = -v; run = 1; } q.lay[j] = v; } }
    }
  }
  if (q.up < 0.5 || rt.ceiling) { q.in = -1; return; }
  let mine = -1;
  for (let j = 0; j < U.at.length; j++) for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue;
    let d = (k.ri - rt.puddles[j] + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step; if (Math.abs(d) > U.r) continue;
    const e = latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) - q.lay[j] * U.side; if (d * d + e * e > U.r * U.r) continue;
    if (i === race.player) mine = j;
    if (k.surfT > 0) { if (i === race.player && q.in !== j) { q.blown++; emit(race, 'splat', i, 0); } continue; }
    if (k.burnT <= 0) q.hits++; k.burnT = U.stick; k.burnV = U.slow; if (i === race.player && q.in !== j) emit(race, 'splat', i, 1);
  }
  q.in = mine;
}
export function puddleLane(race, k, sp) {
  const q = race.puddles, rt = race.route; if (rt.ceiling || q.up <= 0) return 0; const v = Math.max(0.01, sp);
  for (let j = 0; j < U.at.length; j++) {
    let d = (rt.puddles[j] - k.ri + rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step; if (d < v * k.react - U.r) continue; if (d > U.aiLook) return 0;
    const side = k.i !== race.player && misses(k.i + j * 11, q.n, U.aiMiss) ? q.lay[j] : -q.lay[j], ln = side * U.lane; return ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * U.aiHold;
  }
  return 0;
}
// FRAME-END

// ---------- b110 giant eggs that roll toward the karts (Easter) ----------
// ph 0 rest and wait for the player, 1 warning (they wobble at the top), 2 rolling; out: how far each has rolled (-1 not yet, or
// gone); side: half of the road the first one takes; smashT: seconds since each was smashed (-1: not)
export function createEggs() { return { ph: 0, t: E.first, side: 1, out: new Float32Array(E.n).fill(-1), gone: new Uint8Array(E.n), smashT: new Float32Array(E.n).fill(-1), hits: 0, blown: 0, runs: 0, clock: 0 }; }
export const eggsAt = (rt) => [routeAt(rt, E.from)];
// FRAME-START
const ED = E.roll / E.speed + E.later * (E.n - 1);
export function eggLat(g, j) { return (j % 2 ? -g.side : g.side) * E.side + E.sway * Math.sin(Math.max(0, g.out[j]) * 70 + j * 2); }
export function eggsStep(race, dt, emit) {
  const g = race.eggs, rt = race.route; if (race.phase === 'countdown') return;
  g.clock += dt; for (let j = 0; j < E.n; j++) if (g.smashT[j] >= 0) g.smashT[j] += dt;
  if (race.shake.phase && g.ph !== 2) { g.ph = 0; g.t = Math.max(g.t, E.afterShake); return; }
  g.t -= dt;
  if (g.ph === 0 && g.t <= 0 && !playerNear(race, rt.eggs, E.near)) { g.t = 0; return; }
  if (g.t <= 0) {
    g.ph = (g.ph + 1) % 3; g.t += g.ph === 1 ? E.tell : g.ph === 2 ? ED : E.wait;
    if (g.ph === 1) { g.runs++; g.side = -g.side; for (let j = 0; j < E.n; j++) { g.out[j] = 0; g.gone[j] = 0; g.smashT[j] = -1; } emit(race, 'eggs', -1, 1); }
    else if (g.ph === 2) emit(race, 'eggs', -1, 2);
  }
  if (g.ph !== 2) return;
  const el = ED - g.t;
  for (let j = 0; j < E.n; j++) {
    if (g.gone[j]) continue; g.out[j] = Math.max(0, el - E.later * j) * E.speed; if (g.out[j] >= E.roll) { g.gone[j] = 1; continue; }
    if (rt.ceiling) continue;
    const at = rt.eggs[0] - g.out[j] / rt.step, lat = eggLat(g, j);
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue;
      let d = (k.ri - at + 2 * rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; const hit = k.fireRun === g.runs * 8 + j; meets(race, k, g.runs * 8 + j, Math.abs(d) * rt.step <= E.along, hit, emit); if (hit || Math.abs(d) * rt.step > E.along) continue;
      const e = latAt(rt, k.ri, k.p[0], k.p[1], k.p[2]) - lat; if (Math.abs(e) > E.touch) continue;
      k.fireRun = g.runs * 8 + j;
      if (k.surfT > 0) { g.blown++; g.gone[j] = 1; g.smashT[j] = 0; emit(race, i === race.player ? 'fireBlown' : 'eggSmash', i, j); break; }
      // bumped aside, away from the egg
      g.hits++; k.burnT = E.slowT; k.burnV = E.slow; const s = (e >= 0 ? 1 : -1) * E.push * TC.vMax, a = k.ri * 3, N = rt.nrm, T = rt.tan;
      k.vel[0] += (N[a + 1] * T[a + 2] - N[a + 2] * T[a + 1]) * s; k.vel[1] += (N[a + 2] * T[a] - N[a] * T[a + 2]) * s; k.vel[2] += (N[a] * T[a + 1] - N[a + 1] * T[a]) * s;
      const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), cap = TC.vMax * k.cl.top; if (sp > cap) { const q = cap / sp; k.vel[0] *= q; k.vel[1] *= q; k.vel[2] *= q; }
      if (i === race.player) emit(race, 'burn', i, -1);
    }
  }
}
// a driver with an egg coming up: the other half of the road, once they have had time to see it
export function eggLane(race, k, sp) {
  const g = race.eggs, rt = race.route; if (g.ph === 0 || rt.ceiling || (g.ph === 1 && E.tell - g.t < k.react)) return 0;
  let best = 9, ln = 0;
  for (let j = 0; j < E.n; j++) {
    if (g.gone[j] || g.out[j] < 0) continue; let d = (rt.eggs[0] - g.out[j] / rt.step - k.ri + 2 * rt.n) % rt.n; if (d > rt.n / 2) d -= rt.n; d *= rt.step;
    if (d < (sp + E.speed) * k.react - E.along || d > E.aiLook || d >= best) continue; best = d; ln = (k.i !== race.player && misses(k.i + j * 11, g.runs, E.aiMiss) ? 1 : -1) * Math.sign(eggLat(g, j)) * E.lane;
  }
  return ln ? ln + (ln - latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])) * E.aiHold : 0;
}
// FRAME-END

// b117: the stretches of road a globe's set-piece uses: [first route point, length in points] each
export function busyOf(rt) {
  const o = [], n = (l) => Math.round(l / rt.step), add = (at, l) => { if (at) for (const a of at) o.push([a, n(l)]); };
  add(rt.puddles, 0); add(rt.belts, C.len); add(rt.iceAt, I.len); add(rt.ghosts, 0); add(rt.works, 0);
  if (rt.eggs) o.push([(rt.eggs[0] - n(E.roll) + rt.n) % rt.n, n(E.roll)]); if (rt.fire !== undefined) o.push([rt.fire, 0]); if (rt.cross !== undefined) o.push([rt.cross, 0]);
  return o;
}
