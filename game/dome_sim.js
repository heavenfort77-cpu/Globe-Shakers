// Race model 2 logic (b46, claude/RACE-MODEL.md): the whole dome is road. Karts move freely on the globe's surface
// (floor, fillet, glass up to the top) in 3D; gates along the route count the laps; the Kid tilts gravity; gravity
// surfing and snow-current rides. Fixed steps, no three.js: runs in the page and in node. Collisions: dome_phys.js (Jolt).
import { RACE as R, DOME as G, RACE_DRIVERS, RACE_VEHICLES, RACE_CLASSES, KID_PLAY, PERKS, SET_PIECE } from './race_config.js';
// b72: the ride arcs chosen clear of every prop (tools/ride_picks.mjs writes this file)
import { RIDE_PICKS } from './ride_picks.js';
import { TRACKS, TRACK_CONFIG as TC } from './tracks.js';
import { buildLayout, surfaceAt, WALL } from './track_geom.js';
import { ROAD_SNOW as RS, SNOW_ROAD as SR } from './race_config.js';
import { busyOf, hasPuddles, createPuddles, puddlesAt, puddlesStep, puddleLane, hasEggs, createEggs, eggsAt, eggsStep, eggLane, hasBelts, createBelts, beltsAt, beltsStep, beltLane, hasIce, prepIce, iceUnder, hasGhosts, createGhosts, ghostsAt, ghostsStep, ghostLane, hasWorks, createWorks, worksAt, worksStep, worksLane, hasFire, createFire, fireAt, fireStep, fireLane, hasTrain, createTrain, crossingOf, trainStep, trainHit, trainWait } from './set_piece.js';
import { prepBanks, prepStretches, stretchAt, snowAt, latAt, offRoad } from './road_shape.js';
import { ceilingTwin, skyOf, createFlight, setFlight, flightAt, lapShare, atShare } from './shake_ride.js';
import { createKidPlay, createKartPlay, glance, move, botBrace, kartPlay, earner, shakeBegins, shakeEnds } from './kid_play.js';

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
  const rt = { track: def.id, n, step: b.step, L: b.length, pos: b.pos, nrm: b.nrm, tan, gates, s: sArr, th, currents: [], room,
    // b72: tools/ride_picks.mjs tests arcs itself while it chooses (RIDE_PICKS.check); the game builds the chosen arcs
    ban: RIDE_PICKS.check ? { has: (key, pts, n0, n1) => RIDE_PICKS.check(def.id, layout, key, pts, n0, n1) } : null, picks: (RIDE_PICKS[def.id] || {})[layout] };
  // b119: where the road runs over itself (tracks.js crossings): route points of both strands; no tube flies over one
  rt.cross2 = []; for (const c of def.crossings || []) { let at = -1; for (let i = 0; i < n; i++) if (Math.hypot(b.uv[i * 3] - c.x, b.uv[i * 3 + 1] - c.z) < 0.03 && (at < 0 || i - at > 60)) { at = i; rt.cross2.push(i); } }
  // no gate at a crossing: its lanterns would stand on the other road
  for (let g = 1; g < gates.length; g++) for (const c of rt.cross2) if (Math.abs(gates[g] - c) < G.crossGate) gates[g] = gates[g] < c ? c - G.crossGate : c + G.crossGate;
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
    // b117: one tube a lap: the globe's chosen pick first
    const pk = ((G.curPick || {})[rt.track] || {})[rt.picks === (RIDE_PICKS[rt.track] || {}).B ? 'B' : 'A'] || 0, rides = rt.picks.rides;
    for (const key of pk && G.curMax === 1 ? [rides[pk], ...rides] : rides) {
      const [i, k, tr] = key.split(':').map(Number), cur = makeCurrent(rt, { i, k, j: (k - i + rt.n) % rt.n }, tr);
      if (cur && out.length < G.curMax) out.push(cur);
    }
    return out;
  }
  const n = rt.n, jMin = Math.round(G.curDMin / rt.step), jMax = Math.round(G.curDMax / rt.step), cands = [];
  for (let i = 0; i < n; i += 2) for (let j = jMin; j <= jMax; j += 2) {
    const k = (i + j) % n, c = Math.hypot(rt.pos[k * 3] - rt.pos[i * 3], rt.pos[k * 3 + 1] - rt.pos[i * 3 + 1], rt.pos[k * 3 + 2] - rt.pos[i * 3 + 2]);
    if (rt.cross2.some((q) => (q - i + n) % n < j)) continue;
    const r = c / (j * rt.step); if (r <= (G.curRatioFor[rt.track] ?? G.curRatioMax)) cands.push({ i, j, k, r });
  }
  cands.sort((a, b) => a.r - b.r);
  const gap = Math.round(0.3 / rt.step), gapStart = Math.round(0.15 / rt.step);
  // b63: ring centres sit at least curSpread of a lap apart when the route allows (Halloween's floor route put both in
  // the last third: a player who missed them waited a lap, first ride at 55 s in learn_controls); else as before.
  // (Open: the overlap test reads o.j, which built rings do not carry, so it never applies; left as before.)
  for (const spread of [G.curSpread, 0]) {
    for (const c of cands) {
      if (out.length >= G.curMax) break;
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
// b93 perks: every key's plain value (no perk); a kart's own set is made once at the start of a race
const NO_PERK = { bumpKeep: 0, windRate: 1, flakeMul: 1, lastTop: 1, gateBoost: 0, freeBeats: 0, ringR: 1, snowFeel: 1, slingMore: 0, gripTop: G.gripTop, boostMul: 1, fill: 1, rideMul: 1, lapFill: 0, hitMul: 1, bounce: 0, bounceTop: 1, knockFeel: 1 };
function perksOf(r, on) { return on ? { ...NO_PERK, ...PERKS.rider[r.driver], ...PERKS.vehicle[r.vehicle] } : { ...NO_PERK }; }
// b64: sine of the largest tilt: a kart heading straight down a full tilt gets the whole hill share
const HILL_SIN = Math.sin(G.tiltMax * Math.PI / 180);
// b65c: steps of steering memory per kart (longest reaction + 1)
const REACT_N = Math.ceil(Math.max(0.6, ...Object.values(G.rivalReact)) / R.step) + 2;
export function createDomeRace(opts) {
  const def = TRACKS.find((t) => t.id === opts.track), rand = rng(opts.seed || 1);
  const routes = { A: prepRoute(def, 'A'), B: prepRoute(def, 'B') };
  if (RS.on) { prepBanks(routes.A); prepBanks(routes.B); }
  if (G.shakeRide) for (const L of ['A', 'B']) { routes[L].up = ceilingTwin(routes[L]); routes[L].sky = skyOf(def.id, L, routes[L].n); }
  if (hasPuddles(def.id)) for (const L of ['A', 'B']) routes[L].puddles = puddlesAt(routes[L]);
  if (hasEggs(def.id)) for (const L of ['A', 'B']) routes[L].eggs = eggsAt(routes[L]);
  if (hasBelts(def.id) && opts.setPiece !== false) for (const L of ['A', 'B']) routes[L].belts = beltsAt(routes[L]);
  if (hasIce(def.id) && opts.setPiece !== false) for (const L of ['A', 'B']) prepIce(routes[L]);
  if (hasGhosts(def.id)) for (const L of ['A', 'B']) routes[L].ghosts = ghostsAt(routes[L]);
  if (hasWorks(def.id)) for (const L of ['A', 'B']) routes[L].works = worksAt(routes[L]);
  if (hasFire(def.id)) for (const L of ['A', 'B']) routes[L].fire = fireAt(routes[L]);
  if (hasTrain(def.id)) for (const L of ['A', 'B']) routes[L].cross = crossingOf(routes[L]);
  // b117: the road's own deep snow keeps clear of the globe's set-piece (busy: start and length in route points)
  if (RS.on && SR.on && SR.globes[def.id] && opts.snowRoad !== false) for (const L of ['A', 'B']) { const rt = routes[L]; rt.busy = busyOf(rt); prepStretches(rt, SR.globes[def.id]); }
  const race = {
    def, routes, layout: opts.layout || 'A', route: routes[opts.layout || 'A'], t: -R.countdown, phase: 'countdown', rand, karts: [], order: [],
    // tilt as a vector in degrees (x and z lean); the eyes look at lookX/lookZ before the hand and the tilt come
    g: [0, -G.gravity, 0], train: opts.setPiece !== false && hasTrain(def.id) ? createTrain() : null, fire: opts.setPiece !== false && hasFire(def.id) ? createFire() : null, fireworks: opts.setPiece !== false && hasWorks(def.id) ? createWorks() : null, ghosts: opts.setPiece !== false && hasGhosts(def.id) ? createGhosts() : null, belts: opts.setPiece !== false && hasBelts(def.id) ? createBelts() : null, puddles: opts.setPiece !== false && hasPuddles(def.id) ? createPuddles(opts.seed || 1) : null, eggs: opts.setPiece !== false && hasEggs(def.id) ? createEggs() : null, tilt: { phase: 'wait', t: 3, x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, lookX: 0, lookZ: 1, ramp: 0, e: 0, de: 0, knockS: 0 },
    shake: { phase: 0, t: 0, by: -1, used: 0 }, events: [], evN: 0, ringUsed: { A: [0, 0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0, 0] }, finishedN: 0, player: 0, stepN: 0, phys: null, dodges: 0, putBacks: 0, gateMisses: 0,
    // b91 the Kid's eyes and shake as play (kid_play.js); autoP: the player is on autopilot (bot taps)
    kp: createKidPlay(opts, rng), autoP: true,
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
      i, driver: roster[i].driver, vehicle: roster[i].vehicle, isPlayer: !!roster[i].player, dr, cl,
      skill: R.skills[roster[i].player ? opts.playerSkill || 'pro' : R.rivalSkill], wob: 0,
      // b65c: steering lag: what the kart saw (angle to its aim point) and how far it had turned, REACT_N steps kept
      react: G.reactOn ? (roster[i].player ? R.skills[opts.playerSkill || 'pro'].react ?? 0 : G.rivalReact[roster[i].driver] ?? R.skills[R.rivalSkill].react ?? 0) : 0,
      angBuf: new Float32Array(REACT_N), yawBuf: new Float32Array(REACT_N), bufI: 0, bufN: 0, yaw: 0, fd: [...f],
      p: [S.x, S.y, S.z], n: [S.nx, S.ny, S.nz], f, vel: [0, 0, 0], s: S.s, air: false, airT: 0,
      p0: [0, 0, 0], v0: [0, 0, 0], warp: false, propHits: 0, kartHits: 0, lastHitT: -9, surf: 0, surfT: 0,
      lineOff: ((i * 5) % 8 / 7 - 0.5) * 2 * G.aiLineSpread, gate: 0, lap: -1, lastGateT: 0, slowT: 0, putT: 0, ri, finished: false, finishT: 0, riG: ri, putMiss: false, shakeFix: false, place: gp + 1, hm: 1, saidPlace: gp + 1, placeHoldT: 0,
      steer: 0, go: 0, surfIn: false, prevSurf: false, worst: gp + 1, worstT: 0, falls: 0,
      gripIn: false, prevGrip: false, wind: 0, flingT: 0, slingV: 1, flings: 0, slingT: 0, knockT: 0, curReady: -1, hopCur: 0, rideD: 0, rideO: 0,
      kp: createKartPlay(), fl: createFlight(), pk: perksOf(roster[i], PERKS.on && opts.perks !== false), flakeMask: 0, rides: 0, rb: 1, snow: 1, snowH: 0, snowR: 0, off: 0, meet: 0, trainFix: false, ice: 0, slide: 0, belt: 0, burnT: 0, burnV: 1, fireRun: 0, wait: false, swing: false,
      hop: false, hopI: 0, hopFrom: 0, hopT: 0, hopSp: 0,
    });
    race.order.push(i);
  }
  race.player = roster.findIndex((r) => r.player);
  return race;
}

