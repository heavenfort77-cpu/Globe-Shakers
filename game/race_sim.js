// Race logic in fixed steps, no three.js: runs in the page and in node (tests/race_sim_test.mjs).
// Karts live in track space: s along the road, d sideways (positive = left), psi heading against the road,
// hz height above it. The same model drives the floor, the glass and the ceiling run.
import { RACE as R, RACE_DRIVERS, RACE_VEHICLES, RACE_CLASSES, ITEMS, RAMPS } from './race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from './tracks.js';
import { buildLayout, toWorld, WALL } from './track_geom.js';

// ---------- tracks: built once per race ----------
function prepTrack(def, layout, width, grip, rails) {
  const b = buildLayout(def, layout), n = b.count, H = width * TC.unit / 2;
  const pos = b.pos, nrm = b.nrm, uv = b.uv;
  const tan = new Float32Array(n * 3), left = new Float32Array(n * 3), right = new Float32Array(n * 3);
  const kap = new Float32Array(n), glass = new Uint8Array(n), rail = new Uint8Array(n);
  const p = [0, 0, 0], q = [0, 0, 0], nn = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = ((i + 1) % n) * 3, c = ((i - 1 + n) % n) * 3;
    let tx = pos[a] - pos[c], ty = pos[a + 1] - pos[c + 1], tz = pos[a + 2] - pos[c + 2];
    const tl = Math.hypot(tx, ty, tz); tan[i * 3] = tx / tl; tan[i * 3 + 1] = ty / tl; tan[i * 3 + 2] = tz / tl;
  }
  for (let i = 0; i < n; i++) {
    const i3 = i * 3, a = ((i + 1) % n) * 3, c = ((i - 1 + n) % n) * 3;
    // binormal (left) = normal x tangent
    const Nx = nrm[i3], Ny = nrm[i3 + 1], Nz = nrm[i3 + 2], Tx = tan[i3], Ty = tan[i3 + 1], Tz = tan[i3 + 2];
    const Bx = Ny * Tz - Nz * Ty, By = Nz * Tx - Nx * Tz, Bz = Nx * Ty - Ny * Tx;
    // signed bend: change of tangent along the binormal, per world unit
    kap[i] = ((tan[a] - tan[c]) * Bx + (tan[a + 1] - tan[c + 1]) * By + (tan[a + 2] - tan[c + 2]) * Bz) / (2 * b.step);
    // road edges: step sideways in the unrolled plane, scaled so the edge lands H world units away
    let ux = -(uv[a + 1] - uv[c + 1]), uz = uv[a] - uv[c]; const ul = Math.hypot(ux, uz); ux /= ul; uz /= ul;
    toWorld(uv[i3] + ux * 1e-3, uv[i3 + 1] + uz * 1e-3, uv[i3 + 2], q, nn);
    const dx = q[0] - pos[i3], dy = q[1] - pos[i3 + 1], dz = q[2] - pos[i3 + 2], dl = Math.hypot(dx, dy, dz);
    const sgn = dx * Bx + dy * By + dz * Bz > 0 ? 1 : -1, k = 1e-3 / dl * H * sgn;
    toWorld(uv[i3] + ux * k, uv[i3 + 1] + uz * k, uv[i3 + 2], p, nn); left[i3] = p[0]; left[i3 + 1] = p[1]; left[i3 + 2] = p[2];
    toWorld(uv[i3] - ux * k, uv[i3 + 1] - uz * k, uv[i3 + 2], p, nn); right[i3] = p[0]; right[i3 + 1] = p[1]; right[i3 + 2] = p[2];
    glass[i] = Math.hypot(uv[i3], uv[i3 + 1]) * TC.unit > WALL.sFloor ? 1 : 0;
  }
  // rails on the sharpest share of the lap (a track with rails 0.6 has them on its 60% most bent samples)
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = -8; j <= 8; j++) m = Math.max(m, Math.abs(kap[(i + j + n) % n])); sm[i] = m; }
  const sorted = Array.from(sm).sort((x, y) => x - y), thr = rails >= 1 ? -1 : sorted[Math.min(n - 1, Math.floor(n * (1 - rails)))];
  for (let i = 0; i < n; i++) rail[i] = sm[i] >= thr ? 1 : 0;
  return { n, step: b.step, L: b.length, H, pos, nrm, tan, left, right, kap, glass, rail, grip, uv };
}

