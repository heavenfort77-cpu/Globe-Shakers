// Race model 2 logic (b46, claude/RACE-MODEL.md): the whole dome is road. Karts move freely on the globe's surface
// (floor, fillet, glass up to the top) in 3D; gates along the route count the laps; the Kid tilts gravity; gravity
// surfing and glass leaps. Fixed steps, no three.js: runs in the page and in node. Collisions: dome_phys.js (Jolt).
import { RACE as R, DOME as G, RACE_DRIVERS, RACE_VEHICLES, RACE_CLASSES } from './race_config.js';
// b72: the ride arcs chosen clear of every prop (tools/ride_picks.mjs writes this file)
import { RIDE_PICKS } from './ride_picks.js';
import { TRACKS, TRACK_CONFIG as TC } from './tracks.js';
import { buildLayout, surfaceAt, WALL, meridianTo, S_TOP } from './track_geom.js';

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
  // arc length from the centre (s) and angle round the globe (th) of every point: the dome loop plans with them
  const sArr = new Float32Array(n), th = new Float32Array(n);
  for (let i = 0; i < n; i++) { const i3 = i * 3; surfaceAt(b.pos[i3], b.pos[i3 + 1], b.pos[i3 + 2], S); sArr[i] = S.s; th[i] = Math.atan2(b.pos[i3 + 2], b.pos[i3]); }
  // b63: how much of its own line a rival may keep at each point (0 at a declared pinch, 1 away from it)
  const room = new Float32Array(n).fill(1), pins = (def.pinches || []).filter((p) => (p.lay || layout) === layout);
  if (G.aiPinchLine) for (let i = 0; i < n; i++) for (const p of pins) {
    const d = Math.hypot(b.uv[i * 3] - p.x, b.uv[i * 3 + 1] - p.z);
    room[i] = Math.min(room[i], Math.max(0, Math.min(1, (d - TC.pinchR) / G.aiPinchRamp)));
  }
  const rt = { n, step: b.step, L: b.length, pos: b.pos, nrm: b.nrm, tan, gates, s: sArr, th, currents: [], room,
    // b72: tools/ride_picks.mjs tests arcs itself while it chooses (RIDE_PICKS.check); the game builds the chosen arcs
    ban: RIDE_PICKS.check ? { has: (key, pts, n0, n1) => RIDE_PICKS.check(def.id, layout, key, pts, n0, n1) } : null, picks: (RIDE_PICKS[def.id] || {})[layout] };
  rt.currents = buildCurrents(rt);
  return rt;
}
// snow currents (b53): ribbons through the air where the route bends, so the ribbon cuts the corner; at most two,
// apart from each other; each is a curve arcing toward the globe's centre, inside the glass and above the surface
function buildCurrents(rt) {
  const out = []; if (!G.currentOn) return out;
  // b72: arcs chosen clear of props by tools/ride_picks.mjs ('i:k:try'), used while the route has the sample count they were
  // chosen on (n); otherwise the search below runs as before and tools/ride_picks.py --check reports the stale list
  if (rt.picks && rt.picks.n === rt.n) {
    for (const key of rt.picks.rides) {
      const [i, k, tr] = key.split(':').map(Number), cur = makeCurrent(rt, { i, k, j: (k - i + rt.n) % rt.n }, tr);
      if (cur) out.push(cur);
    }
    return out;
  }
  const n = rt.n, jMin = Math.round(G.curDMin / rt.step), jMax = Math.round(G.curDMax / rt.step), cands = [];
  for (let i = 0; i < n; i += 2) for (let j = jMin; j <= jMax; j += 2) {
    const k = (i + j) % n, c = Math.hypot(rt.pos[k * 3] - rt.pos[i * 3], rt.pos[k * 3 + 1] - rt.pos[i * 3 + 1], rt.pos[k * 3 + 2] - rt.pos[i * 3 + 2]);
    const r = c / (j * rt.step); if (r <= G.curRatioMax) cands.push({ i, j, k, r });
  }
  cands.sort((a, b) => a.r - b.r);
  const gap = Math.round(0.3 / rt.step), gapStart = Math.round(0.15 / rt.step);
  // b63: ring centres sit at least curSpread of a lap apart when the route allows (Halloween's floor route put both in
  // the last third: a player who missed them waited a lap, first ride at 55 s in learn_controls); else as before.
  // (Open: the overlap test reads o.j, which built rings do not carry, so it never applies; left as before.)
  for (const spread of [G.curSpread, 0]) {
    for (const c of cands) {
      if (out.length >= 2) break;
      if (out.some((o) => { const d = Math.abs(((c.i + c.j / 2) - (o.i + o.j / 2) + 1.5 * n) % n - n / 2); return d < (c.j + o.j) / 2 + gap; }) || out.some((o) => n / 2 - Math.abs(Math.abs((c.i + c.j / 2) - (o.i + ((o.k - o.i + n) % n) / 2)) % n - n / 2) < spread * n)) continue;
      // b59: the two rings must not start at the same place either (b53 put both rings of a layout at one spot on every track)
      if (out.some((o) => Math.abs((c.i - o.i + 1.5 * n) % n - n / 2) < gapStart)) continue;
      const cur = makeCurrent(rt, c); if (cur) out.push(cur);
    }
  }
  return out;
}
function makeCurrent(rt, c, only = -1) {  // only: build this height (try index) and no other (b72 picks)
  const S = {}, M = G.curSamples, a = c.i * 3, b = c.k * 3, P0 = [rt.pos[a], rt.pos[a + 1], rt.pos[a + 2]], P2 = [rt.pos[b], rt.pos[b + 1], rt.pos[b + 2]];
  const mid = [(P0[0] + P2[0]) / 2, (P0[1] + P2[1]) / 2, (P0[2] + P2[2]) / 2], d = [-mid[0], TC.domeLift - mid[1], -mid[2]], dl = Math.hypot(d[0], d[1], d[2]);
  // b72: heights tried in order: the old four (each 0.6 of the last), then higher arcs (G.curHigher); an arc that crosses a prop
  // (tools/ride_picks.mjs) is skipped, so the ring keeps its place when a higher arc clears and moves only when none does
  const TRY = [1, 0.6, 0.36, 0.216].concat(G.curHigher);
  for (let tries = 0; tries < TRY.length; tries++) {
    if (only >= 0 && tries !== only) continue;
    const h = G.curHeight * TRY[tries];
    const P1 = [mid[0] + d[0] / dl * 2 * h, mid[1] + d[1] / dl * 2 * h, mid[2] + d[2] / dl * 2 * h], pts = new Float32Array((M + 1) * 3), cum = new Float32Array(M + 1);
    let ok = true;
    for (let q = 0; q <= M; q++) {
      const u = q / M, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
      for (let e = 0; e < 3; e++) pts[q * 3 + e] = w0 * P0[e] + w1 * P1[e] + w2 * P2[e];
      if (q > 0) cum[q] = cum[q - 1] + Math.hypot(pts[q * 3] - pts[q * 3 - 3], pts[q * 3 + 1] - pts[q * 3 - 2], pts[q * 3 + 2] - pts[q * 3 - 1]);
      if (q > 2 && q < M - 2) {
        surfaceAt(pts[q * 3], pts[q * 3 + 1], pts[q * 3 + 2], S);
        if (S.dist < 0.004 || Math.hypot(pts[q * 3], pts[q * 3 + 1] - TC.domeLift, pts[q * 3 + 2]) > TC.globeR - 0.01) ok = false;
      }
    }
    if (!ok || (rt.ban && rt.ban.has(c.i + ':' + c.k + ':' + tries, pts, [rt.nrm[a], rt.nrm[a + 1], rt.nrm[a + 2]], [rt.nrm[b], rt.nrm[b + 1], rt.nrm[b + 2]]))) continue;
    const fu = new Float32Array(G.curFlakes), fo = new Float32Array(G.curFlakes);
    for (let f = 0; f < G.curFlakes; f++) { fu[f] = 0.2 + 0.6 * f / Math.max(1, G.curFlakes - 1); fo[f] = (f % 2 ? -0.6 : 0.6) * G.curHalfW; }
    return { i: c.i, k: c.k, tr: tries, D: c.j * rt.step, P: cum[M], h, pts, cum, n0: [rt.nrm[a], rt.nrm[a + 1], rt.nrm[a + 2]], n1: [rt.nrm[b], rt.nrm[b + 1], rt.nrm[b + 2]], fu, fo };
  }
  return null;
}

