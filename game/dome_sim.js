// Race model 2 logic (b46, claude/RACE-MODEL.md): the whole dome is road. Karts move freely on the globe's surface
// (floor, fillet, glass up to the top) in 3D; gates along the route count the laps; the Kid tilts gravity; gravity
// surfing and glass leaps. Fixed steps, no three.js: runs in the page and in node. Collisions: dome_phys.js (Jolt).
import { RACE as R, DOME as G, RACE_DRIVERS, RACE_VEHICLES, RACE_CLASSES } from './race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from './tracks.js';
import { buildLayout, surfaceAt, WALL } from './track_geom.js';

// small seeded random, so a race can be replayed exactly in tests
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a layout's route (for rivals) and its gates (for laps)
function prepRoute(def, layout) {
  const b = buildLayout(def, layout), n = b.count, tan = new Float32Array(n * 3);
  // the route lies on the surface in race model 2: raised parts (bridges, the belt, the dragon's back) come down to it
  const S = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, s: 0, dist: 0 };
  for (let i = 0; i < n; i++) { const i3 = i * 3; surfaceAt(b.pos[i3], b.pos[i3 + 1], b.pos[i3 + 2], S); b.pos[i3] = S.x; b.pos[i3 + 1] = S.y; b.pos[i3 + 2] = S.z; b.nrm[i3] = S.nx; b.nrm[i3 + 1] = S.ny; b.nrm[i3 + 2] = S.nz; }
  for (let i = 0; i < n; i++) {
    const a = ((i + 1) % n) * 3, c = ((i - 1 + n) % n) * 3; let x = b.pos[a] - b.pos[c], y = b.pos[a + 1] - b.pos[c + 1], z = b.pos[a + 2] - b.pos[c + 2];
    const l = Math.hypot(x, y, z); tan[i * 3] = x / l; tan[i * 3 + 1] = y / l; tan[i * 3 + 2] = z / l;
  }
  const every = Math.max(1, Math.round(G.gateGap / b.step)), gates = [];
  for (let i = 0; i < n; i += every) if (n - i > every / 2) gates.push(i);
  return { n, step: b.step, L: b.length, pos: b.pos, nrm: b.nrm, tan, gates };
}

const EVENTS = 64;
export function createDomeRace(opts) {
  const def = TRACKS.find((t) => t.id === opts.track), rand = rng(opts.seed || 1);
  const routes = { A: prepRoute(def, 'A'), B: prepRoute(def, 'B') };
  const race = {
    def, routes, layout: opts.layout || 'A', route: routes[opts.layout || 'A'], t: -R.countdown, phase: 'countdown', rand, karts: [], order: [],
    // tilt as a vector in degrees (x and z lean); the eyes look at lookX/lookZ before the hand and the tilt come
    g: [0, -G.gravity, 0], tilt: { phase: 'wait', t: 3, x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, lookX: 0, lookZ: 1, ramp: 0 },
    shake: { phase: 0, t: 0, by: -1, used: 0 }, events: [], evN: 0, finishedN: 0, player: 0, stepN: 0, phys: null, putBacks: 0,
  };
  for (let i = 0; i < EVENTS; i++) race.events.push({ type: '', kart: 0, other: 0 });
  const roster = opts.roster, rt = race.route, S = {};
  for (let i = 0; i < roster.length; i++) {
    const dr = RACE_DRIVERS[roster[i].driver], ve = RACE_VEHICLES[roster[i].vehicle], cl = RACE_CLASSES[ve.cls];
    // grid: two abreast behind the start gate, along the route
    const row = Math.floor(i / 2), side = i % 2 ? -1 : 1, back = 6 + row * 7;
    const ri = (rt.n - back) % rt.n, i3 = ri * 3;
    const n = [rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]], f = [rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]];
    const l = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
    surfaceAt(rt.pos[i3] + l[0] * side * 0.006, rt.pos[i3 + 1] + l[1] * side * 0.006, rt.pos[i3 + 2] + l[2] * side * 0.006, S);
    race.karts.push({
      i, driver: roster[i].driver, vehicle: roster[i].vehicle, isPlayer: !!roster[i].player, dr, ve, cl,
      skill: R.skills[roster[i].player ? opts.playerSkill || 'pro' : R.rivalSkill], wob: 0,
      p: [S.x, S.y, S.z], n: [S.nx, S.ny, S.nz], f, vel: [0, 0, 0], s: S.s, air: false, airT: 0,
      p0: [0, 0, 0], v0: [0, 0, 0], warp: false, propHits: 0, kartHits: 0, lastHitT: -9, surf: 0, surfT: 0, vCap: 0,
      lineOff: ((i * 5) % 8 / 7 - 0.5) * 2 * G.aiLineSpread, gate: 0, lap: -1, lastGateT: 0, slowT: 0, putT: 0, ri, finished: false, finishT: 0, place: i + 1,
      steer: 0, go: 0, surfIn: false, leapIn: false, leapForce: false, prevSurf: false, prevLeap: false, worst: 8, worstT: 0, leaps: 0, falls: 0,
      hop: false, hopReady: false, hopI: 0, hopFrom: 0, hopT: 0, hopCool: 0, hopSp: 0, hs: [0, 0, 0], ht: [0, 0, 0], hn0: [0, 0, 0], hn1: [0, 0, 0], hb: [0, 0, 0], hf0: [0, 0, 0], hf1: [0, 0, 0],
    });
    race.order.push(i);
  }
  race.player = roster.findIndex((r) => r.player);
  return race;
}