// world frame at (s, d, hz): position, normal, tangent written into out objects {x, y, z}
export function frame(tr, s, d, hz, P, N, T) {
  const n = tr.n; let x = s / tr.step; x = ((x % n) + n) % n;
  const i = Math.floor(x), f = x - i, i3 = i * 3, j3 = ((i + 1) % n) * 3, g = 1 - f;
  const e = d >= 0 ? tr.left : tr.right, w = Math.abs(d) / tr.H;
  for (let k = 0; k < 3; k++) {
    const c = tr.pos[i3 + k] * g + tr.pos[j3 + k] * f, ed = e[i3 + k] * g + e[j3 + k] * f;
    const nv = tr.nrm[i3 + k] * g + tr.nrm[j3 + k] * f, tv = tr.tan[i3 + k] * g + tr.tan[j3 + k] * f;
    const v = c + (ed - c) * w;
    if (k === 0) { P.x = v; N.x = nv; T.x = tv; } else if (k === 1) { P.y = v; N.y = nv; T.y = tv; } else { P.z = v; N.z = nv; T.z = tv; }
  }
  const nl = Math.hypot(N.x, N.y, N.z), tl = Math.hypot(T.x, T.y, T.z);
  N.x /= nl; N.y /= nl; N.z /= nl; T.x /= tl; T.y /= tl; T.z /= tl;
  P.x += N.x * hz; P.y += N.y * hz; P.z += N.z * hz;
}
function idx(tr, s) { let x = Math.floor(s / tr.step) % tr.n; return x < 0 ? x + tr.n : x; }

// small seeded random, so a race can be replayed exactly in tests
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const POOL = 48, EVENTS = 64;
// ---------- a race ----------
export function createRace(opts) {
  const def = TRACKS.find((t) => t.id === opts.track);
  const ceilingDef = { A: [], width: R.ceilingW };
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; ceilingDef.A.push([Math.cos(a) * R.ceilingR, Math.sin(a) * R.ceilingR, 0]); }
  const tracks = { A: prepTrack(def, 'A', def.width, def.grip, def.rails), B: prepTrack(def, 'B', def.width, def.grip, def.rails), C: prepTrack(ceilingDef, 'A', R.ceilingW, 1, 1) };
  const rand = rng(opts.seed || 1);
  const ramps = (RAMPS[def.id] || []).slice();
  const race = {
    def, tracks, layout: opts.layout || 'A', tr: tracks[opts.layout || 'A'], t: -R.countdown, phase: 'countdown', rand, ramps,
    karts: [], order: [], boxes: [], shots: [], traps: [], bangs: [],
    shake: { phase: 0, t: 0, by: -1, used: 0, from: 'A' },
    events: [], evN: 0, finishedN: 0, player: 0, stepN: 0,
  };
  for (let i = 0; i < EVENTS; i++) race.events.push({ type: '', kart: 0, other: 0 });
  // grid: two karts per row behind the line, player at the back as in GDD (the rivals start ahead)
  const roster = opts.roster;
  for (let i = 0; i < roster.length; i++) {
    const dr = RACE_DRIVERS[roster[i].driver], ve = RACE_VEHICLES[roster[i].vehicle], cl = RACE_CLASSES[ve.cls];
    const row = Math.floor(i / 2), side = i % 2 ? -1 : 1;
    race.karts.push({
      i, driver: roster[i].driver, vehicle: roster[i].vehicle, isPlayer: !!roster[i].player, dr, ve, cl,
      s: race.tr.L - 0.012 - row * 0.0125, lap: -1, d: side * race.tr.H * 0.45, psi: 0, v: 0, hz: 0, vz: 0, air: false,
      spinT: 0, spinA: 0, boostMul: 1, boostT: 0, drifting: false, driftDir: 0, driftT: 0, slipT: 0,
      item: ve.startItem ? 'cocoa' : '', item2: '', shield: 0, shieldT: 0, putT: 0, finished: false, finishT: 0,
      place: i + 1, rocket: 0, trick: false, trickT: 0, warnT: 0, threat: false, frac0: 0, ceil: 0, lastS: 0,
      skill: R.skills[roster[i].player ? opts.playerSkill || 'pro' : R.rivalSkill], wob: 0,
      prevItem: false, prevDrift: false, goSeen: false, worst: 8, worstT: 0, steer: 0, go: 0, driftIn: false, itemIn: false,
    });
    race.order.push(i);
  }
  for (const r of R.boxRows) for (let k = 0; k < R.boxPerRow; k++) race.boxes.push({ s: r * race.tr.L, d: race.tr.H * (-0.75 + 1.5 * k / (R.boxPerRow - 1)), live: true, t: 0 });
  for (let i = 0; i < POOL; i++) { race.shots.push({ live: false, type: '', s: 0, d: 0, v: 0, life: 0, owner: 0, target: -1, age: 0, rel: 0 }); race.traps.push({ live: false, s: 0, d: 0, life: 0, r: 0, owner: 0 }); race.bangs.push({ live: false, kart: 0, t: 0, s: 0, d: 0 }); }
  race.player = roster.findIndex((r) => r.player);
  return race;
}