const EVENTS = 64;
// b64: sine of the largest tilt: a kart heading straight down a full tilt gets the whole hill share
const HILL_SIN = Math.sin(G.tiltMax * Math.PI / 180);
// b65c: steps of steering memory per kart (longest reaction + 1)
const REACT_N = Math.ceil(Math.max(0.6, ...Object.values(G.rivalReact)) / R.step) + 2;
export function createDomeRace(opts) {
  const def = TRACKS.find((t) => t.id === opts.track), rand = rng(opts.seed || 1);
  const routes = { A: prepRoute(def, 'A'), B: prepRoute(def, 'B') };
  const race = {
    def, routes, layout: opts.layout || 'A', route: routes[opts.layout || 'A'], t: -R.countdown, phase: 'countdown', rand, karts: [], order: [],
    // tilt as a vector in degrees (x and z lean); the eyes look at lookX/lookZ before the hand and the tilt come
    g: [0, -G.gravity, 0], tilt: { phase: 'wait', t: 3, x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, lookX: 0, lookZ: 1, ramp: 0, e: 0, de: 0, knockS: 0 },
    shake: { phase: 0, t: 0, by: -1, used: 0 }, events: [], evN: 0, ringUsed: { A: [0, 0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0, 0] }, finishedN: 0, player: 0, stepN: 0, phys: null, putBacks: 0, gateMisses: 0,
  };
  for (let i = 0; i < EVENTS; i++) race.events.push({ type: '', kart: 0, other: 0 });
  const roster = opts.roster, rt = race.route, S = {};
  // b64 (owner 2026-12-13 11:25): the player takes a random grid slot each race, rivals fill the rest in roster order.
  // Its own random stream (from the seed) so the race's other draws are unchanged
  const order = []; for (let i = 0; i < roster.length; i++) if (!roster[i].player) order.push(i);
  const pi = roster.findIndex((r) => r.player);
  if (pi >= 0) { const gr = rng((opts.seed || 1) * 31 + 17); order.splice(G.gridRandom ? Math.floor(gr() * roster.length) : order.length, 0, pi); }
  const slot = new Array(roster.length); for (let j = 0; j < order.length; j++) slot[order[j]] = j;
  for (let i = 0; i < roster.length; i++) {
    const dr = RACE_DRIVERS[roster[i].driver], ve = RACE_VEHICLES[roster[i].vehicle], cl = RACE_CLASSES[ve.cls];
    // grid: two abreast behind the start gate, along the route (slot from the b64 grid order)
    const gp = slot[i], row = Math.floor(gp / 2), side = gp % 2 ? -1 : 1, back = 6 + row * 7;
    const ri = (rt.n - back) % rt.n, i3 = ri * 3;
    const n = [rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]], f = [rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]];
    const l = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
    surfaceAt(rt.pos[i3] + l[0] * side * 0.006, rt.pos[i3 + 1] + l[1] * side * 0.006, rt.pos[i3 + 2] + l[2] * side * 0.006, S);
    race.karts.push({
      i, driver: roster[i].driver, vehicle: roster[i].vehicle, isPlayer: !!roster[i].player, dr, ve, cl,
      skill: R.skills[roster[i].player ? opts.playerSkill || 'pro' : R.rivalSkill], wob: 0,
      // b65c: steering lag: what the kart saw (angle to its aim point) and how far it had turned, REACT_N steps kept
      react: G.reactOn ? (roster[i].player ? R.skills[opts.playerSkill || 'pro'].react ?? 0 : G.rivalReact[roster[i].driver] ?? R.skills[R.rivalSkill].react ?? 0) : 0,
      angBuf: new Float32Array(REACT_N), yawBuf: new Float32Array(REACT_N), bufI: 0, bufN: 0, yaw: 0, fd: [...f],
      p: [S.x, S.y, S.z], n: [S.nx, S.ny, S.nz], f, vel: [0, 0, 0], s: S.s, air: false, airT: 0,
      p0: [0, 0, 0], v0: [0, 0, 0], warp: false, propHits: 0, kartHits: 0, lastHitT: -9, surf: 0, surfT: 0, vCap: 0,
      lineOff: ((i * 5) % 8 / 7 - 0.5) * 2 * G.aiLineSpread, gate: 0, lap: -1, lastGateT: 0, slowT: 0, putT: 0, ri, finished: false, finishT: 0, riG: ri, putMiss: false, shakeFix: false, place: gp + 1, hm: 1, saidPlace: gp + 1, placeHoldT: 0,
      steer: 0, go: 0, surfIn: false, leapIn: false, leapForce: false, prevSurf: false, prevLeap: false, leapBuf: 0, loopLate: 0, loopLateI: 0, curLate: 0, curLateI: 0, rbT: 0, rb: [0, 0, 0], ringNear: false, worst: gp + 1, worstT: 0, leaps: 0, falls: 0,
      gripIn: false, prevGrip: false, wind: 0, flingT: 0, slingV: 1, flings: 0, boostT: 0, slingT: 0, knockT: 0, loopReady: false, loopI: 0, curReady: -1, hopKind: 0, hopCur: 0, hopD: 0, rideD: 0, rideO: 0,
      flakeMask: 0, loops: 0, rides: 0, lp: new Float32Array(8), lcum: new Float32Array(33),
      hop: false, hopReady: false, hopI: 0, hopFrom: 0, hopT: 0, hopCool: 0, hopSp: 0, hs: [0, 0, 0], ht: [0, 0, 0], hn0: [0, 0, 0], hn1: [0, 0, 0], hb: [0, 0, 0], hf0: [0, 0, 0], hf1: [0, 0, 0],
    });
    race.order.push(i);
  }
  race.player = roster.findIndex((r) => r.player);
  return race;
}