// scratch for surfaceAt, made once
const SF = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, s: 0, dist: 0 };
// FRAME-START (per-step code: no allocation, no closures, no lookups by name)
function emit(race, type, kart, other) { if (race.evN >= EVENTS) return; const e = race.events[race.evN++]; e.type = type; e.kart = kart; e.other = other; }
function top(k) { return TC.vMax * k.cl.top; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; }
// put a kart's point back on the surface and keep its heading and velocity in the new tangent plane
function stickToSurface(k) {
  surfaceAt(k.p[0], k.p[1], k.p[2], SF);
  k.p[0] = SF.x; k.p[1] = SF.y; k.p[2] = SF.z; k.n[0] = SF.nx; k.n[1] = SF.ny; k.n[2] = SF.nz; k.s = SF.s;
  let d = dot(k.f, k.n); k.f[0] -= d * k.n[0]; k.f[1] -= d * k.n[1]; k.f[2] -= d * k.n[2]; norm(k.f);
  d = dot(k.vel, k.n); k.vel[0] -= d * k.n[0]; k.vel[1] -= d * k.n[1]; k.vel[2] -= d * k.n[2];
}
function setGravity(race) {
  // tilt: gravity leans toward the tilt direction by the tilt angle; during the ceiling part of a Globe Shake it
  // points to the top instead
  if (race.shake.phase === 2) { race.g[0] = 0; race.g[1] = G.gravity * G.shakeLift; race.g[2] = 0; return; }
  const k = race.tilt, ang = Math.hypot(k.x, k.z) * Math.PI / 180, s = Math.sin(ang), c = Math.cos(ang), m = Math.hypot(k.x, k.z) || 1;
  race.g[0] = k.x / m * s * G.gravity; race.g[1] = -c * G.gravity; race.g[2] = k.z / m * s * G.gravity;
}
// the Kid: wait, eyes turn (tell 1), mitten shows (tell 2), tilt, hold. The tilt blends from the old lean to the new one.
function kidStep(race, dt) {
  const k = race.tilt; k.t -= dt;
  if (k.phase === 'tilt') { k.ramp = Math.min(1, k.ramp + dt / G.tiltTime); const e = k.ramp * k.ramp * (3 - 2 * k.ramp); k.x = k.fx + (k.tx - k.fx) * e; k.z = k.fz + (k.tz - k.fz) * e; }
  if (k.t > 0) return;
  if (k.phase === 'wait') {
    if (race.shake.phase) { k.t = 1; return; }
    k.fx = k.x; k.fz = k.z;
    if ((k.x || k.z) && race.rand() < G.tiltLevel) { k.tx = 0; k.tz = 0; }
    else { const az = race.rand() * Math.PI * 2, a = (0.5 + 0.5 * race.rand()) * G.tiltMax; k.tx = Math.cos(az) * a; k.tz = Math.sin(az) * a; }
    // the eyes look the way the globe is about to lean (its change in lean)
    const lx = k.tx - k.fx, lz = k.tz - k.fz, lm = Math.hypot(lx, lz) || 1; k.lookX = lx / lm; k.lookZ = lz / lm;
    k.phase = 'eyes'; k.t = G.eyesLead; emit(race, 'tiltEyes', -1, -1);
  } else if (k.phase === 'eyes') { k.phase = 'hand'; k.t = G.handLead; }
  else if (k.phase === 'hand') { k.phase = 'tilt'; k.ramp = 0; k.t = G.tiltTime; emit(race, 'tilt', -1, -1); }
  else { k.phase = 'wait'; k.t = G.tiltEvery[0] + race.rand() * (G.tiltEvery[1] - G.tiltEvery[0]); }
}