// FRAME-START (per-step code: no allocation, no closures, no lookups by name)
function emit(race, type, kart, other) {
  if (race.evN >= EVENTS) return;
  const e = race.events[race.evN++]; e.type = type; e.kart = kart; e.other = other;
}
function topSpeed(k) { return TC.vMax * k.cl.top; }
function boost(k, mul, len) {
  const l = len * (k.ve.boostLen || 1);
  if (k.boostT <= 0 || mul > k.boostMul) k.boostMul = Math.min(mul, R.boostCap);
  k.boostT = Math.max(k.boostT, l);
}
function hit(race, k, by) {
  if (k.putT > 0 || k.spinT > 0) return;
  if (k.shield > 0) { k.shield--; return; }
  k.spinT = R.hitSpin * (k.ve.recover || 1); k.v *= R.hitKeep; k.drifting = false; k.driftT = 0;
  if (by === race.player && k.i !== race.player) emit(race, 'bigHit', by, k.i);
  if (k.i === race.player) emit(race, 'hitYou', k.i, by);
}
function freeOf(list) { for (let i = 0; i < list.length; i++) if (!list[i].live) return list[i]; return null; }
function gapAhead(tr, from, to) { let g = to - from; if (g < -tr.L / 2) g += tr.L; else if (g > tr.L / 2) g -= tr.L; return g; }

function rollItem(race, k) {
  const r = race.rand;
  if (race.shake.used < R.shakeMax && race.shake.phase === 0 && r() < R.shakeChance) return 'shake';
  const band = k.place <= 2 ? 0 : k.place <= 5 ? 1 : 2, o = R.odds[band];
  let tot = 0; for (let i = 0; i < o.length; i++) tot += o[i] * (i === 4 && k.dr.moreHooks ? 2 : 1);
  let x = r() * tot;
  for (let i = 0; i < o.length; i++) { x -= o[i] * (i === 4 && k.dr.moreHooks ? 2 : 1); if (x <= 0) return ITEMS[i]; }
  return ITEMS[0];
}

function useItem(race, k) {
  const it = k.item; if (!it) return;
  // a Globe Shake waits in the slot while another shake runs or the race has had its two
  if (it === 'shake' && (race.shake.phase !== 0 || race.shake.used >= R.shakeMax)) return;
  k.item = k.item2; k.item2 = '';
  const tr = race.tr;
  if (it === 'snowball' || it === 'robin') {
    const p = freeOf(race.shots); if (!p) return;
    const c = it === 'robin' ? R.robin : R.snowball;
    p.live = true; p.type = it; p.s = k.s + R.kartR * 2; p.d = k.d; p.v = k.v + c.speed * TC.vMax; p.life = c.life; p.owner = k.i; p.age = 0; p.target = -1; p.rel = 0;
    if (it === 'robin') for (let j = 0; j < race.karts.length; j++) if (race.karts[j].place === k.place - 1) p.target = j;
  } else if (it === 'lights') {
    const p = freeOf(race.traps); if (!p) return;
    p.live = true; p.s = k.s - R.lights.back; p.d = k.d; p.life = R.lights.life; p.r = R.lights.hitR * (k.dr.bigTraps ? 1.6 : 1); p.owner = k.i;
    if (p.s < 0) p.s += tr.L;
  } else if (it === 'cocoa') boost(k, R.cocoa[0], R.cocoa[1]);
  else if (it === 'hook') {
    let best = -1, bg = R.hook.range;
    for (let j = 0; j < race.karts.length; j++) { const o = race.karts[j]; if (o === k || o.finished) continue; const g = gapAhead(tr, k.s, o.s); if (g > 0 && g < bg) { bg = g; best = j; } }
    boost(k, best >= 0 ? R.hook.boost[0] : R.cocoa[0], R.hook.boost[1]);
    if (best >= 0) { k.d += (race.karts[best].d - k.d) * 0.5; if (Math.abs(k.d) > tr.H) k.d = Math.sign(k.d) * tr.H; }
  } else if (it === 'bauble') { k.shield = k.dr.shieldHits || 1; k.shieldT = R.bauble.life; }
  else if (it === 'firecracker') {
    const nb = k.dr.bangs || R.firecracker.bangs;
    for (let b = 0; b < nb; b++) { const p = freeOf(race.bangs); if (!p) break; p.live = true; p.kart = k.i; p.t = R.firecracker.fuse + b * R.firecracker.gap; }
  } else if (it === 'shake') { race.shake.phase = 1; race.shake.t = R.shakeWarn; race.shake.by = k.i; race.shake.used++; emit(race, 'shake', k.i, -1); }
}