// scratch for surfaceAt, made once
const SF = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, s: 0, dist: 0 };
// scratch for the dome loop's path (b53), made once
const SH = { gate: 0, ri: 0 }, V3 = [0, 0, 0];  // b97: scratch for the ceiling ride
// FRAME-START (per-step code: no allocation, no closures, no lookups by name)
function emit(race, type, kart, other) { if (race.evN >= EVENTS) return; const e = race.events[race.evN++]; e.type = type; e.kart = kart; e.other = other; }
// b87 rubber band: k.rb scales a rival's top speed by its gap to the player (set in rank; 1 for the player and when off)
// b86: k.snow slows a kart in deep snow beside the road (1 on the road, in the air, on the glass)
function top(k) { return TC.vMax * k.cl.top * k.rb * k.snow * k.kp.daze * (k.burnT > 0 ? k.burnV : 1) * (k.lap >= R.laps - 1 ? k.pk.lastTop : 1); }
// b87: the speed cap stays on the kart's own top speed (cause: dome_sim_test 'over the speed cap 1.43-1.54x' with rb > 1 /
// removed by: caps read capOf, not top * boostCap / proof: dome_sim_test speed-cap lines)
function capOf(k) { return TC.vMax * k.cl.top * R.boostCap; }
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
  const k = race.tilt; k.t -= dt; k.de = 0; race.kp.eyesT += dt;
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
    k.phase = 'eyes'; k.t = race.kp.eyes; glance(race); emit(race, 'tiltEyes', -1, -1);
  // b91: a bluff: the eyes turn away again, no mittens, no tilt; the next glance comes sooner
  } else if (k.phase === 'eyes' && race.kp.bluff) { k.phase = 'wait'; k.t = KID_PLAY.brace.bluffWait; emit(race, 'bluff', -1, -1); }
  else if (k.phase === 'eyes') { k.phase = 'hand'; k.t = G.handLead; }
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
  if (k.hop) {
    const c = rt.currents[k.hopCur]; let tgt = 0;
    if (k.skill.items) for (let f = 0; f < c.fu.length; f++) if (!(k.flakeMask & (1 << f)) && c.fu[f] * c.P > k.rideD) { tgt = c.fo[f]; break; }
    k.bufN = 0; k.steer = Math.max(-1, Math.min(1, (tgt - k.rideO) / (0.3 * G.curHalfW))); k.gripIn = false; return;
  }
  // b86: a driver with a slow reaction looks further ahead to make up for it (aiReactLook x reaction time x speed): without it
  // rivals ran wide into the deep snow in 22% of floor time (1.6% with instant steering, tests/_offroad probe)
  const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), ahead = Math.floor((G.aiLook + sp * (G.aiLookSpeed + G.aiReactLook * k.react)) / rt.step), t3 = ((best + ahead) % L) * 3;
  // each rival keeps its own line across the route; closing on a kart ahead in that line, it pulls out beside it
  let off = k.lineOff;
  for (let j = 0; j < race.karts.length; j++) {
    const o = race.karts[j]; if (o === k || o.putT > 0 || o.air !== k.air) continue;
    const ox = o.p[0] - k.p[0], oy = o.p[1] - k.p[1], oz = o.p[2] - k.p[2], fwd = ox * k.f[0] + oy * k.f[1] + oz * k.f[2];
    const side = ox * (k.n[1] * k.f[2] - k.n[2] * k.f[1]) + oy * (k.n[2] * k.f[0] - k.n[0] * k.f[2]) + oz * (k.n[0] * k.f[1] - k.n[1] * k.f[0]);
    if (fwd > 0 && fwd < G.aiPassLook && Math.abs(side) < R.kartHalfW * 2 + 0.002) off = side > 0 ? -G.aiPassSide : G.aiPassSide;
  }
  off *= Math.min(rt.room[best], rt.room[(best + ahead) % L]);
  // b86: deep snow beside the road slows everyone, so a rival racing to win keeps its line on the road: the aim stays within
  // aiRoadKeep of the centre, and a rival already drifting onto the snow aims back in by how far it is out (aiSnowBack)
  if (RS.on && k.s <= WALL.sFloor) {
    const lat = latAt(rt, best, k.p[0], k.p[1], k.p[2]), lim = G.aiRoadKeep, over = Math.abs(lat) - lim;
    off = Math.max(-lim, Math.min(lim, off));
    if (over > 0) off -= Math.sign(lat) * over * G.aiSnowBack;
    // b99: a deep snow stretch where it aims: along the clear line
    const ti = (best + ahead) % L; if (rt.sdAim && rt.sdAim[ti]) off = rt.sdL[ti] + off * SR.aiKeep;
  }
  // b103: the player's kart never stops by itself, so its autopilot swings round the train's nose, as do the rivals whose line
  // is on that side
  k.wait = race.train ? trainWait(race, k, sp) : false; k.swing = k.wait && (k.i === race.player || k.lineOff * rt.crossSide > 0);
  if (k.swing) off = rt.crossSide * SET_PIECE.train.swing;
  // b104: the dragon's fire ahead: over to the clear side
  if (race.fire) { const ln = fireLane(race, k, sp); if (ln) off = ln; }
  // b105: a rocket landing ahead: over to the clear side
  if (race.fireworks) { const ln = worksLane(race, k, sp); if (ln) off = ln; }
  // b107: a ghost drifting over the road ahead: the side with more room
  if (race.ghosts) { const ln = ghostLane(race, k, sp); if (ln) off = ln; }
  // b109: conveyor belts: the one that runs forward
  if (race.belts) { const ln = beltLane(race, k); if (ln) off = ln; }
  // b110: chocolate puddles, giant eggs: the free half of the road
  if (race.puddles) { const ln = puddleLane(race, k, sp); if (ln) off = ln; }
  if (race.eggs) { const ln = eggLane(race, k, sp); if (ln) off = ln; }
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
  // b103: the train is coming: those who don't swing round it lift off (no BOOST) until the road is free
  if (k.wait && !k.swing) k.go = 0;
  k.surfIn = !(k.wait && !k.swing) && k.skill.items && k.surf > G.aiSurf && Math.abs(ang) < 0.2;
  // b53: rivals grip when close to falling off the glass or sliding sideways on a tilt, and let go for the slingshot
  // once wound up and pointing along the route (b74: rides start by themselves in the ring, for rivals too)
  const vlat = k.vel[0] * lx + k.vel[1] * ly + k.vel[2] * lz, gAway = dot(race.g, k.n);
  const risk = k.s > WALL.sFloor && sp * sp / TC.globeR + G.stick * G.gravity < gAway * G.aiGripMargin;
  // b58: now and then a rival on a tilted floor and a straight winds a slingshot on purpose (held until wound)
  if (k.slingT > 0) k.slingT -= R.step;
  else if (k.skill.items && !k.air && k.s <= WALL.sFloor && Math.abs(ang) < 0.2 && (race.tilt.x || race.tilt.z) && race.rand() < G.aiSlingChance) k.slingT = 2;
  // b65a/b65c: a slide from a tilt knock is caught only after the kart's reaction time (rivals had caught it on the same step)
  if (k.knockT > 0) k.knockT -= R.step;
  const braceIn = botBrace(race, k);
  k.gripIn = braceIn || G.gripOn && k.skill.items && !k.air && (risk || k.slingT > 0 || (k.knockT <= 0 && Math.abs(vlat) > (k.ice > 0 ? SET_PIECE.ice.aiSlide : G.aiGripSlide) * top(k))) && !(k.wind >= 0.9 * G.windMax && Math.abs(ang) < 0.25 && !risk);
  if (k.slingT > 0 && !k.gripIn) k.slingT = 0;
}