// rival (and autopilot): aim at a point ahead along the route, surf on straights
// keep each kart's nearest route index: a short window around the last one, the whole route when far from it
function findRi(race, k) {
  const rt = race.route, L = rt.n;
  let best = k.ri, bd = 1e9;
  for (let j = -10; j <= 30; j++) { const i = (k.ri + j + L) % L, i3 = i * 3, d = (rt.pos[i3] - k.p[0]) ** 2 + (rt.pos[i3 + 1] - k.p[1]) ** 2 + (rt.pos[i3 + 2] - k.p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  if (bd > 0.03 * 0.03) for (let i = 0; i < L; i++) { const i3 = i * 3, d = (rt.pos[i3] - k.p[0]) ** 2 + (rt.pos[i3 + 1] - k.p[1]) ** 2 + (rt.pos[i3 + 2] - k.p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  k.ri = best;
}
function drive(race, k) {
  const rt = race.route, L = rt.n, best = k.ri;
  const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), ahead = Math.floor((G.aiLook + sp * G.aiLookSpeed) / rt.step), t3 = ((best + ahead) % L) * 3;
  // each rival keeps its own line across the route; closing on a kart ahead in that line, it pulls out beside it
  let off = k.lineOff;
  for (let j = 0; j < race.karts.length; j++) {
    const o = race.karts[j]; if (o === k || o.putT > 0 || o.air !== k.air) continue;
    const ox = o.p[0] - k.p[0], oy = o.p[1] - k.p[1], oz = o.p[2] - k.p[2], fwd = ox * k.f[0] + oy * k.f[1] + oz * k.f[2];
    const side = ox * (k.n[1] * k.f[2] - k.n[2] * k.f[1]) + oy * (k.n[2] * k.f[0] - k.n[0] * k.f[2]) + oz * (k.n[0] * k.f[1] - k.n[1] * k.f[0]);
    if (fwd > 0 && fwd < G.aiPassLook && Math.abs(side) < R.kartHalfW * 2 + 0.002) off = side > 0 ? -G.aiPassSide : G.aiPassSide;
  }
  const rn3 = t3, rlx = rt.nrm[rn3 + 1] * rt.tan[rn3 + 2] - rt.nrm[rn3 + 2] * rt.tan[rn3 + 1], rly = rt.nrm[rn3 + 2] * rt.tan[rn3] - rt.nrm[rn3] * rt.tan[rn3 + 2], rlz = rt.nrm[rn3] * rt.tan[rn3 + 1] - rt.nrm[rn3 + 1] * rt.tan[rn3];
  let dx = rt.pos[t3] + rlx * off - k.p[0], dy = rt.pos[t3 + 1] + rly * off - k.p[1], dz = rt.pos[t3 + 2] + rlz * off - k.p[2];
  const dn = dx * k.n[0] + dy * k.n[1] + dz * k.n[2]; dx -= dn * k.n[0]; dy -= dn * k.n[1]; dz -= dn * k.n[2];
  const lx = k.n[1] * k.f[2] - k.n[2] * k.f[1], ly = k.n[2] * k.f[0] - k.n[0] * k.f[2], lz = k.n[0] * k.f[1] - k.n[1] * k.f[0];
  const ang = Math.atan2(dx * lx + dy * ly + dz * lz, dx * k.f[0] + dy * k.f[1] + dz * k.f[2]);
  if (k.skill.wobble) { k.wob += (race.rand() - 0.5) * 0.3 - k.wob * 0.05; }
  k.steer = Math.max(-1, Math.min(1, ang * 2.5 + k.wob * k.skill.wobble));
  k.go = Math.abs(ang) < 1.3 || sp < 0.3 * top(k) ? 1 : 0;
  k.surfIn = k.skill.items && k.surf > G.aiSurf && Math.abs(ang) < 0.2;
  // rivals do not leap yet (b46); tests can ask a bot to leap through leapForce
  k.leapIn = k.leapForce; k.leapForce = false;
}

function stepKart(race, k, dt) {
  k.p0[0] = k.p[0]; k.p0[1] = k.p[1]; k.p0[2] = k.p[2]; k.v0[0] = k.vel[0]; k.v0[1] = k.vel[1]; k.v0[2] = k.vel[2];
  if (k.putT > 0) {
    k.putT -= dt;
    if (k.putT <= 0) {
      // the Kid sets the kart down at its last gate, facing along the route
      const rt = race.route, gi = rt.gates[(k.gate - 1 + rt.gates.length) % rt.gates.length], i3 = gi * 3;
      k.p[0] = rt.pos[i3]; k.p[1] = rt.pos[i3 + 1]; k.p[2] = rt.pos[i3 + 2]; k.f[0] = rt.tan[i3]; k.f[1] = rt.tan[i3 + 1]; k.f[2] = rt.tan[i3 + 2];
      k.vel[0] = k.f[0] * 0.3 * top(k); k.vel[1] = k.f[1] * 0.3 * top(k); k.vel[2] = k.f[2] * 0.3 * top(k); k.ri = gi;
      k.air = false; stickToSurface(k); k.lastGateT = race.t; k.slowT = 0; k.warp = true;
    }
    return;
  }
  const g = race.g, tp = top(k);
  let steer = k.steer, go = k.go;
  if (race.phase === 'countdown') { steer = 0; go = 0; }
  if (k.hopCool > 0) k.hopCool -= dt;
  if (k.hop) { hopStep(race, k, dt); return; }
  k.hopReady = false;
  if (k.air) {
    // flight: reduced gravity across the inside of the globe, land where the surface is met
    k.airT += dt;
    k.vel[0] += g[0] * G.airGravity * dt; k.vel[1] += g[1] * G.airGravity * dt; k.vel[2] += g[2] * G.airGravity * dt;
    k.p[0] += k.vel[0] * dt; k.p[1] += k.vel[1] * dt; k.p[2] += k.vel[2] * dt;
    surfaceAt(k.p[0], k.p[1], k.p[2], SF);
    if (SF.dist <= 0 && k.airT > 0.1) {
      k.air = false; stickToSurface(k);
      if (dot(k.vel, k.vel) > 1e-8) { k.f[0] = k.vel[0]; k.f[1] = k.vel[1]; k.f[2] = k.vel[2]; norm(k.f); }
      // landing keeps the speed along the surface, never more than the cap
      const sp = Math.sqrt(dot(k.vel, k.vel)), cap = tp * R.boostCap; if (sp > cap) { k.vel[0] *= cap / sp; k.vel[1] *= cap / sp; k.vel[2] *= cap / sp; }
    }
    return;
  }
  const n = k.n, f = k.f;
  const lx = n[1] * f[2] - n[2] * f[1], ly = n[2] * f[0] - n[0] * f[2], lz = n[0] * f[1] - n[1] * f[0];
  let vf = dot(k.vel, f), vl = k.vel[0] * lx + k.vel[1] * ly + k.vel[2] * lz;
  // gravity along the surface: downhill speeds up, uphill slows (gravity surfing)
  const gf = dot(g, f), gl = g[0] * lx + g[1] * ly + g[2] * lz;
  vf += gf * dt; vl += gl * dt;
  // engine and drag above top speed; the overflow beyond what a kart can carry fills the surf meter
  const acc = TC.vMax / R.accelTime * k.dr.accel;
  if (go && vf < tp) vf = Math.min(tp, vf + acc * dt); else if (!go) vf = Math.max(0, vf - acc * R.coastMul * dt);
  if (vf > tp) vf -= (vf - tp) * G.overDrag * dt;
  if (k.surfIn && !k.prevSurf && k.surf > 0.1) k.surfT = k.surf;
  k.prevSurf = k.surfIn;
  if (k.surfT > 0) { const use = Math.min(k.surfT, dt); k.surfT -= use; k.surf = Math.max(0, k.surf - use); vf += G.surfPush * tp * dt; }
  const carry = tp * (k.surfT > 0 ? R.boostCap : G.carry);
  if (vf > carry) { if (k.surfT <= 0) k.surf = Math.min(G.surfMax, k.surf + (vf - carry) * G.surfGain * dt); vf = carry; }
  if (vf < -0.3 * tp) vf = -0.3 * tp;
  vl *= Math.exp(-G.grip * dt);
  // steering turns the heading about the surface normal
  const w = steer * R.steerRate * k.cl.turn * (k.dr.turn || 1) * Math.min(1, Math.abs(vf) / (0.25 * tp) + 0.2) * dt;
  const c = Math.cos(w), s = Math.sin(w);
  f[0] = f[0] * c + lx * s; f[1] = f[1] * c + ly * s; f[2] = f[2] * c + lz * s; norm(f);
  const nlx = n[1] * f[2] - n[2] * f[1], nly = n[2] * f[0] - n[0] * f[2], nlz = n[0] * f[1] - n[1] * f[0];
  // all speed together (sideways slides from a tilt included) stays under the cap
  const vt = Math.hypot(vf, vl), cap = tp * R.boostCap; if (vt > cap) { vf *= cap / vt; vl *= cap / vt; }
  k.vel[0] = f[0] * vf + nlx * vl; k.vel[1] = f[1] * vf + nly * vl; k.vel[2] = f[2] * vf + nlz * vl;
  k.p[0] += k.vel[0] * dt; k.p[1] += k.vel[1] * dt; k.p[2] += k.vel[2] * dt;
  stickToSurface(k);
  // on the glass: speed keeps you on (v^2/R + stick >= pull away from the glass); a glass leap springs off it
  const onGlass = k.s > WALL.sFloor, sp2 = dot(k.vel, k.vel);
  if (onGlass && race.phase === 'race') {
    const gAway = dot(g, k.n);
    if (sp2 / TC.globeR + G.stick * G.gravity < gAway) { k.air = true; k.airT = 0; k.falls++; if (k.i === race.player) emit(race, 'fall', k.i, -1); return; }
    k.hopReady = Math.sqrt(sp2) > G.leapMin * tp && k.hopCool <= 0;
    if (k.hopReady) k.hopI = (k.ri + Math.round(G.hopAhead / race.route.step)) % race.route.n;
    if (k.hopReady && k.leapIn && !k.prevLeap) startHop(race, k, tp, Math.sqrt(sp2));
  }
  k.prevLeap = k.leapIn;
}
// glass leap: a short hop along a fixed arc to the landing ring on the route ahead, then back on the road facing along it
function startHop(race, k, tp, sp) {
  const rt = race.route, i3 = k.hopI * 3;
  for (let a = 0; a < 3; a++) { k.hs[a] = k.p[a]; k.ht[a] = rt.pos[i3 + a]; k.hn0[a] = k.n[a]; k.hn1[a] = rt.nrm[i3 + a]; k.hb[a] = k.n[a] + rt.nrm[i3 + a]; k.hf0[a] = k.f[a]; k.hf1[a] = rt.tan[i3 + a]; }
  norm(k.hb);
  const ahead = Math.round(G.hopAhead / rt.step) * rt.step;
  k.hopT = Math.max(G.hopTimeMin, Math.min(G.hopTimeMax, ahead / Math.max(sp, 0.5 * tp) * G.hopPace));
  k.hopSp = Math.min(sp, tp * R.boostCap); k.hopFrom = k.ri;
  k.hop = true; k.air = true; k.airT = 0; k.hopReady = false; k.leaps++;
  if (k.i === race.player) emit(race, 'leap', k.i, -1);
}
function hopStep(race, k, dt) {
  const rt = race.route;
  k.airT += dt;
  const u = Math.min(1, k.airT / k.hopT), b = 4 * G.hopHeight * u * (1 - u);
  for (let a = 0; a < 3; a++) {
    const q = k.hs[a] + (k.ht[a] - k.hs[a]) * u + k.hb[a] * b;
    k.vel[a] = (q - k.p[a]) / dt; k.p[a] = q;
    k.f[a] = k.hf0[a] + (k.hf1[a] - k.hf0[a]) * u; k.n[a] = k.hn0[a] + (k.hn1[a] - k.hn0[a]) * u;
  }
  norm(k.f); norm(k.n);
  if (u < 1) return;
  // landing: on the ring, facing along the route, with the take-off speed; gates under the arc count as passed
  k.hop = false; k.air = false; k.warp = true; k.ri = k.hopI; k.hopCool = G.hopCool;
  for (let a = 0; a < 3; a++) { k.p[a] = k.ht[a]; k.f[a] = k.hf1[a]; }
  stickToSurface(k);
  for (let a = 0; a < 3; a++) k.vel[a] = k.f[a] * k.hopSp;
  const span = (k.hopI - k.hopFrom + rt.n) % rt.n;
  for (let c = 0; c < rt.gates.length && !k.finished; c++) {
    const fwd = (rt.gates[k.gate] - k.hopFrom + rt.n) % rt.n;
    if (fwd > 0 && fwd <= span) passGate(race, k); else break;
  }
}

// gates: passed when a kart crosses the gate's plane close enough to its centre, in order
function gateCheck(race, k) {
  if (k.putT > 0 || k.finished || k.hop) return;
  const rt = race.route, gi = rt.gates[k.gate], i3 = gi * 3;
  const cx = rt.pos[i3], cy = rt.pos[i3 + 1], cz = rt.pos[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
  const a = (k.p0[0] - cx) * tx + (k.p0[1] - cy) * ty + (k.p0[2] - cz) * tz, b = (k.p[0] - cx) * tx + (k.p[1] - cy) * ty + (k.p[2] - cz) * tz;
  const near = Math.hypot(k.p[0] - cx, k.p[1] - cy, k.p[2] - cz) < G.gateR * 1.15;
  if (!(a < 0 && b >= 0 && near)) return;
  passGate(race, k);
}
function passGate(race, k) {
  const rt = race.route;
  k.lastGateT = race.t;
  if (k.gate === 0) {
    k.lap++;
    if (k.lap >= R.laps) { k.finished = true; k.finishT = race.t; race.finishedN++; if (k.i === race.player) emit(race, k.place === 1 ? 'win' : 'lose', k.i, -1); }
    else if (k.i === race.player && k.lap === R.laps - 1) emit(race, 'lastLap', k.i, -1);
  }
  k.gate = (k.gate + 1) % rt.gates.length;
  if (race.phase === 'race' && race.shake.phase === 0 && race.shake.used < G.shakeMax && race.rand() < G.shakeChance) startShake(race, k.i);
}
export function startShake(race, by) { race.shake.phase = 1; race.shake.t = G.shakeWarn; race.shake.by = by; race.shake.used++; emit(race, 'shake', by, -1); }
function shakeStep(race, dt) {
  const sh = race.shake; if (!sh.phase) return;
  sh.t -= dt; if (sh.t > 0) return;
  if (sh.phase === 1) { sh.phase = 2; sh.t = G.shakeCeiling; }
  else {
    // back down: the route swaps layout; each kart's next gate keeps its share of the lap
    sh.phase = 0; const from = race.route; race.layout = race.layout === 'A' ? 'B' : 'A'; race.route = race.routes[race.layout];
    for (let j = 0; j < race.karts.length; j++) { const k = race.karts[j]; k.gate = Math.min(race.route.gates.length - 1, Math.round(k.gate / from.gates.length * race.route.gates.length)); k.ri = race.route.gates[(k.gate - 1 + race.route.gates.length) % race.route.gates.length]; k.lastGateT = race.t; if (k.hop) { k.hopI = k.ri; k.hopFrom = k.ri; } }
  }
}
function prog(race, k) {
  if (k.finished) return 1e6 - k.finishT;
  const rt = race.route, gi = rt.gates[k.gate], i3 = gi * 3, d = Math.hypot(k.p[0] - rt.pos[i3], k.p[1] - rt.pos[i3 + 1], k.p[2] - rt.pos[i3 + 2]);
  return k.lap * 1000 + (k.gate === 0 ? rt.gates.length : k.gate) - Math.min(1, d / (G.gateGap * 2));
}
function rank(race) {
  const o = race.order;
  for (let a = 1; a < o.length; a++) { const x = o[a], px = prog(race, race.karts[x]); let b = a - 1; while (b >= 0 && prog(race, race.karts[o[b]]) < px) { o[b + 1] = o[b]; b--; } o[b + 1] = x; }
  const pl = race.karts[race.player], before = pl.place;
  for (let a = 0; a < o.length; a++) race.karts[o[a]].place = a + 1;
  if (race.phase === 'race' && !pl.finished) {
    if (pl.place < before) emit(race, 'overtake', race.player, -1); else if (pl.place > before) emit(race, 'overtaken', race.player, -1);
    pl.worstT += R.step; if (pl.place > pl.worst || pl.worstT > 10) { pl.worst = pl.place; pl.worstT = 0; }
    if (pl.worst - pl.place >= 3) { emit(race, 'comeback', race.player, -1); pl.worst = pl.place; pl.worstT = 0; }
  }
}
// the Kid puts back a kart that is stuck (no gate for a long time, or hardly moving while trying)
function stuckCheck(race, k, dt) {
  // b52: never during a hop (cause: a put-back started mid-hop froze it, then the hop resumed from its old spot at 88x
  // the speed cap / removed by: the check waits for the landing, at most hopTimeMax / proof: dome_sim_test village/A)
  if (k.putT > 0 || k.hop || k.finished || race.phase !== 'race' || race.shake.phase) return;
  const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]);
  k.slowT = !k.air && k.go && sp < 0.08 * top(k) ? k.slowT + dt : 0;
  if (k.slowT > G.stuckTime || race.t - k.lastGateT > G.gateTimeout) { k.putT = R.putBackTime; k.slowT = 0; race.putBacks++; if (k.i === race.player) emit(race, 'fall', k.i, -1); }
}

export function stepDome(race, playerInput) {
  const dt = R.step; race.evN = 0; race.stepN++; race.t += dt;
  if (race.phase === 'countdown' && race.t >= 0) { race.phase = 'race'; emit(race, 'start', race.player, -1); for (let j = 0; j < race.karts.length; j++) race.karts[j].lastGateT = 0; }
  if (race.phase !== 'countdown') kidStep(race, dt);
  setGravity(race);
  const ks = race.karts;
  for (let j = 0; j < ks.length; j++) {
    const k = ks[j];
    if (k.isPlayer && playerInput && !playerInput.auto) { findRi(race, k); k.steer = playerInput.steer; k.go = playerInput.go; k.surfIn = playerInput.surf; k.leapIn = playerInput.leap; }
    else { findRi(race, k); drive(race, k); }
  }
  for (let j = 0; j < ks.length; j++) stepKart(race, ks[j], dt);
  if (race.phys) race.phys.resolve(race, dt);
  for (let j = 0; j < ks.length; j++) { const k = ks[j]; gateCheck(race, k); stuckCheck(race, k, dt); }
  shakeStep(race, dt); rank(race);
  if (race.phase === 'race' && race.finishedN === ks.length) race.phase = 'done';
}
// FRAME-END
export { stickToSurface };