// rival (and autopilot) driver: inside line, speed from the bends ahead, simple item use
function drive(race, k) {
  const tr = race.tr, top = topSpeed(k) * Math.min(k.boostT > 0 ? k.boostMul : 1, R.boostCap);
  const look = R.aiLook + k.v * 0.6, steps = Math.max(1, Math.floor(look / tr.step)), i0 = idx(tr, k.s);
  let km = 0, ksum = 0;
  for (let j = 1; j <= steps; j++) { const kk = tr.kap[(i0 + j) % tr.n]; if (Math.abs(kk) > km) km = Math.abs(kk); if (j * tr.step < 0.03) ksum += kk; }
  const grip = (tr.grip < 1 && k.ve.iceGrip ? 1 : tr.grip) * k.skill.grip, alat = TC.vMax * TC.vMax / R.fullSpeedR * grip;
  const vt = Math.min(top, Math.sqrt(alat / Math.max(km, 1e-3)));
  k.go = k.v < vt ? 1 : 0;
  // line: inside of the bend ahead; aim for an item box when empty-handed; step round traps
  let dt = tr.H * R.aiLine * Math.tanh(ksum * tr.step * 3);
  if (!k.item && race.shake.phase !== 2) for (let b = 0; b < race.boxes.length; b++) { const bx = race.boxes[b], g = gapAhead(tr, k.s, bx.s); if (bx.live && g > 0 && g < 0.05) { dt = bx.d; break; } }
  for (let p = 0; p < race.traps.length; p++) { const tp = race.traps[p]; if (!tp.live) continue; const g = gapAhead(tr, k.s, tp.s); if (g > 0 && g < 0.04 && Math.abs(tp.d - k.d) < 0.007) dt = tp.d + (tp.d > k.d ? -0.009 : 0.009); }
  // passing: closing on a kart ahead in the same lane, pull out beside it on the side with more road
  const lane = R.kartHalfW * 2 + R.aiPassGap;
  for (let j = 0; j < race.karts.length; j++) {
    const o = race.karts[j]; if (o === k || o.putT > 0) continue;
    const g = gapAhead(tr, k.s, o.s);
    if (g > 0 && g < R.aiPassLook && Math.abs(o.d - dt) < lane && (o.v < k.v + 0.002 || g < R.kartHalfL * 3)) {
      const left = o.d + lane, right = o.d - lane, room = tr.H * 0.85;
      dt = left <= room && (right < -room || Math.abs(left - k.d) <= Math.abs(right - k.d)) ? left : right;
    }
  }
  if (dt > tr.H * 0.85) dt = tr.H * 0.85; if (dt < -tr.H * 0.85) dt = -tr.H * 0.85;
  const kap = tr.kap[i0], psiDes = Math.atan(R.aiKd * (dt - k.d)) * 0.5;
  const wDes = kap * k.v + R.aiKpsi * (psiDes - k.psi);
  const rate = R.steerRate * k.cl.turn * (k.dr.turn || 1);
  // drift through tight bends at speed
  const wantDrift = k.skill.drift && km > 1 / 0.045 && k.v > 0.6 * topSpeed(k) && Math.abs(kap) > 1 / 0.06;
  if (k.drifting) { const dr = rate * R.driftTurn * (k.dr.driftTurn || 1); k.steer = (wDes / dr - k.driftDir * 0.6) / 0.6; k.driftIn = Math.abs(kap) > 1 / 0.09; }
  else { k.steer = wDes / rate; k.driftIn = wantDrift; }
  // a weaker bot wobbles: a slowly wandering steering error
  if (k.skill.wobble) { k.wob += (race.rand() - 0.5) * 0.3 - k.wob * 0.05; k.steer += k.wob * k.skill.wobble; }
  if (k.steer > 1) k.steer = 1; if (k.steer < -1) k.steer = -1;
  // items
  k.itemIn = false;
  if (!k.skill.items) return;
  const it = k.item;
  if (it === 'cocoa' || it === 'bauble' || (it === 'shake' && race.shake.phase === 0 && race.shake.used < R.shakeMax) || (it === 'robin' && k.place > 1) || (it === 'hook' && k.place > 1)) k.itemIn = true;
  else if (it === 'snowball' || it === 'firecracker' || it === 'lights') {
    for (let j = 0; j < race.karts.length; j++) {
      const o = race.karts[j]; if (o === k || o.finished || o.putT > 0) continue;
      const g = gapAhead(tr, k.s, o.s);
      if (it === 'snowball' && g > 0 && g < 0.12 && Math.abs(o.d - k.d) < 0.005) k.itemIn = true;
      if (it === 'firecracker' && Math.abs(g) < R.firecracker.radius * 1.2) k.itemIn = true;
      if (it === 'lights' && g < 0 && g > -0.05) k.itemIn = true;
    }
  }
}