function stepKart(race, k, dt) {
  if (k.burnT > 0) k.burnT -= dt;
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
  // b86 deep snow (owner 2026-12-20 "slow areas beside the track", "snow outside of track should pile higher"): the snow
  // height under the kart (the drawn bank, road_shape.js) slows it by up to RS.slow; race.js lifts the kart by k.snowH
  if (RS.on) { 
    k.snowH = 0; k.snowR = 0;
    if (!race.route.ceiling && !k.air && !k.hop && k.s <= WALL.sFloor) { const lat = latAt(race.route, k.ri, k.p[0], k.p[1], k.p[2]); k.snowH = snowAt(race.route, k.ri, lat); k.snowR = stretchAt(race.route, k.ri, lat); }
    // b99: on the road's own deep snow BOOST ploughs through (SR.plough of the slow-down stays)
    // b117: off the road, wherever that is (glass, floor past the banks), slows as well; the bigger of the two counts
    k.off = RS.far.on && race.phase === 'race' && !race.route.ceiling && !k.air && !k.hop && !k.fl.m ? offRoad(race.route, k.ri, k.p[0], k.p[1], k.p[2]) : 0;
    k.snow = 1 - k.pk.snowFeel * Math.max(RS.slow * (k.snowH + k.snowR * (k.surfT > 0 ? SR.plough : 1)) / RS.bank.h, RS.far.slow * k.off); k.snowH += k.snowR;
  }
  // b108: bare ice under the kart: a little faster, unless GRIP bites
  k.ice = race.route.iceK ? iceUnder(race, k) : 0; const IC = SET_PIECE.ice;
  const g = race.g, tp = top(k) * (1 + (k.gripIn ? 0 : IC.fast * k.ice));
  let steer = k.steer, go = k.go;
  if (race.phase === 'countdown') { steer = 0; go = 0; }
  if (k.fl.m) { flightStep(race, k, dt); return; }
  if (k.hop) { rideStep(race, k, dt); return; }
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
      const sp = Math.sqrt(dot(k.vel, k.vel)), cap = capOf(k); if (sp > cap) { k.vel[0] *= cap / sp; k.vel[1] *= cap / sp; k.vel[2] *= cap / sp; }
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
    vl += G.knockSpeed * tp * tk.knockS * side * k.pk.knockFeel;
    k.knockT = k.react;
    if (k.i === race.player) emit(race, 'knock', k.i, Math.round(100 * Math.abs(side) * tk.knockS * k.pk.knockFeel));
  }
  // grip (b53): held, the felt tyres plant: sideways slide stops and top speed drops; a downhill pull winds them up,
  // and letting go flings the kart forward by the wind (slingshot)
  const gripping = G.gripOn && k.gripIn, tpG = gripping ? tp * k.pk.gripTop : tp;
  if (gripping) k.wind = Math.min(G.windMax, k.wind + Math.hypot(gf, gl) / G.gravity * G.windMax / G.windFill * k.pk.windRate * dt);
  else if (k.prevGrip && k.wind >= G.windMin) {
    // b62: the slingshot is the fastest, longest boost: a full wind holds slingTop x top for slingHold s (part wind: that share)
    const q = k.wind / G.windMax; k.slingV = 1 + (G.slingTop - 1) * q; vf = Math.max(vf + k.wind * tp, k.slingV * tp);
    k.flingT = (G.slingHold + k.pk.slingMore) * q; k.wind = 0; k.flings++; move(race, k, 1, emit); if (k.i === race.player) emit(race, 'fling', k.i, -1);
  }
  else k.wind = 0;
  k.prevGrip = gripping;
  if (k.flingT > 0) k.flingT -= dt;
  // engine and drag above top speed; the overflow beyond what a kart can carry fills the surf meter
  const acc = TC.vMax / R.accelTime * k.dr.accel;
  if (go && vf < tpG) vf = Math.min(tpG, vf + acc * dt); else if (!go) vf = Math.max(0, vf - acc * R.coastMul * dt);
  const holdV = k.flingT > 0 ? k.slingV * tp : tp;
  if (k.flingT > 0 && vf < holdV) vf = Math.min(holdV, vf + G.slingPush * tp * dt);
  if (vf > holdV) vf -= (vf - holdV) * G.overDrag * dt;
  if (gripping && vf > tpG) vf -= (vf - tpG) * G.gripBrake * dt;
  if (k.surfIn && !k.prevSurf && k.surf > 0.1) { k.surfT = Math.min(k.surf, G.surfBurst); move(race, k, 3, emit); if (k.i === race.player) emit(race, 'boost', k.i, -1); }
  k.prevSurf = k.surfIn;
  if (k.surfT > 0) { const use = Math.min(k.surfT, dt); k.surfT -= use; k.surf = Math.max(0, k.surf - use); vf += G.surfPush * tp * dt; }
  const carry = tp * (k.flingT > 0 ? R.boostCap : k.surfT > 0 ? Math.min(R.boostCap, G.surfCap * k.pk.boostMul) : G.carry);
  if (vf > carry) { if (k.surfT <= 0) k.surf = Math.min(G.surfMax, k.surf + (vf - carry) * G.surfGain * k.pk.fill * dt); vf = carry; }
  if (vf < -0.3 * tp) vf = -0.3 * tp;
  // on ice only a share of the hold is left
  const held = 1 - (1 - (gripping ? IC.holdGrip : IC.hold)) * k.ice;
  vl *= Math.exp(-(gripping ? G.gripHold : G.grip) * held * dt);
  // steering turns the heading about the surface normal
  const w = steer * R.steerRate * k.cl.turn * (k.dr.turn || 1) * Math.min(1, Math.abs(vf) / (0.25 * tp) + 0.2) * dt;
  const c = Math.cos(w), s = Math.sin(w);
  f[0] = f[0] * c + lx * s; f[1] = f[1] * c + ly * s; f[2] = f[2] * c + lz * s; norm(f);
  // on ice the nose turns but the kart keeps going the way it was: the turned share of the speed becomes a slide
  if (held < 1) { const a = w * (1 - held), ca = Math.cos(a), sa = Math.sin(a), v0 = vf; vf = v0 * ca + vl * sa; vl = vl * ca - v0 * sa; }
  k.slide = k.ice > 0 ? Math.abs(vl) / tp : 0;
  const nlx = n[1] * f[2] - n[2] * f[1], nly = n[2] * f[0] - n[0] * f[2], nlz = n[0] * f[1] - n[1] * f[0];
  // b64 (owner 2026-12-13 11:25 "Downhill is fast"): on the floor, a tilt makes heading downhill faster and uphill slower,
  // as a share of the kart's own speed (no roll-back when stopped); SURF and the slingshot are worked out before it, unchanged
  if (G.hillOn) {
    const q = k.s <= WALL.sFloor && !race.shake.phase ? Math.max(-1, Math.min(1, gf / (G.gravity * HILL_SIN))) : 0;
    k.hm += (1 + (q > 0 ? G.hillDown : G.hillUp) * q - k.hm) * Math.min(1, G.hillRate * dt);
    vf *= k.hm;
  }
  // all speed together (sideways slides from a tilt included) stays under the cap
  const vt = Math.hypot(vf, vl), cap = capOf(k); if (vt > cap) { vf *= cap / vt; vl *= cap / vt; }
  k.vel[0] = f[0] * vf + nlx * vl; k.vel[1] = f[1] * vf + nly * vl; k.vel[2] = f[2] * vf + nlz * vl;
  k.p[0] += k.vel[0] * dt; k.p[1] += k.vel[1] * dt; k.p[2] += k.vel[2] * dt;
  stickToSurface(k);
  // on the glass: speed keeps you on (v^2/R + stick >= pull away from the glass)
  // no ride during a Globe Shake (its own moment; a ride would end early when the layout swaps)
  const onGlass = k.s > WALL.sFloor, sp2 = dot(k.vel, k.vel), sp = Math.sqrt(sp2);
  k.curReady = -1;
  // b62: a snow-current ride starts by itself when the kart drives through its blue ring (b74: the LEAP press, late press,
  // glass hop and dome loops it replaced are deleted)
  if (G.currentOn && race.phase === 'race' && sp >= G.curMin * tp) {
    const cs = race.route.currents;
    for (let c = 0; c < cs.length; c++) { const q = cs[c].pts; if (Math.hypot(k.p[0] - q[0], k.p[1] - q[1], k.p[2] - q[2]) < G.curEntryR * k.pk.ringR && ringOpenIn(race, c) <= 0 && !(G.gripSkipsRide && G.gripOn && k.gripIn)) k.curReady = c; }
    if (k.curReady >= 0 && !race.shake.phase) { startRide(race, k, tp, sp); return; }
  }
  // b64 (owner 2026-12-13 16:29 "how come there a off you pop?"): a Globe Shake's lift to the ceiling is not a fall, so
  // the player's 'fall' event (the Kid's "Off you pop" line and the fall sound) is not sent then; falls are still counted
  if (onGlass && race.phase === 'race') {
    const gAway = dot(g, k.n);
    if (sp2 / TC.globeR + (gripping ? G.gripStick : G.stick) * G.gravity < gAway) { k.air = true; k.airT = 0; k.falls++; k.wind = 0; k.flingT = 0; k.prevGrip = false; if (k.i === race.player && race.shake.phase !== 2) emit(race, 'fall', k.i, -1); return; }
  }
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
// snow-current ride (b53): along the ribbon at the pace of driving the route it cuts (a little quicker); steering moves
// across it (the edge is slower); snowflakes on it fill the surf meter
function startRide(race, k, tp, sp) {
  const c = race.route.currents[k.curReady];
  if (k.i === race.player) race.ringUsed[race.layout][k.curReady] = 1;
  k.hopCur = k.curReady; k.rideD = 0; k.rideO = 0; k.flakeMask = 0;
  k.hopT = (Math.max(G.curTMin, Math.min(G.curTMax, c.D / Math.max(sp, 0.5 * tp) * G.curPace))) / k.pk.rideMul;
  k.hopSp = Math.min(sp, capOf(k)); k.hopFrom = k.ri; k.hopI = c.k;
  move(race, k, 2, emit); k.hop = true; k.air = true; k.airT = 0; k.curReady = -1; k.rides++; k.wind = 0; k.prevGrip = false;
  if (k.i === race.player) emit(race, 'ride', k.i, -1);
}
function rideStep(race, k, dt) {
  const c = race.route.currents[k.hopCur], W = G.curHalfW, M = G.curSamples;
  k.airT += dt;
  k.rideO = Math.max(-W, Math.min(W, k.rideO + k.steer * G.curSteer * dt));
  const d0 = k.rideD; k.rideD = Math.min(c.P, k.rideD + c.P / k.hopT * (1 - G.curEdgeSlow * Math.abs(k.rideO) / W) * dt);
  for (let f = 0; f < c.fu.length; f++) { const at = c.fu[f] * c.P; if (d0 < at && k.rideD >= at && !(k.flakeMask & (1 << f)) && Math.abs(k.rideO - c.fo[f]) < G.curFlakeR) { k.flakeMask |= 1 << f; k.surf = Math.min(G.surfMax, k.surf + G.curFlakeSurf * k.pk.flakeMul * k.pk.fill); if (k.i === race.player) emit(race, 'flake', k.i, f); } }
  let q = 0; while (q < M - 1 && c.cum[q + 1] < k.rideD) q++;
  const t = Math.min(1, (k.rideD - c.cum[q]) / Math.max(1e-9, c.cum[q + 1] - c.cum[q])), P = c.pts, u = k.rideD / c.P;
  for (let a = 0; a < 3; a++) { k.f[a] = P[q * 3 + 3 + a] - P[q * 3 + a]; k.n[a] = c.n0[a] + (c.n1[a] - c.n0[a]) * u; }
  norm(k.f); let dn = dot(k.n, k.f); k.n[0] -= dn * k.f[0]; k.n[1] -= dn * k.f[1]; k.n[2] -= dn * k.f[2]; norm(k.n);
  const lx = k.n[1] * k.f[2] - k.n[2] * k.f[1], ly = k.n[2] * k.f[0] - k.n[0] * k.f[2], lz = k.n[0] * k.f[1] - k.n[1] * k.f[0];
  const ox = P[q * 3] + (P[q * 3 + 3] - P[q * 3]) * t + lx * k.rideO, oy = P[q * 3 + 1] + (P[q * 3 + 4] - P[q * 3 + 1]) * t + ly * k.rideO, oz = P[q * 3 + 2] + (P[q * 3 + 5] - P[q * 3 + 2]) * t + lz * k.rideO;
  k.vel[0] = (ox - k.p[0]) / dt; k.vel[1] = (oy - k.p[1]) / dt; k.vel[2] = (oz - k.p[2]) / dt; k.p[0] = ox; k.p[1] = oy; k.p[2] = oz;
  if (k.rideD >= c.P) land(race, k, c.k, k.hopSp);
}
// end of a ride: on the route point, facing along it, gates under the path count as passed
function land(race, k, idx, sp) {
  const rt = race.route, i3 = idx * 3;
  k.hop = false; k.air = false; k.warp = true; k.ri = idx; k.riG = idx;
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
  // b101: on the ceiling a gate counts as soon as the kart is past it, however wide (a missed one was made up at the drop, so
  // that kart jumped 1.5 gates up the order: lny)
  if (rt.ceiling && past > 0 && past < L / 2) { passGate(race, k); return; }
  if (race.phase === 'race' && !k.air && !race.shake.phase && past > 0 && past < L / 2 && past * rt.step >= G.gateMissPast) {
    k.putT = R.putBackTime; k.putMiss = true; k.slowT = 0; race.putBacks++; race.gateMisses++; if (k.i === race.player) emit(race, 'missGate', k.i, -1);
  }
}
function passGate(race, k) {
  const rt = race.route;
  k.lastGateT = race.t;
  if (race.phase === 'race') k.surf = Math.min(G.surfMax, k.surf + G.gateSurf * k.pk.fill);
  if (k.surfT > 0) k.surfT += k.pk.gateBoost, k.surf = Math.min(G.surfMax, k.surf + k.pk.gateBoost);
  if (k.gate === 0 && k.pk.lapFill) k.surf = Math.max(k.surf, G.surfMax * k.pk.lapFill);
  if (k.gate === 0) {
    k.lap++;
    if (k.lap >= R.laps) { k.finished = true; k.finishT = race.t; race.finishedN++; if (k.i === race.player) emit(race, k.place === 1 ? 'win' : 'lose', k.i, -1); }
    else if (k.i === race.player && k.lap === R.laps - 1) emit(race, 'lastLap', k.i, -1);
  }
  k.gate = (k.gate + 1) % rt.gates.length;
  if (race.phase === 'race' && race.shake.phase === 0 && race.shake.used < G.shakeMax && !race.kp.earn && race.rand() < G.shakeChance) startShake(race, k.i);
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
export function startShake(race, by) { race.shake.phase = 1; race.shake.t = G.shakeWarn; race.shake.by = by; race.shake.used++; shakeBegins(race); emit(race, 'shake', by, -1); }
function shakeStep(race, dt) {
  const sh = race.shake; if (!sh.phase) return;
  sh.t -= dt; if (G.shakeRide) { shakeRideStep(race); return; } if (sh.t > 0) return;
  if (sh.phase === 1) { sh.phase = 2; sh.t = G.shakeCeiling; }
  else {
    // back down: the route swaps layout; each kart's next gate keeps its share of the lap
    sh.phase = 0; shakeEnds(race); const from = race.route; race.layout = race.layout === 'A' ? 'B' : 'A'; race.route = race.routes[race.layout];
    for (let j = 0; j < race.karts.length; j++) { const k = race.karts[j]; k.gate = Math.min(race.route.gates.length - 1, Math.round(k.gate / from.gates.length * race.route.gates.length)); k.ri = race.route.gates[(k.gate - 1 + race.route.gates.length) % race.route.gates.length]; k.riG = k.ri; k.shakeFix = true; k.lastGateT = race.t; if (k.hop) { k.hopI = k.ri; k.hopFrom = k.ri; if (k.hopKind) land(race, k, k.ri, k.hopSp, 0); } }
  }
}
// b97: the ceiling ride (shake_ride.js). Phase 1 warning (karts with open sky leave the road in its last part), 2 up and the
// ceiling, 3 down onto the other layout
function takeOff(race, k) {
  const rt = race.routes[race.layout], up = rt.up, sp = Math.min(capOf(k), Math.max(0.5 * TC.vMax, Math.hypot(k.vel[0], k.vel[1], k.vel[2]))), fl = k.fl;
  // on a snow ride or waiting to be set down: from where it is; the ride ends here
  if (k.hop) { k.ri = (k.hopFrom + Math.round((k.hopI - k.hopFrom + rt.n) % rt.n * Math.min(1, k.rideD / rt.currents[k.hopCur].P))) % rt.n; k.hop = false; gatesTo(race, k, k.hopFrom, k.ri); }
  if (k.putT > 0) { k.putT = 0; const i3 = k.ri * 3; for (let a = 0; a < 3; a++) { k.p[a] = rt.pos[i3 + a]; k.f[a] = rt.tan[i3 + a]; k.n[a] = rt.nrm[i3 + a]; } k.warp = true; k.putMiss = false; }
  const lat = Math.max(-G.shakeLat, Math.min(G.shakeLat, latAt(rt, k.ri, k.p[0], k.p[1], k.p[2])));
  fl.i0 = k.ri; fl.sp = sp;
  setFlight(fl, 1, G.shakeUp, k.p, k.n, k.f, up, (k.ri + Math.round(R.vMaxRef * G.shakeUp / rt.step)) % rt.n, lat, k.s > WALL.sFloor || k.air, Math.max(1, race.routes[race.layout].sky.up[k.ri]));
  k.air = true; k.airT = 0; k.wind = 0; k.flingT = 0; k.prevGrip = false; k.slowT = 0;
}
function flightStep(race, k, dt) {
  const fl = k.fl; fl.t += dt; const u = Math.min(1, fl.t / fl.T); V3[0] = k.p[0]; V3[1] = k.p[1]; V3[2] = k.p[2];
  flightAt(fl, u, k.p, k.n, k.f); for (let a = 0; a < 3; a++) k.vel[a] = (k.p[a] - V3[a]) / dt;
  k.airT += dt; k.lastGateT = race.t; k.slowT = 0;
  const L = race.route.n; k.ri = (fl.i0 + Math.round(((fl.i1 - fl.i0 + L) % L) * u)) % L; k.riG = k.ri;
  if (u >= 1) { const m = fl.m; fl.m = 0; k.air = false; k.airT = 0; k.warp = true; stickToSurface(k); for (let a = 0; a < 3; a++) k.vel[a] = k.f[a] * fl.sp; gatesTo(race, k, fl.i0, fl.i1); if (k.i === race.player) emit(race, m === 1 ? 'ceiling' : 'touchdown', k.i, -1); }
}
// gates under a flown stretch count as passed
function gatesTo(race, k, from, to) {
  const rt = race.route, span = (to - from + rt.n) % rt.n;
  for (let c = 0; c < rt.gates.length && !k.finished; c++) { const f = (rt.gates[k.gate] - from + rt.n) % rt.n; if (f > 0 && f <= span) passGate(race, k); else break; }
}
function shakeRideStep(race) {
  const sh = race.shake, ks = race.karts, early = sh.phase === 1 && sh.t < G.shakeEarly, due = sh.phase === 1 && sh.t <= -G.shakeWait;
  if (early) for (let i = 0; i < ks.length; i++) { const k = ks[i]; if (!k.fl.m && (due || race.route.sky.up[k.ri] && !k.air && !k.hop && k.putT <= 0)) takeOff(race, k); }
  if (sh.t > 0) return;
  // the warning goes on (at most shakeWait) while a kart still waits for open sky
  if (sh.phase === 1) for (let i = 0; i < ks.length; i++) if (!ks[i].fl.m) return;
  if (sh.phase === 1) { sh.phase = 2; sh.t = G.shakeUp + G.shakeCeiling; race.route = race.routes[race.layout].up; }
  else if (sh.phase === 2) {
    // down: the other layout; the share of the lap stays exactly the same, so does the order
    sh.phase = 3; sh.t = G.shakeDown; const from = race.route; race.layout = race.layout === 'A' ? 'B' : 'A'; const rt = race.route = race.routes[race.layout];
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i], fl = k.fl, lat = Math.max(-G.shakeLat, Math.min(G.shakeLat, latAt(from, k.ri, k.p[0], k.p[1], k.p[2])));
      atShare(rt, lapShare(from, k.gate, k.ri), SH); k.gate = SH.gate; k.ri = SH.ri; k.riG = SH.ri; k.shakeFix = false; k.lastGateT = race.t; k.putT = 0; k.putMiss = false; k.hop = false;
      const sp = Math.min(capOf(k), Math.max(0.5 * TC.vMax, Math.hypot(k.vel[0], k.vel[1], k.vel[2]))), want = SH.ri + Math.round(R.vMaxRef * G.shakeDown / rt.step);
      // land at the nearest spot with open sky
      let to = want % rt.n; for (let d = 0; d < rt.n / 2; d++) { const a = (want + d) % rt.n; if (rt.sky.down[a]) { to = a; break; } const b = (want - d + rt.n) % rt.n; if (want - d > SH.ri && rt.sky.down[b]) { to = b; break; } }
      fl.i0 = SH.ri; fl.sp = sp; setFlight(fl, 2, G.shakeDown, k.p, k.n, k.f, rt, to, lat, rt.s[to] > WALL.sFloor, Math.max(1, rt.sky.down[to])); k.air = true; k.airT = 0; k.wind = 0; k.flingT = 0; k.prevGrip = false;
    }
  } else { sh.phase = 0; shakeEnds(race); }
}
function prog(race, k) {
  if (k.finished) return 1e6 - k.finishT;
  const rt = race.route, gi = rt.gates[k.gate], i3 = gi * 3;
  let d = Math.hypot(k.p[0] - rt.pos[i3], k.p[1] - rt.pos[i3 + 1], k.p[2] - rt.pos[i3 + 2]);
  // during a ride: along the route from the point between take-off and landing that matches the time flown
  // (gates under the flown part count as passed, as they will at landing)
  let gate = k.gate === 0 ? rt.gates.length : k.gate;
  // b97: in a Shake's flights progress runs along the route, not through the air
  if (k.fl.m) { let g = k.gate; const flown = (k.ri - k.fl.i0 + rt.n) % rt.n; for (let c = 0; c < rt.gates.length; c++) { const off = (rt.gates[g] - k.fl.i0 + rt.n) % rt.n; if (off > 0 && off <= flown) { gate++; g = (g + 1) % rt.gates.length; } else break; } return k.lap * 1000 + gate - Math.min(1, ((rt.gates[g] - k.ri + rt.n) % rt.n) * rt.step / (G.gateGap * 2)); }
  if (k.hop) {
    const flown = (k.hopI - k.hopFrom + rt.n) % rt.n * Math.min(1, k.airT / k.hopT); let g = k.gate;
    for (let c = 0; c < rt.gates.length; c++) { const off = (rt.gates[g] - k.hopFrom + rt.n) % rt.n; if (off > 0 && off <= flown) { gate++; g = (g + 1) % rt.gates.length; } else break; }
    d = (((rt.gates[g] - k.hopFrom + rt.n) % rt.n) - flown) * rt.step;
  }
  return k.lap * 1000 + gate - Math.min(1, d / (G.gateGap * 2));
}
// test hook (reports): race progress in gates
export function progOf(race, k) { return prog(race, k); }
function rank(race) {
  const o = race.order;
  for (let a = 1; a < o.length; a++) { const x = o[a], px = prog(race, race.karts[x]); let b = a - 1; while (b >= 0 && prog(race, race.karts[o[b]]) < px) { o[b + 1] = o[b]; b--; } o[b + 1] = x; }
  const pl = race.karts[race.player];
  for (let a = 0; a < o.length; a++) race.karts[o[a]].place = a + 1;
  // b87 (owner 2026-12-20 22:23 "want a real rubber band"): rivals ahead of the player ease off, rivals behind push,
  // by the gap in gates (smooth to full at rbFull gates); the player's own speed is never touched. b87b (owner 22:59 "give
  // player a fight and still keep the ai with intent to win and human reaction"): within rbDead gates of the player a rival
  // races at full top speed (no band in a fight); reaction times are never touched by the band
  if (G.rbOn && race.phase === 'race') {
    const pp = prog(race, pl);
    for (let a = 0; a < race.karts.length; a++) {
      const k = race.karts[a]; if (a === race.player || k.finished || pl.finished) { k.rb = 1; continue; }
      const gap = prog(race, k) - pp, x = Math.min(1, Math.max(0, Math.abs(gap) - G.rbDead) / (G.rbFull - G.rbDead)), sm = x * x * (3 - 2 * x);
      k.rb = gap > 0 ? 1 - G.rbAhead * sm - (1 - (G.rivalEase[race.def.id] ?? 1)) * Math.min(1, gap * 2) : 1 + G.rbBehind * sm;
    }
  }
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
  // the speed cap / removed by: the check waits for the landing, at most curTMax / proof: dome_sim_test village/A)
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
    if (k.isPlayer && playerInput && !playerInput.auto) { findRi(race, k); k.steer = playerInput.steer; k.go = playerInput.go; k.surfIn = playerInput.surf; k.gripIn = !!playerInput.grip; }
    else { findRi(race, k); drive(race, k); }
  }
  race.autoP = !playerInput || !!playerInput.auto;
  for (let j = 0; j < ks.length; j++) { kartPlay(race, ks[j], dt, emit); stepKart(race, ks[j], dt); }
  if (race.phys) race.phys.resolve(race, dt);
  if (race.fire) fireStep(race, dt, emit);
  if (race.fireworks) worksStep(race, dt, emit);
  if (race.ghosts) ghostsStep(race, dt, emit);
  if (race.puddles) puddlesStep(race, dt, emit);
  if (race.eggs) eggsStep(race, dt, emit);
  if (race.belts) { beltsStep(race, dt, emit); for (let j = 0; j < ks.length; j++) if (ks[j].trainFix) { ks[j].trainFix = false; if (!ks[j].air) stickToSurface(ks[j]); } }
  if (race.train) { trainStep(race, dt, emit); trainHit(race, dt, emit); for (let j = 0; j < ks.length; j++) if (ks[j].trainFix) { ks[j].trainFix = false; if (!ks[j].air) stickToSurface(ks[j]); } }
  for (let j = 0; j < ks.length; j++) { const k = ks[j]; gateCheck(race, k); stuckCheck(race, k, dt); }
  shakeStep(race, dt); rank(race);
  const by = earner(race); if (by !== -1) startShake(race, by);
  if (race.phase === 'race' && race.finishedN === ks.length) race.phase = 'done';
}
// FRAME-END
export { stickToSurface };