// scratch for surfaceAt, made once
const SF = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, s: 0, dist: 0 };
// scratch for the dome loop's path (b53), made once
const LM = [0, 0, 0, 0], LP = [0, 0, 0], LN = [0, 0, 0], LQ = [0, 0, 0];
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
  const k = race.tilt; k.t -= dt; k.de = 0;
  // b65a: k.e is how far through the tip (0-1), k.de how far it moved this step (drives the knock)
  if (k.phase === 'tilt') { k.ramp = Math.min(1, k.ramp + dt / G.tiltTime); const e = k.ramp * k.ramp * (3 - 2 * k.ramp); k.de = e - k.e; k.e = e; k.x = k.fx + (k.tx - k.fx) * e; k.z = k.fz + (k.tz - k.fz) * e; }
  if (k.t > 0) return;
  if (k.phase === 'wait') {
    if (race.shake.phase) { k.t = 1; return; }
    k.fx = k.x; k.fz = k.z;
    if ((k.x || k.z) && race.rand() < G.tiltLevel) { k.tx = 0; k.tz = 0; }
    else { const az = race.rand() * Math.PI * 2, a = (0.5 + 0.5 * race.rand()) * G.tiltMax; k.tx = Math.cos(az) * a; k.tz = Math.sin(az) * a; }
    // the eyes look the way the globe is about to lean (its change in lean)
    const lx = k.tx - k.fx, lz = k.tz - k.fz, lm = Math.hypot(lx, lz) || 1; k.lookX = lx / lm; k.lookZ = lz / lm;
    k.knockS = Math.min(G.knockMaxScale, Math.hypot(lx, lz) / G.tiltMax); k.e = 0;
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
  // b65c: off the line, look first along its own stretch (last gate to next gate, plus riSpan points each side): where the
  // track crosses itself (workshop B) the nearest point of the whole route can be the other strand, half a lap away
  if (bd > 0.03 * 0.03) {
    const gs = rt.gates, ng = gs.length, from = gs[(k.gate - 1 + ng) % ng] - G.riSpan, span = (gs[k.gate] - gs[(k.gate - 1 + ng) % ng] + L) % L + 2 * G.riSpan;
    for (let j = 0; j <= span; j++) { const i = ((from + j) % L + L) % L, i3 = i * 3, d = (rt.pos[i3] - k.p[0]) ** 2 + (rt.pos[i3 + 1] - k.p[1]) ** 2 + (rt.pos[i3 + 2] - k.p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  }
  if (bd > G.riFar * G.riFar) for (let i = 0; i < L; i++) { const i3 = i * 3, d = (rt.pos[i3] - k.p[0]) ** 2 + (rt.pos[i3 + 1] - k.p[1]) ** 2 + (rt.pos[i3 + 2] - k.p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  k.ri = best;
}
function drive(race, k) {
  const rt = race.route, L = rt.n, best = k.ri;
  // riding a snow current: steer across the ribbon toward the next snowflake not yet taken
  if (k.hop && k.hopKind === 2) {
    const c = rt.currents[k.hopCur]; let tgt = 0;
    if (k.skill.items) for (let f = 0; f < c.fu.length; f++) if (!(k.flakeMask & (1 << f)) && c.fu[f] * c.P > k.rideD) { tgt = c.fo[f]; break; }
    k.bufN = 0; k.steer = Math.max(-1, Math.min(1, (tgt - k.rideO) / (0.3 * G.curHalfW))); k.leapIn = false; k.gripIn = false; return;
  }
  const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), ahead = Math.floor((G.aiLook + sp * G.aiLookSpeed) / rt.step), t3 = ((best + ahead) % L) * 3;
  // each rival keeps its own line across the route; closing on a kart ahead in that line, it pulls out beside it
  let off = k.lineOff;
  for (let j = 0; j < race.karts.length; j++) {
    const o = race.karts[j]; if (o === k || o.putT > 0 || o.air !== k.air) continue;
    const ox = o.p[0] - k.p[0], oy = o.p[1] - k.p[1], oz = o.p[2] - k.p[2], fwd = ox * k.f[0] + oy * k.f[1] + oz * k.f[2];
    const side = ox * (k.n[1] * k.f[2] - k.n[2] * k.f[1]) + oy * (k.n[2] * k.f[0] - k.n[0] * k.f[2]) + oz * (k.n[0] * k.f[1] - k.n[1] * k.f[0]);
    if (fwd > 0 && fwd < G.aiPassLook && Math.abs(side) < R.kartHalfW * 2 + 0.002) off = side > 0 ? -G.aiPassSide : G.aiPassSide;
  }
  off *= Math.min(rt.room[best], rt.room[(best + ahead) % L]);
  const rn3 = t3, rlx = rt.nrm[rn3 + 1] * rt.tan[rn3 + 2] - rt.nrm[rn3 + 2] * rt.tan[rn3 + 1], rly = rt.nrm[rn3 + 2] * rt.tan[rn3] - rt.nrm[rn3] * rt.tan[rn3 + 2], rlz = rt.nrm[rn3] * rt.tan[rn3 + 1] - rt.nrm[rn3 + 1] * rt.tan[rn3];
  let dx = rt.pos[t3] + rlx * off - k.p[0], dy = rt.pos[t3 + 1] + rly * off - k.p[1], dz = rt.pos[t3 + 2] + rlz * off - k.p[2];
  const dn = dx * k.n[0] + dy * k.n[1] + dz * k.n[2]; dx -= dn * k.n[0]; dy -= dn * k.n[1]; dz -= dn * k.n[2];
  const lx = k.n[1] * k.f[2] - k.n[2] * k.f[1], ly = k.n[2] * k.f[0] - k.n[0] * k.f[2], lz = k.n[0] * k.f[1] - k.n[1] * k.f[0];
  const angNow = Math.atan2(dx * lx + dy * ly + dz * lz, dx * k.f[0] + dy * k.f[1] + dz * k.f[2]);
  // b65c: the kart's own turning since last step (signed about its normal, toward +l is positive)
  const fd = k.fd, cr = (fd[1] * k.f[2] - fd[2] * k.f[1]) * k.n[0] + (fd[2] * k.f[0] - fd[0] * k.f[2]) * k.n[1] + (fd[0] * k.f[1] - fd[1] * k.f[0]) * k.n[2];
  const dYaw = Math.atan2(cr, fd[0] * k.f[0] + fd[1] * k.f[1] + fd[2] * k.f[2]); k.yaw += dYaw; fd[0] = k.f[0]; fd[1] = k.f[1]; fd[2] = k.f[2];
  // held by the Kid or set down somewhere new (a turn no kart makes in one step): what it saw before no longer holds
  if (k.putT > 0 || Math.abs(dYaw) > 0.5) k.bufN = 0;
  // b65c: steer from what it saw k.react s ago, less how far it has turned since (a driver feels their own turning)
  const bi = k.bufI; k.angBuf[bi] = angNow; k.yawBuf[bi] = k.yaw; k.bufI = (bi + 1) % REACT_N; if (k.bufN < REACT_N) k.bufN++;
  const back = Math.min(k.bufN - 1, Math.round(k.react / R.step)), oj = (bi - back + REACT_N) % REACT_N;
  const ang = k.angBuf[oj] - (k.yaw - k.yawBuf[oj]);
  if (k.skill.wobble) { k.wob += (race.rand() - 0.5) * 0.3 - k.wob * 0.05; }
  k.steer = Math.max(-1, Math.min(1, ang * 2.5 + k.wob * k.skill.wobble));
  k.go = Math.abs(ang) < 1.3 || sp < 0.3 * top(k) ? 1 : 0;
  k.surfIn = k.skill.items && k.surf > G.aiSurf && Math.abs(ang) < 0.2;
  // rivals do not leap yet (b46); tests can ask a bot to leap through leapForce
  k.leapIn = k.leapForce; k.leapForce = false;
  // b53: rivals take a ready loop or current now and then; grip when close to falling off the glass or sliding sideways
  // on a tilt, and let go for the slingshot once wound up and pointing along the route
  if (k.skill.items && (k.loopReady || k.curReady >= 0) && race.rand() < G.aiMoveChance) k.leapIn = true;
  const vlat = k.vel[0] * lx + k.vel[1] * ly + k.vel[2] * lz, gAway = dot(race.g, k.n);
  const risk = k.s > WALL.sFloor && sp * sp / TC.globeR + G.stick * G.gravity < gAway * G.aiGripMargin;
  // b58: now and then a rival on a tilted floor and a straight winds a slingshot on purpose (held until wound)
  if (k.slingT > 0) k.slingT -= R.step;
  else if (k.skill.items && !k.air && k.s <= WALL.sFloor && Math.abs(ang) < 0.2 && (race.tilt.x || race.tilt.z) && race.rand() < G.aiSlingChance) k.slingT = 2;
  // b65a/b65c: a slide from a tilt knock is caught only after the kart's reaction time (rivals had caught it on the same step)
  if (k.knockT > 0) k.knockT -= R.step;
  k.gripIn = G.gripOn && k.skill.items && !k.air && (risk || k.slingT > 0 || (k.knockT <= 0 && Math.abs(vlat) > G.aiGripSlide * top(k))) && !(k.wind >= 0.9 * G.windMax && Math.abs(ang) < 0.25 && !risk);
  if (k.slingT > 0 && !k.gripIn) k.slingT = 0;
}

function stepKart(race, k, dt) {
  k.p0[0] = k.p[0]; k.p0[1] = k.p[1]; k.p0[2] = k.p[2]; k.v0[0] = k.vel[0]; k.v0[1] = k.vel[1]; k.v0[2] = k.vel[2];
  if (k.putT > 0) {
    k.putT -= dt;
    if (k.putT <= 0) {
      // the Kid sets the kart down at its last gate, facing along the route
      // b65b: after a missed gate, just before that gate instead of the last gate passed
      const rt = race.route, gi = k.putMiss ? (rt.gates[k.gate] - Math.round(G.gateMissBack / rt.step) + rt.n) % rt.n : rt.gates[(k.gate - 1 + rt.gates.length) % rt.gates.length], i3 = gi * 3;
      k.putMiss = false; k.riG = gi;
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
  if (k.leapBuf > 0) k.leapBuf -= dt;
  if (k.loopLate > 0) k.loopLate -= dt;
  if (k.curLate > 0) k.curLate -= dt;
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
  // b64: the drive below works on the base speed; the hill share (k.hm) is put back on after it
  vf /= k.hm;
  // gravity along the surface: downhill speeds up, uphill slows (gravity surfing)
  const gf = dot(g, f), gl = g[0] * lx + g[1] * ly + g[2] * lz;
  vf += gf * dt; vl += gl * dt;
  // b65a (owner 2026-12-13 15:14 knock, not drop; 16:42 "feel weak"): halfway through a tip, floor karts get one
  // sideways kick the way the globe tips, knockSpeed x top x the lean change (tyre grip then settles it in about 0.3 s);
  // holding GRIP keeps the line; never on the glass or in a Globe Shake. The player's 'knock' event (camera jolt, bump
  // sound) fires on the same step
  const tk = race.tilt;
  if (G.knockOn && tk.phase === 'tilt' && tk.e >= 0.5 && tk.e - tk.de < 0.5 && k.s <= WALL.sFloor && !race.shake.phase && !(G.gripOn && k.gripIn)) {
    const side = tk.lookX * lx + tk.lookZ * lz;
    vl += G.knockSpeed * tp * tk.knockS * side;
    k.knockT = k.react;
    if (k.i === race.player) emit(race, 'knock', k.i, Math.round(100 * Math.abs(side) * tk.knockS));
  }
  // grip (b53): held, the felt tyres plant: sideways slide stops and top speed drops; a downhill pull winds them up,
  // and letting go flings the kart forward by the wind (slingshot)
  const gripping = G.gripOn && k.gripIn, tpG = gripping ? tp * G.gripTop : tp;
  if (gripping) k.wind = Math.min(G.windMax, k.wind + Math.hypot(gf, gl) / G.gravity * G.windMax / G.windFill * dt);
  else if (k.prevGrip && k.wind >= G.windMin) {
    // b62: the slingshot is the fastest, longest boost: a full wind holds slingTop x top for slingHold s (part wind: that share)
    const q = k.wind / G.windMax; k.slingV = 1 + (G.slingTop - 1) * q; vf = Math.max(vf + k.wind * tp, k.slingV * tp);
    k.flingT = G.slingHold * q; k.wind = 0; k.flings++; if (k.i === race.player) emit(race, 'fling', k.i, -1);
  }
  else k.wind = 0;
  k.prevGrip = gripping;
  if (k.flingT > 0) k.flingT -= dt;
  if (k.boostT > 0) k.boostT -= dt;
  // engine and drag above top speed; the overflow beyond what a kart can carry fills the surf meter
  const acc = TC.vMax / R.accelTime * k.dr.accel;
  if (go && vf < tpG) vf = Math.min(tpG, vf + acc * dt); else if (!go) vf = Math.max(0, vf - acc * R.coastMul * dt);
  const holdV = k.flingT > 0 ? k.slingV * tp : tp;
  if (k.flingT > 0 && vf < holdV) vf = Math.min(holdV, vf + G.slingPush * tp * dt);
  if (vf > holdV) vf -= (vf - holdV) * G.overDrag * dt;
  if (gripping && vf > tpG) vf -= (vf - tpG) * G.gripBrake * dt;
  if (k.surfIn && !k.prevSurf && k.surf > 0.1) { k.surfT = Math.min(k.surf, G.surfBurst); if (k.i === race.player) emit(race, 'boost', k.i, -1); }
  k.prevSurf = k.surfIn;
  if (k.surfT > 0) { const use = Math.min(k.surfT, dt); k.surfT -= use; k.surf = Math.max(0, k.surf - use); vf += G.surfPush * tp * dt; }
  const carry = tp * (k.flingT > 0 || k.boostT > 0 ? R.boostCap : k.surfT > 0 ? G.surfCap : G.carry);
  if (vf > carry) { if (k.surfT <= 0) k.surf = Math.min(G.surfMax, k.surf + (vf - carry) * G.surfGain * dt); vf = carry; }
  if (vf < -0.3 * tp) vf = -0.3 * tp;
  vl *= Math.exp(-(gripping ? G.gripHold : G.grip) * dt);
  // steering turns the heading about the surface normal
  const w = steer * R.steerRate * k.cl.turn * (k.dr.turn || 1) * Math.min(1, Math.abs(vf) / (0.25 * tp) + 0.2) * dt;
  const c = Math.cos(w), s = Math.sin(w);
  f[0] = f[0] * c + lx * s; f[1] = f[1] * c + ly * s; f[2] = f[2] * c + lz * s; norm(f);
  const nlx = n[1] * f[2] - n[2] * f[1], nly = n[2] * f[0] - n[0] * f[2], nlz = n[0] * f[1] - n[1] * f[0];
  // b64 (owner 2026-12-13 11:25 "Downhill is fast"): on the floor, a tilt makes heading downhill faster and uphill slower,
  // as a share of the kart's own speed (no roll-back when stopped); SURF and the slingshot are worked out before it, unchanged
  if (G.hillOn) {
    const q = k.s <= WALL.sFloor && !race.shake.phase ? Math.max(-1, Math.min(1, gf / (G.gravity * HILL_SIN))) : 0;
    k.hm += (1 + (q > 0 ? G.hillDown : G.hillUp) * q - k.hm) * Math.min(1, G.hillRate * dt);
    vf *= k.hm;
  }
  // all speed together (sideways slides from a tilt included) stays under the cap
  const vt = Math.hypot(vf, vl), cap = tp * R.boostCap; if (vt > cap) { vf *= cap / vt; vl *= cap / vt; }
  k.vel[0] = f[0] * vf + nlx * vl; k.vel[1] = f[1] * vf + nly * vl; k.vel[2] = f[2] * vf + nlz * vl;
  k.p[0] += k.vel[0] * dt; k.p[1] += k.vel[1] * dt; k.p[2] += k.vel[2] * dt;
  stickToSurface(k);
  // on the glass: speed keeps you on (v^2/R + stick >= pull away from the glass); a glass leap springs off it
  // no loop or ride during a Globe Shake (its own moment; a move would end early when the layout swaps)
  const onGlass = k.s > WALL.sFloor, sp2 = dot(k.vel, k.vel), sp = Math.sqrt(sp2);
  // b54: a Leap press is kept for leapBuffer seconds and fires the moment a loop or ride becomes ready (phone fix)
  if (k.leapIn && !k.prevLeap) k.leapBuf = G.leapBuffer;
  // b59: a ride ring just ahead: no new loop is offered there
  k.ringNear = G.currentOn && race.phase === 'race' && ringAhead(race, k);
  const press = k.leapBuf > 0 && !race.shake.phase;
  k.loopReady = false; k.curReady = -1;
  // snow current: Leap at a ribbon's start rides it
  if (G.currentOn && race.phase === 'race' && sp >= G.curMin * tp) {
    const cs = race.route.currents;
    for (let c = 0; c < cs.length; c++) { const q = cs[c].pts; if (Math.hypot(k.p[0] - q[0], k.p[1] - q[1], k.p[2] - q[2]) < G.curEntryR && ringOpenIn(race, c) <= 0 && !(G.gripSkipsRide && G.gripOn && k.gripIn)) k.curReady = c; }
    // b62: with curAuto the ride starts by itself in the ring (no press, no late press)
    if (k.curReady >= 0 && (press || (G.curAuto && !race.shake.phase))) { startRide(race, k, tp, sp); k.prevLeap = k.leapIn; return; }
    // b59: a press up to leapLate after the ring is passed still rides it; the kart glides onto the ribbon (rideBlendT)
    if (k.curReady >= 0 && !G.curAuto) { k.curLate = G.leapLate; k.curLateI = k.curReady; }
    else if (k.curLate > 0) {
      const q = cs[k.curLateI].pts, d = Math.hypot(k.p[0] - q[0], k.p[1] - q[1], k.p[2] - q[2]);
      if (d > G.curEntryR + G.leapLate * tp * 1.5 || race.shake.phase) k.curLate = 0;
      else if (press) { k.curReady = k.curLateI; k.rbT = G.rideBlendT; k.rb[0] = k.p[0]; k.rb[1] = k.p[1]; k.rb[2] = k.p[2]; startRide(race, k, tp, sp); k.prevLeap = k.leapIn; return; }
    }
  } else k.curLate = 0;
  // b64 (owner 2026-12-13 16:29 "how come there a off you pop?"): a Globe Shake's lift to the ceiling is not a fall, so
  // the player's 'fall' event (the Kid's "Off you pop" line and the fall sound) is not sent then; falls are still counted
  if (onGlass && race.phase === 'race') {
    const gAway = dot(g, k.n);
    if (sp2 / TC.globeR + (gripping ? G.gripStick : G.stick) * G.gravity < gAway) { k.air = true; k.airT = 0; k.falls++; k.wind = 0; k.flingT = 0; k.prevGrip = false; if (k.i === race.player && race.shake.phase !== 2) emit(race, 'fall', k.i, -1); return; }
    if (G.hopOn) {
      k.hopReady = sp > G.leapMin * tp && k.hopCool <= 0;
      if (k.hopReady) k.hopI = (k.ri + Math.round(G.hopAhead / race.route.step)) % race.route.n;
      if (k.hopReady && press) startHop(race, k, tp, sp);
    }
    if (G.loopOn && !k.hop) {
      k.loopReady = sp > G.loopMin * tp && k.hopCool <= 0 && !k.ringNear && loopTarget(race, k);
      if (k.loopReady && press) startLoop(race, k, tp, sp);
    }
  }
  // b57: after a loop stops being ready (off the glass, too slow, no spot), a press within leapLate still loops from
  // here to the same landing spot while it stays 1-2 gates ahead; loopLate > 0 keeps the light on
  if (k.loopReady) { k.loopLate = G.leapLate; k.loopLateI = k.loopI; }
  else if (k.loopLate > 0 && !k.hop) {
    const rt = race.route, ahead = ((k.loopLateI - k.ri + rt.n) % rt.n) * rt.step;
    if (!G.loopOn || race.phase !== 'race' || ahead < 0.5 * G.loopDMin || ahead > G.loopDMax + 2 * rt.step) k.loopLate = 0;
    else if (press) { k.loopI = k.loopLateI; startLoop(race, k, tp, Math.max(sp, G.loopMin * tp)); }
  }
  k.prevLeap = k.leapIn;
}
// b64 (owner 2026-12-13 11:25): the blue ring opens on a beat and closes (same timer for everyone). Seconds until ring c
// opens (0 or less while open: minus the seconds it stays open). Rings are staggered by ringStagger
export function ringOpenIn(race, c) {
  if (!G.ringTimerOn) return -1;
  // b70 option A (off unless the owner picks it): a ring stays open until the player has ridden it once in this race
  if (G.ringFirstOpen && !race.ringUsed[race.layout][c]) return -G.ringOpenT;
  const P = G.ringOpenT + G.ringShutT, u = (((race.t + c * G.ringStagger) % P) + P) % P;
  return u < G.ringOpenT ? u - G.ringOpenT : P - u;
}
// b59: a snow current's ring within curPriorityR in front of the kart (loops are not offered there)
function ringAhead(race, k) {
  const cs = race.route.currents; if (!G.currentOn) return false;
  for (let c = 0; c < cs.length; c++) { const q = cs[c].pts, ax = q[0] - k.p[0], ay = q[1] - k.p[1], az = q[2] - k.p[2], d = Math.hypot(ax, ay, az); if (d < G.curPriorityR && ax * k.f[0] + ay * k.f[1] + az * k.f[2] > -G.curEntryR) return true; }
  return false;
}
// dome loop (b53): landing spot = the route point 1-2 gates ahead, on the glass (or within loopEdge of it), that lies
// furthest round the globe from the kart, so the arc over the ceiling is as much of a loop as the route allows
function loopTarget(race, k) {
  const rt = race.route, th0 = Math.atan2(k.p[2], k.p[0]), j0 = Math.round(G.loopDMin / rt.step), j1 = Math.round(G.loopDMax / rt.step);
  let best = -1, bs = -1;
  for (let j = j0; j <= j1; j++) {
    const b = (k.ri + j) % rt.n; if (rt.s[b] < WALL.sFloor - G.loopEdge) continue;
    let d = Math.abs(rt.th[b] - th0); if (d > Math.PI) d = 2 * Math.PI - d;
    if (d > bs) { bs = d; best = b; }
  }
  if (best < 0) return false;
  k.loopI = best; return true;
}
// the loop's path, planned on a map of the dome seen from above its top (distance from the top, angle round):
// a cubic curve from the kart to the landing spot whose middle points are pulled past the top, so it climbs the
// glass, crosses the ceiling upside down near its centre and comes back down. Point u into out (pos) and on (normal)
function loopPoint(k, u, out, on) {
  const L = k.lp, w0 = (1 - u) ** 3, w1 = 3 * u * (1 - u) ** 2, w2 = 3 * u * u * (1 - u), w3 = u ** 3;
  const x = w0 * L[0] + w1 * L[2] + w2 * L[4] + w3 * L[6], z = w0 * L[1] + w1 * L[3] + w2 * L[5] + w3 * L[7];
  const r = Math.hypot(x, z), c = r > 1e-9 ? x / r : 1, sn = r > 1e-9 ? z / r : 0;
  meridianTo(S_TOP - r, LM);
  out[0] = LM[0] * c; out[1] = LM[1]; out[2] = LM[0] * sn; on[0] = LM[2] * c; on[1] = LM[3]; on[2] = LM[2] * sn;
}
function startLoop(race, k, tp, sp) {
  k.leapBuf = 0; k.loopLate = 0; k.curLate = 0;
  const rt = race.route, b = k.loopI, thA = Math.atan2(k.p[2], k.p[0]), rA = S_TOP - k.s, rB = S_TOP - rt.s[b], thB = rt.th[b];
  const L = k.lp; L[0] = rA * Math.cos(thA); L[1] = rA * Math.sin(thA); L[6] = rB * Math.cos(thB); L[7] = rB * Math.sin(thB);
  L[2] = L[0] * G.loopPole; L[3] = L[1] * G.loopPole; L[4] = L[6] * G.loopPole; L[5] = L[7] * G.loopPole;
  loopPoint(k, 0, LQ, LN); k.lcum[0] = 0;
  for (let q = 1; q <= 32; q++) { loopPoint(k, q / 32, LP, LN); k.lcum[q] = k.lcum[q - 1] + Math.hypot(LP[0] - LQ[0], LP[1] - LQ[1], LP[2] - LQ[2]); LQ[0] = LP[0]; LQ[1] = LP[1]; LQ[2] = LP[2]; }
  const D = ((b - k.ri + rt.n) % rt.n) * rt.step;
  k.hopD = k.lcum[32]; k.hopT = Math.max(G.loopTMin, Math.min(G.loopTMax, D / Math.max(sp, 0.5 * tp) * G.loopPace));
  k.hopSp = tp * R.boostCap; k.hopFrom = k.ri; k.hopI = b; k.hopKind = 1;
  k.hop = true; k.air = true; k.airT = 0; k.loopReady = false; k.loops++; k.wind = 0; k.prevGrip = false;
  if (k.i === race.player) emit(race, 'leap', k.i, -1);
}
function loopStep(race, k, dt) {
  k.airT += dt;
  const want = Math.min(1, k.airT / k.hopT) * k.hopD, C = k.lcum;
  let q = 0; while (q < 31 && C[q + 1] < want) q++;
  const u = Math.min(1, (q + (want - C[q]) / Math.max(1e-9, C[q + 1] - C[q])) / 32);
  loopPoint(k, u, LP, LN); loopPoint(k, Math.min(1, u + 0.01), LQ, k.n);
  if (u < 0.99) { k.f[0] = LQ[0] - LP[0]; k.f[1] = LQ[1] - LP[1]; k.f[2] = LQ[2] - LP[2]; norm(k.f); }
  for (let a = 0; a < 3; a++) { k.vel[a] = (LP[a] - k.p[a]) / dt; k.p[a] = LP[a]; k.n[a] = LN[a]; }
  if (k.airT >= k.hopT - 1e-9) { land(race, k, k.hopI, k.hopSp, G.loopCool); k.surf = Math.min(G.surfMax, k.surf + G.loopSurf); k.boostT = G.loopBoostT; }
}
// snow-current ride (b53): along the ribbon at the pace of driving the route it cuts (a little quicker); steering moves
// across it (the edge is slower); snowflakes on it fill the surf meter
function startRide(race, k, tp, sp) {
  k.leapBuf = 0; k.loopLate = 0; k.curLate = 0;
  const c = race.route.currents[k.curReady];
  if (k.i === race.player) race.ringUsed[race.layout][k.curReady] = 1;
  k.hopCur = k.curReady; k.hopKind = 2; k.hopD = c.P; k.rideD = 0; k.rideO = 0; k.flakeMask = 0;
  k.hopT = Math.max(G.curTMin, Math.min(G.curTMax, c.D / Math.max(sp, 0.5 * tp) * G.curPace));
  k.hopSp = Math.min(sp, tp * R.boostCap); k.hopFrom = k.ri; k.hopI = c.k;
  k.hop = true; k.air = true; k.airT = 0; k.curReady = -1; k.rides++; k.wind = 0; k.prevGrip = false;
  if (k.i === race.player) emit(race, 'leap', k.i, -1);
}
function rideStep(race, k, dt) {
  const c = race.route.currents[k.hopCur], W = G.curHalfW, M = G.curSamples;
  k.airT += dt;
  k.rideO = Math.max(-W, Math.min(W, k.rideO + k.steer * G.curSteer * dt));
  const d0 = k.rideD; k.rideD = Math.min(c.P, k.rideD + c.P / k.hopT * (1 - G.curEdgeSlow * Math.abs(k.rideO) / W) * dt);
  for (let f = 0; f < c.fu.length; f++) { const at = c.fu[f] * c.P; if (d0 < at && k.rideD >= at && !(k.flakeMask & (1 << f)) && Math.abs(k.rideO - c.fo[f]) < G.curFlakeR) { k.flakeMask |= 1 << f; k.surf = Math.min(G.surfMax, k.surf + G.curFlakeSurf); if (k.i === race.player) emit(race, 'flake', k.i, f); } }
  let q = 0; while (q < M - 1 && c.cum[q + 1] < k.rideD) q++;
  const t = Math.min(1, (k.rideD - c.cum[q]) / Math.max(1e-9, c.cum[q + 1] - c.cum[q])), P = c.pts, u = k.rideD / c.P;
  for (let a = 0; a < 3; a++) { k.f[a] = P[q * 3 + 3 + a] - P[q * 3 + a]; k.n[a] = c.n0[a] + (c.n1[a] - c.n0[a]) * u; }
  norm(k.f); let dn = dot(k.n, k.f); k.n[0] -= dn * k.f[0]; k.n[1] -= dn * k.f[1]; k.n[2] -= dn * k.f[2]; norm(k.n);
  const lx = k.n[1] * k.f[2] - k.n[2] * k.f[1], ly = k.n[2] * k.f[0] - k.n[0] * k.f[2], lz = k.n[0] * k.f[1] - k.n[1] * k.f[0];
  const ox = P[q * 3] + (P[q * 3 + 3] - P[q * 3]) * t + lx * k.rideO, oy = P[q * 3 + 1] + (P[q * 3 + 4] - P[q * 3 + 1]) * t + ly * k.rideO, oz = P[q * 3 + 2] + (P[q * 3 + 5] - P[q * 3 + 2]) * t + lz * k.rideO;
  let px = ox, py = oy, pz = oz;
  // b59: a late ride glides from where the kart was onto the ribbon
  if (k.rbT > 0) { k.rbT -= dt; const b0 = 1 - Math.max(0, k.rbT) / G.rideBlendT, b = b0 * b0 * (3 - 2 * b0); px = k.rb[0] + (ox - k.rb[0]) * b; py = k.rb[1] + (oy - k.rb[1]) * b; pz = k.rb[2] + (oz - k.rb[2]) * b; }
  k.vel[0] = (px - k.p[0]) / dt; k.vel[1] = (py - k.p[1]) / dt; k.vel[2] = (pz - k.p[2]) / dt; k.p[0] = px; k.p[1] = py; k.p[2] = pz;
  if (k.rideD >= c.P) land(race, k, c.k, k.hopSp, 0);
}
// end of a loop or ride: on the route point, facing along it, gates under the path count as passed
function land(race, k, idx, sp, cool) {
  const rt = race.route, i3 = idx * 3;
  k.hop = false; k.air = false; k.warp = true; k.ri = idx; k.riG = idx; k.hopCool = cool; k.hopKind = 0;
  for (let a = 0; a < 3; a++) { k.p[a] = rt.pos[i3 + a]; k.f[a] = rt.tan[i3 + a]; }
  stickToSurface(k);
  for (let a = 0; a < 3; a++) k.vel[a] = k.f[a] * sp;
  const span = (idx - k.hopFrom + rt.n) % rt.n;
  // b65c: a gate right at the take-off point counts too (fwd 0: it had not been counted, or k.gate would be past it)
  for (let c = 0; c < rt.gates.length && !k.finished; c++) {
    const fwd = (rt.gates[k.gate] - k.hopFrom + rt.n) % rt.n;
    if (fwd >= 0 && fwd <= span) passGate(race, k); else break;
  }
}
// glass leap: a short hop along a fixed arc to the landing ring on the route ahead, then back on the road facing along it
function startHop(race, k, tp, sp) {
  k.leapBuf = 0;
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
  if (k.hopKind === 1) { loopStep(race, k, dt); return; }
  if (k.hopKind === 2) { rideStep(race, k, dt); return; }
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
  k.hop = false; k.air = false; k.warp = true; k.ri = k.hopI; k.riG = k.hopI; k.hopCool = G.hopCool;
  for (let a = 0; a < 3; a++) { k.p[a] = k.ht[a]; k.f[a] = k.hf1[a]; }
  stickToSurface(k);
  for (let a = 0; a < 3; a++) k.vel[a] = k.f[a] * k.hopSp;
  const span = (k.hopI - k.hopFrom + rt.n) % rt.n;
  // b65c: a gate right at the take-off point counts too (fwd 0: it had not been counted, or k.gate would be past it)
  for (let c = 0; c < rt.gates.length && !k.finished; c++) {
    const fwd = (rt.gates[k.gate] - k.hopFrom + rt.n) % rt.n;
    if (fwd >= 0 && fwd <= span) passGate(race, k); else break;
  }
}

// gates: passed when a kart crosses the gate's plane close enough to its centre, in order
function gateCheck(race, k) {
  if (k.putT > 0 || k.finished || k.hop) return;
  const rt = race.route, gi = rt.gates[k.gate], i3 = gi * 3;
  const cx = rt.pos[i3], cy = rt.pos[i3 + 1], cz = rt.pos[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
  const a = (k.p0[0] - cx) * tx + (k.p0[1] - cy) * ty + (k.p0[2] - cz) * tz, b = (k.p[0] - cx) * tx + (k.p[1] - cy) * ty + (k.p[2] - cz) * tz;
  // b65b: first time on the ground after a Globe Shake: take the gate from where the kart really is
  if (k.shakeFix) { if (k.air) return; if (G.gateShakeFix) shakeGate(race, k); k.shakeFix = false; return; }
  const L = rt.n, riG = k.riG; k.riG = k.ri;
  const near = Math.hypot(k.p[0] - cx, k.p[1] - cy, k.p[2] - cz) < G.gatePassR;
  // b65b: passed along the route: the gate's route point lies between last step's nearest point and this one (a step of
  // at most 30 points, findRi's window; a jump is not a pass)
  const moved = (k.ri - riG + L) % L, toGate = (gi - riG + L) % L, along = moved > 0 && moved <= 30 && toGate > 0 && toGate <= moved;
  // b65c: and the kart's own place on the route is beside the gate (a section of track passing close by is not this gate)
  const dI = Math.min((k.ri - gi + L) % L, (gi - k.ri + L) % L);
  if ((a < 0 && b >= 0 || along) && near && dI <= G.gateIdxNear) { passGate(race, k); return; }
  // b65b: past the gate along the route without it counting: the Kid sets the kart down just before it (normal put-back)
  const past = (k.ri - gi + L) % L;
  if (race.phase === 'race' && !k.air && !race.shake.phase && past > 0 && past < L / 2 && past * rt.step >= G.gateMissPast) {
    k.putT = R.putBackTime; k.putMiss = true; k.slowT = 0; race.putBacks++; race.gateMisses++; if (k.i === race.player) emit(race, 'missGate', k.i, -1);
  }
}
function passGate(race, k) {
  const rt = race.route;
  k.lastGateT = race.t;
  if (race.phase === 'race') k.surf = Math.min(G.surfMax, k.surf + G.gateSurf);
  if (k.gate === 0) {
    k.lap++;
    if (k.lap >= R.laps) { k.finished = true; k.finishT = race.t; race.finishedN++; if (k.i === race.player) emit(race, k.place === 1 ? 'win' : 'lose', k.i, -1); }
    else if (k.i === race.player && k.lap === R.laps - 1) emit(race, 'lastLap', k.i, -1);
  }
  k.gate = (k.gate + 1) % rt.gates.length;
  if (race.phase === 'race' && race.shake.phase === 0 && race.shake.used < G.shakeMax && race.rand() < G.shakeChance) startShake(race, k.i);
}
// b65b: after a Globe Shake (run at the kart's first landing) the proportional gate can lie behind where the kart really is on the new layout (it then sat
// 25 s for the timeout, or now would be picked up at once): take the first gate ahead of its nearest route point instead,
// when that is within 2 gates of the proportional one without crossing the finish line; otherwise keep it
function shakeGate(race, k) {
  const rt = race.route, gs = rt.gates, ng = gs.length; let ri = 0, bd = 1e9;
  for (let i = 0; i < rt.n; i++) { const i3 = i * 3, d = (rt.pos[i3] - k.p[0]) ** 2 + (rt.pos[i3 + 1] - k.p[1]) ** 2 + (rt.pos[i3 + 2] - k.p[2]) ** 2; if (d < bd) { bd = d; ri = i; } }
  let g = 0; while (g < ng && gs[g] <= ri) g++; if (g === ng) g = 0;
  // gate 0 (the finish) counts as coming after the last gate, so a move toward it is fine but never across it
  const atG = g === 0 ? ng : g, atK = k.gate === 0 ? ng : k.gate;
  if (Math.abs(atG - atK) <= 2) { k.gate = g; k.ri = ri; k.riG = ri; }
}
export function startShake(race, by) { race.shake.phase = 1; race.shake.t = G.shakeWarn; race.shake.by = by; race.shake.used++; emit(race, 'shake', by, -1); }
function shakeStep(race, dt) {
  const sh = race.shake; if (!sh.phase) return;
  sh.t -= dt; if (sh.t > 0) return;
  if (sh.phase === 1) { sh.phase = 2; sh.t = G.shakeCeiling; }
  else {
    // back down: the route swaps layout; each kart's next gate keeps its share of the lap
    sh.phase = 0; const from = race.route; race.layout = race.layout === 'A' ? 'B' : 'A'; race.route = race.routes[race.layout];
    for (let j = 0; j < race.karts.length; j++) { const k = race.karts[j]; k.gate = Math.min(race.route.gates.length - 1, Math.round(k.gate / from.gates.length * race.route.gates.length)); k.ri = race.route.gates[(k.gate - 1 + race.route.gates.length) % race.route.gates.length]; k.riG = k.ri; k.shakeFix = true; k.lastGateT = race.t; if (k.hop) { k.hopI = k.ri; k.hopFrom = k.ri; if (k.hopKind) land(race, k, k.ri, k.hopSp, 0); } }
  }
}
function prog(race, k) {
  if (k.finished) return 1e6 - k.finishT;
  const rt = race.route, gi = rt.gates[k.gate], i3 = gi * 3;
  let d = Math.hypot(k.p[0] - rt.pos[i3], k.p[1] - rt.pos[i3 + 1], k.p[2] - rt.pos[i3 + 2]);
  // during a loop or ride: along the route from the point between take-off and landing that matches the time flown
  // (gates under the flown part count as passed, as they will at landing)
  let gate = k.gate === 0 ? rt.gates.length : k.gate;
  if (k.hop && k.hopKind) {
    const flown = (k.hopI - k.hopFrom + rt.n) % rt.n * Math.min(1, k.airT / k.hopT); let g = k.gate;
    for (let c = 0; c < rt.gates.length; c++) { const off = (rt.gates[g] - k.hopFrom + rt.n) % rt.n; if (off > 0 && off <= flown) { gate++; g = (g + 1) % rt.gates.length; } else break; }
    d = (((rt.gates[g] - k.hopFrom + rt.n) % rt.n) - flown) * rt.step;
  }
  return k.lap * 1000 + gate - Math.min(1, d / (G.gateGap * 2));
}
function rank(race) {
  const o = race.order;
  for (let a = 1; a < o.length; a++) { const x = o[a], px = prog(race, race.karts[x]); let b = a - 1; while (b >= 0 && prog(race, race.karts[o[b]]) < px) { o[b + 1] = o[b]; b--; } o[b + 1] = x; }
  const pl = race.karts[race.player];
  for (let a = 0; a < o.length; a++) race.karts[o[a]].place = a + 1;
  if (race.phase === 'race' && !pl.finished) {
    // b64 (owner 2026-12-13 16:30 "how i was over take when i see no one"): the Kid calls an overtake only once the new place
    // has held callHold s and not while the player rides, flies or a Globe Shake runs (34% of calls were places swapped
    // back within 1 s by karts side by side; 32% came while the player or the passer was in the air or in a Shake)
    if (pl.place === pl.saidPlace) pl.placeHoldT = 0;
    else if (race.shake.phase || pl.hop || pl.air) pl.placeHoldT = 0;
    else if ((pl.placeHoldT += R.step) >= R.callHold) { const up = pl.place < pl.saidPlace; emit(race, up ? 'overtake' : 'overtaken', race.player, up ? o[pl.place] : o[pl.place - 2]); pl.saidPlace = pl.place; pl.placeHoldT = 0; }
    pl.worstT += R.step; if (pl.place > pl.worst || pl.worstT > 10) { pl.worst = pl.place; pl.worstT = 0; }
    // b67: worst starts at the kart's grid place (was 8, from when the player always started last: since b64's random grid
    // slot a 'comeback' fired at every start and drowned the globe's start line)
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
    // during a loop or ride the nearest route point means nothing (over the ceiling, in the air): keep the take-off point
    if (k.hop) { if (k.isPlayer && playerInput && !playerInput.auto) k.steer = playerInput.steer; else drive(race, k); continue; }
    if (k.isPlayer && playerInput && !playerInput.auto) { findRi(race, k); k.steer = playerInput.steer; k.go = playerInput.go; k.surfIn = playerInput.surf; k.leapIn = playerInput.leap; k.gripIn = !!playerInput.grip; }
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