function stepKart(race, k, dt) {
  const tr = race.tr;
  if (k.finished && race.phase !== 'done') { k.go = 1; }
  if (k.putT > 0) {
    k.putT -= dt;
    if (k.putT <= 0) { k.s -= R.putBackBack; if (k.s < 0) { k.s += tr.L; k.lap--; } k.d = 0; k.psi = 0; k.v = 0.3 * topSpeed(k); k.hz = 0; k.air = false; }
    return;
  }
  if (k.boostT > 0) { k.boostT -= dt; if (k.boostT <= 0) k.boostMul = 1; }
  if (k.shieldT > 0) { k.shieldT -= dt; if (k.shieldT <= 0) k.shield = 0; }
  const i0 = idx(tr, k.s), kap = tr.kap[i0];
  const offroad = Math.abs(k.d) > tr.H && !k.dr.noOffroad && !k.air;
  let top = topSpeed(k) * (k.boostT > 0 ? k.boostMul : 1);
  if (offroad) top = Math.min(top, topSpeed(k) * R.offroadCap);
  const acc = TC.vMax / R.accelTime * k.dr.accel;
  let steer = k.steer, go = k.go;
  if (race.phase === 'countdown') { go = 0; steer = 0; }
  if (k.spinT > 0) { k.spinT -= dt; k.spinA += dt * 18; steer = 0; go = 0; }
  else k.spinA = 0;
  if (go) k.v = k.v < top ? Math.min(top, k.v + acc * dt) : Math.max(top, k.v - acc * 2 * dt);
  else k.v = Math.max(0, k.v - acc * R.coastMul * dt);
  // drift: start, hold, release for a boost
  if (k.driftIn && !k.drifting && !k.air && Math.abs(steer) > 0.3 && k.v > 0.4 * topSpeed(k) && k.spinT <= 0) { k.drifting = true; k.driftDir = steer > 0 ? 1 : -1; k.driftT = 0; }
  if (k.drifting && (!k.driftIn || k.v < 0.3 * topSpeed(k) || k.spinT > 0)) {
    if (k.driftT >= R.driftT2) boost(k, R.driftBoost2[0], R.driftBoost2[1]); else if (k.driftT >= R.driftT1) boost(k, R.driftBoost1[0], R.driftBoost1[1]);
    k.drifting = false; k.driftT = 0;
  }
  // jump trick: press drift in the air
  if (k.air && k.driftIn && !k.prevDrift && !k.trick) { k.trick = true; k.trickT = R.trickTime; }
  k.prevDrift = k.driftIn;
  if (k.trickT > 0) k.trickT -= dt;
  const rate = R.steerRate * k.cl.turn * (k.dr.turn || 1);
  let w;
  if (k.drifting) { k.driftT += dt; w = (k.driftDir * 0.6 + steer * 0.6) * rate * R.driftTurn * (k.dr.driftTurn || 1); }
  else {
    w = steer * rate;
    const grip = tr.grip < 1 && k.ve.iceGrip ? 1 : tr.grip, wg = TC.vMax * TC.vMax / R.fullSpeedR * grip / Math.max(k.v, 0.004);
    if (Math.abs(w) > wg) k.v = Math.max(0, k.v - R.scrub * (Math.abs(w) - wg) * dt);
  }
  if (k.air) w = 0;
  const ds = k.v * Math.cos(k.psi) / Math.max(0.2, 1 - kap * k.d) * dt;
  k.psi += w * dt - kap * ds;
  if (k.psi > 1.2) k.psi = 1.2; if (k.psi < -1.2) k.psi = -1.2;
  k.lastS = k.s; k.s += ds; k.d += k.v * Math.sin(k.psi) * dt;
  // jumps
  if (k.air) {
    k.hz += k.vz * dt; k.vz -= R.gravity * dt;
    if (k.hz <= 0) { k.hz = 0; k.air = false; if (k.trick) { boost(k, R.trickBoost[0], R.trickBoost[1] * (k.ve.trick || 1)); k.trick = false; } }
  } else if (race.shake.phase !== 2) {
    for (let r = 0; r < race.ramps.length; r++) { const rs = race.ramps[r] * tr.L; if (k.lastS < rs && k.s >= rs && k.v > 0.5 * topSpeed(k)) { k.air = true; k.vz = R.rampKick * k.v * (k.ve.trick || 1); k.hz = 0.0001; } }
  }
  // laps
  if (race.shake.phase === 2) { if (k.s >= tr.L) { k.s -= tr.L; k.ceil += tr.L; } else if (k.s < 0) { k.s += tr.L; k.ceil -= tr.L; } }
  else if (k.s >= tr.L) { k.s -= tr.L; k.lap++; onLap(race, k); }
  else if (k.s < 0) { k.s += tr.L; k.lap--; }
  // edges: a rail bounces the kart, no rail means the Kid puts it back
  const lim = tr.H + R.edgeMargin;
  if (Math.abs(k.d) > lim && !k.air) {
    if (tr.rail[idx(tr, k.s)]) { k.d = Math.sign(k.d) * lim; k.psi *= -0.3; k.v *= k.ve.wallKeep ? 0.9 : R.railBounce; }
    else { k.putT = R.putBackTime; k.drifting = false; k.v = 0; if (k.i === race.player) emit(race, 'fall', k.i, -1); }
  }
}

function onLap(race, k) {
  if (k.lap >= R.laps && !k.finished) {
    k.finished = true; k.finishT = race.t; race.finishedN++;
    if (k.i === race.player) {
      emit(race, k.place === 1 ? 'win' : 'lose', k.i, -1);
      for (let j = 0; j < race.karts.length; j++) { const o = race.karts[j]; if (o !== k && o.finished && race.t - o.finishT < 0.3) emit(race, 'photoFinish', k.i, j); }
    } else { const p = race.karts[race.player]; if (p.finished && race.t - p.finishT < 0.3) emit(race, 'photoFinish', race.player, k.i); }
  } else if (k.i === race.player && k.lap === R.laps - 1) emit(race, 'lastLap', k.i, -1);
}

function prog(race, k) { return k.finished ? 1000 - k.finishT : k.lap + k.s / race.tr.L + (k.putT > 0 ? -0.0001 : 0); }

function rank(race) {
  const o = race.order;
  for (let a = 1; a < o.length; a++) { const x = o[a], px = prog(race, race.karts[x]); let b = a - 1; while (b >= 0 && prog(race, race.karts[o[b]]) < px) { o[b + 1] = o[b]; b--; } o[b + 1] = x; }
  const pl = race.karts[race.player], before = pl.place;
  for (let a = 0; a < o.length; a++) race.karts[o[a]].place = a + 1;
  if (race.phase === 'race' && !pl.finished && pl.putT <= 0) {
    if (pl.place < before) emit(race, 'overtake', race.player, -1); else if (pl.place > before) emit(race, 'overtaken', race.player, -1);
    pl.worstT += R.step;
    if (pl.place > pl.worst || pl.worstT > 10) { pl.worst = pl.place; pl.worstT = 0; }
    if (pl.worst - pl.place >= 3) { emit(race, 'comeback', race.player, -1); pl.worst = pl.place; pl.worstT = 0; }
  }
}

// bumps: two kart boxes that overlap are pushed apart along the shallower overlap. Side by side they shove sideways
// (heavier karts shove harder); nose to tail the one behind is set back and loses most of its extra speed.
function bumps(race) {
  const ks = race.karts, tr = race.tr, w2 = R.kartHalfW * 2, l2 = R.kartHalfL * 2, lim = tr.H + R.edgeMargin;
  // a few passes, so a kart pushed out of one bump into a third kart is sorted out in the same step
  for (let pass = 0; pass < R.bumpPasses; pass++) for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) {
    const A = ks[a], B = ks[b]; if (A.putT > 0 || B.putT > 0 || A.air !== B.air) continue;
    const g = gapAhead(tr, A.s, B.s), dd = B.d - A.d, os = l2 - Math.abs(g), od = w2 - Math.abs(dd);
    if (os <= 0 || od <= 0) continue;
    const wa = A.dr.weight * (A.dr.shove || 1), wb = B.dr.weight * (B.dr.shove || 1), sa = wb / (wa + wb), sb = wa / (wa + wb);
    if (od / w2 < os / l2) {
      const sg = dd >= 0 ? 1 : -1;
      A.d -= sg * od * sa; B.d += sg * od * sb;
      // a bump never pushes a kart through a rail or past the edge: the edge check of the next step decides
      if (A.d > lim) A.d = lim; if (A.d < -lim) A.d = -lim; if (B.d > lim) B.d = lim; if (B.d < -lim) B.d = -lim;
    } else {
      const front = g >= 0 ? B : A, back = g >= 0 ? A : B;
      back.s -= os; if (back.s < 0) { back.s += tr.L; back.lap--; }
      if (back.v > front.v) back.v = front.v + (back.v - front.v) * R.bumpKeep;
    }
  }
}

function itemsStep(race, dt) {
  const tr = race.tr, ks = race.karts;
  // boxes
  for (let b = 0; b < race.boxes.length; b++) {
    const bx = race.boxes[b];
    if (!bx.live) { bx.t -= dt; if (bx.t <= 0) bx.live = true; continue; }
    if (race.shake.phase === 2) continue;
    for (let j = 0; j < ks.length; j++) {
      const k = ks[j]; if (k.putT > 0 || k.finished) continue;
      if (Math.abs(gapAhead(tr, k.s, bx.s)) < R.kartR + 0.002 && Math.abs(k.d - bx.d) < 0.004) {
        bx.live = false; bx.t = R.boxRespawn;
        if (!k.item) k.item = rollItem(race, k); else if (k.dr.twoItems && !k.item2) k.item2 = rollItem(race, k);
        break;
      }
    }
  }
  // threats: a kart is warned while a shot is on its way; a hit needs the warning shown for R.tell first
  for (let j = 0; j < ks.length; j++) ks[j].threat = false;
  for (let p = 0; p < race.shots.length; p++) {
    const sh = race.shots[p]; if (!sh.live) continue;
    sh.age += dt; sh.life -= dt; if (sh.life <= 0 || race.shake.phase === 2) { sh.live = false; continue; }
    if (sh.type === 'robin' && sh.target >= 0) { const t = ks[sh.target]; sh.d += (t.d - sh.d) * Math.min(1, R.robin.turn * 10 * dt); t.threat = true; }
    sh.s += sh.v * dt; if (sh.s >= tr.L) sh.s -= tr.L;
    const hr = sh.type === 'robin' ? R.robin.hitR : R.snowball.hitR;
    for (let j = 0; j < ks.length; j++) {
      const k = ks[j]; if (k.putT > 0 || k.finished || (j === sh.owner && sh.age < 0.5)) continue;
      if (sh.type === 'robin' && sh.target >= 0 && j !== sh.target) continue;
      const g = gapAhead(tr, sh.s, k.s), rel = sh.v - k.v;
      if (g > 0 && rel > 0 && g / rel < 1.2 && Math.abs(k.d - sh.d) < hr * 2) k.threat = true;
      if (Math.abs(g) < hr && Math.abs(k.d - sh.d) < hr && !k.air) {
        if (k.warnT >= R.tell) { hit(race, k, sh.owner); sh.live = false; break; }
      } else if (j === race.player && g < 0 && g > -0.01 && sh.rel > 0 && Math.abs(k.d - sh.d) < 0.01 && sh.owner !== j) emit(race, 'nearMiss', j, -1);
      if (j === race.player) sh.rel = g;
    }
  }
  for (let j = 0; j < ks.length; j++) { const k = ks[j]; k.warnT = k.threat ? k.warnT + dt : 0; }
  // traps
  for (let p = 0; p < race.traps.length; p++) {
    const tp = race.traps[p]; if (!tp.live) continue;
    tp.life -= dt; if (tp.life <= 0 || race.shake.phase === 2) { tp.live = false; continue; }
    for (let j = 0; j < ks.length; j++) { const k = ks[j]; if (k.putT > 0 || k.air || k.finished) continue; if (Math.abs(gapAhead(tr, tp.s, k.s)) < tp.r && Math.abs(k.d - tp.d) < tp.r) { hit(race, k, tp.owner); tp.live = false; break; } }
  }
  // firecracker bangs: the fuse burns visibly first
  for (let p = 0; p < race.bangs.length; p++) {
    const bg = race.bangs[p]; if (!bg.live) continue;
    const owner = ks[bg.kart]; bg.t -= dt; bg.s = owner.s; bg.d = owner.d;
    if (bg.t > 0) continue;
    bg.live = false;
    for (let j = 0; j < ks.length; j++) { const k = ks[j]; if (j === bg.kart || k.putT > 0) continue; if (Math.abs(gapAhead(tr, bg.s, k.s)) < R.firecracker.radius && Math.abs(k.d - bg.d) < R.firecracker.radius) hit(race, k, bg.kart); }
  }
}

function slipstream(race, dt) {
  const ks = race.karts, tr = race.tr;
  for (let a = 0; a < ks.length; a++) {
    const k = ks[a]; let behind = false;
    for (let b = 0; b < ks.length; b++) { if (a === b) continue; const o = ks[b], g = gapAhead(tr, k.s, o.s); if (g > R.kartR * 2 && g < R.slipDist && Math.abs(o.d - k.d) < R.slipSide) behind = true; }
    k.slipT = behind ? k.slipT + dt * (k.ve.slip || 1) : Math.max(0, k.slipT - dt);
    if (k.slipT >= R.slipTime) { boost(k, R.slipBoost[0], R.slipBoost[1]); k.slipT = 0; }
  }
}

// Globe Shake: warning, then everyone races the ceiling ring, then drops onto the other layout
function shakeStep(race, dt) {
  const sh = race.shake; if (!sh.phase) return;
  sh.t -= dt; if (sh.t > 0) return;
  const ks = race.karts;
  if (sh.phase === 1) {
    sh.phase = 2; sh.t = R.shakeCeiling; sh.from = race.layout;
    const L0 = race.tr.L, C = race.tracks.C;
    for (let j = 0; j < ks.length; j++) { const k = ks[j]; k.frac0 = k.s / L0; k.ceil = 0; k.s = k.frac0 * C.L; k.lastS = k.s; k.d = Math.max(-C.H, Math.min(C.H, k.d * C.H / race.tr.H)); k.air = false; k.hz = 0; k.drifting = false; }
    race.tr = C;
  } else {
    sh.phase = 0;
    const C = race.tracks.C; race.layout = sh.from === 'A' ? 'B' : 'A'; const T = race.tracks[race.layout];
    for (let j = 0; j < ks.length; j++) {
      const k = ks[j]; let f = k.frac0 + (k.ceil + k.s - k.frac0 * C.L) / T.L;
      while (f >= 1) { f -= 1; k.lap++; } k.s = f * T.L; k.lastS = k.s; k.d = Math.max(-T.H, Math.min(T.H, k.d * T.H / C.H)); k.psi = 0;
      if (k.putT > 0) k.putT = 0.01;
      if (k.lap >= R.laps && !k.finished) { k.lap = R.laps - 1; k.s = T.L * 0.999; }
    }
    race.tr = T;
    for (let b = 0; b < race.boxes.length; b++) race.boxes[b].s = R.boxRows[Math.floor(b / R.boxPerRow)] * T.L;
    if (sh.by >= 0) boost(ks[sh.by], R.shakeBoost[0], R.shakeBoost[1]);
  }
}

export function step(race, playerInput) {
  const dt = R.step; race.evN = 0; race.stepN++;
  race.t += dt;
  if (race.phase === 'countdown') {
    const p = race.karts[race.player];
    if (playerInput && playerInput.go && !p.goSeen) { p.goSeen = true; if (race.t > -R.rocketWindow) p.rocket = 1; }
    if (race.t >= 0) {
      race.phase = 'race'; emit(race, 'start', race.player, -1);
      for (let j = 0; j < race.karts.length; j++) { const k = race.karts[j]; if (k.isPlayer ? k.rocket : !k.isPlayer && race.rand() < 0.5) boost(k, R.rocketBoost[0], R.rocketBoost[1] * (k.ve.rocket || 1)); }
    }
  }
  const ks = race.karts;
  for (let j = 0; j < ks.length; j++) {
    const k = ks[j];
    if (k.isPlayer && playerInput && !playerInput.auto) { k.steer = playerInput.steer; k.go = playerInput.go; k.driftIn = playerInput.drift; k.itemIn = playerInput.item; }
    else drive(race, k);
    // a press made while spinning or being put back is kept until the kart can act on it
    const canUse = race.phase === 'race' && k.spinT <= 0 && k.putT <= 0;
    if (k.itemIn && !k.prevItem && canUse) useItem(race, k);
    k.prevItem = k.itemIn && canUse;
  }
  for (let j = 0; j < ks.length; j++) stepKart(race, ks[j], dt);
  bumps(race); slipstream(race, dt); itemsStep(race, dt); shakeStep(race, dt); rank(race);
  if (race.phase === 'race' && race.finishedN === ks.length) race.phase = 'done';
}
// FRAME-END
export { WALL };
