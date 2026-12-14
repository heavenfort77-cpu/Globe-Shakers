// b59 "can a player learn every control?" (owner 2026-12-13). A learner bot drives the player kart by hand (no autopilot
// moves) and uses a control only when the screen cues it, after a reaction time, the way the first-race card says:
//   LEAP  : when "Loop ready" / "Ride ready" shows (phone: LEAP lights blue)            -> a loop or ride must start
//   b62 (LEAP off, rides automatic): RIDE: a blue ring comes into view ahead; after the reaction time the player steers
//   through it -> the ride must start by itself. A ride started on the line without aiming counts as a try that worked.
//   b64 (ring timer): the player also paces for the ring: a ring within SEE_D along the route ahead is read as it looked a
//   reaction time ago (shut, countdown glow, open); seen shut with no glow and under LIFT_T s away -> lift off the
//   throttle; glow or open -> full throttle. A try's window runs until 3 s plus one shut spell after it was aimed.
//   SURF  : when "Surf ready" shows (phone: SURF lights)                                 -> SURFING must start
//   GRIP  : when the Kid's mittens show (the globe is about to tip): hold until the GRIP fill shows 3 tenths, let go -> SLINGSHOT!
//           b64: hold until the GRIP button turns green (wound up, facing downhill), let go a reaction later; 3 s at most
// Reaction profiles: fast 0.25 s, comfortable 0.4 s, slow 0.6 s (assumptions, not humans). Per control: cues seen,
// successes, success rate, first success in the race (s), uses per race. Gate [team]: for the comfortable profile every
// control succeeds >= 80% of its tries and first works within the first 45 s of a race, on every track.
// Usage (from game/): node tests/learn_controls.mjs [tracks] [seeds] [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createDomeRace, stepDome, ringOpenIn } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G, DOWNHILL_VIEW as DV } from '../race_config.js';
import { WALL } from '../track_geom.js';
const HILL_SIN = Math.sin(G.tiltMax * Math.PI / 180);
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,easter,lny,valentine,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 2), OUT = process.argv[4];
const AUTO_RIDE = !G.loopOn && G.curAuto;
const PROFILES = { fast: 0.25, comfortable: 0.4, slow: 0.6 }, CONTROLS = AUTO_RIDE ? ['ride', 'surf', 'slingshot'] : ['loop', 'ride', 'surf', 'slingshot'];

// hand steering: the same look-ahead as the rivals' autopilot, on the route's centre line
// a player lines up on a blue ring (a snow current's start; rings sit on the route) once it is just ahead along the
// route (within AIM_STEPS route points) and within AIM_R; aiming at a ring further off drove the bot into the houses
const AIM_R = 0.05, AIM_COS = 0.5, AIM_STEPS = 40;
// b64: how far along the route ahead a ring's look is read (world units), and the arrival time under which a shut ring makes the player lift
const SEE_D = 0.15, LIFT_T = 1.2;
// b64: ring c's look at race time t, as the page draws it: 'open', 'glow' (countdown) or 'shut'
function ringLook(t, c) {
  if (!G.ringTimerOn) return 'open';
  const P = G.ringOpenT + G.ringShutT, u = (((t + c * G.ringStagger) % P) + P) % P;
  return u < G.ringOpenT ? 'open' : P - u <= G.ringTell ? 'glow' : 'shut';
}
function pace(race, k, react) {
  const rt = race.route, sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]);
  for (let c = 0; c < (rt.currents || []).length; c++) {
    const ahead = ((rt.currents[c].i - k.ri + rt.n) % rt.n) * rt.step;
    if (ahead > SEE_D) continue;
    if (ringLook(race.t - react, c) === 'shut' && ahead / Math.max(sp, 1e-4) < LIFT_T) return 0;
  }
  return 1;
}
// b62: ring seen (index, race time); the bot aims only a reaction time after it came into view
let ringSeen = -1, ringSeenT = 0, ringAimed = -1, REACT = 0;
function steer(race, k) {
  if (AUTO_RIDE) ringAimed = -1;
  const rt = race.route, sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), t3 = ((k.ri + Math.floor((G.aiLook + sp * G.aiLookSpeed) / rt.step)) % rt.n) * 3;
  let dx = rt.pos[t3] - k.p[0], dy = rt.pos[t3 + 1] - k.p[1], dz = rt.pos[t3 + 2] - k.p[2];
  for (const c of rt.currents || []) {
    const q = c.pts, ax = q[0] - k.p[0], ay = q[1] - k.p[1], az = q[2] - k.p[2], d = Math.hypot(ax, ay, az);
    if (d < AIM_R && d > 1e-4 && (c.i - k.ri + rt.n) % rt.n < AIM_STEPS && (ax * k.f[0] + ay * k.f[1] + az * k.f[2]) / d > AIM_COS) {
      const ci = rt.currents.indexOf(c);
      if (AUTO_RIDE && ringSeen !== ci) { ringSeen = ci; ringSeenT = race.t; }
      if (AUTO_RIDE && race.t - ringSeenT < REACT) break;
      if (AUTO_RIDE) ringAimed = ci;
      dx = ax; dy = ay; dz = az; break;
    }
  }
  const dn = dx * k.n[0] + dy * k.n[1] + dz * k.n[2]; dx -= dn * k.n[0]; dy -= dn * k.n[1]; dz -= dn * k.n[2];
  const lx = k.n[1] * k.f[2] - k.n[2] * k.f[1], ly = k.n[2] * k.f[0] - k.n[0] * k.f[2], lz = k.n[0] * k.f[1] - k.n[1] * k.f[0];
  return Math.max(-1, Math.min(1, Math.atan2(dx * lx + dy * ly + dz * lz, dx * k.f[0] + dy * k.f[1] + dz * k.f[2]) * 2.5));
}

function run(track, seed, rt) {
  const race = createDomeRace({ track, layout: 'A', seed, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })) });
  race.phys = createDomePhysics(J, race, BOXES[track]);
  const p = race.karts[race.player], inp = { auto: false, steer: 0, go: 1, leap: false, surf: false, grip: false };
  const st = Object.fromEntries(CONTROLS.map((c) => [c, { cues: 0, tries: 0, ok: 0, first: -1, shut: 0, grip: 0, shake: 0, openMiss: 0 }]));
  // b70: a BOOST prompt that came while GRIP was held: pressed once GRIP is let go if BOOST is still lit (the button stays lit)
  let surfAfterGrip = false;
  let leapCue = false, surfCue = false, pend = [], holdUntil = -1, gripFrom = -1, prevFl = 0, seenFill = -1;
  const step = R.step;
  while (race.phase !== 'done' && race.t < 300) {
    const t = race.t;
    // cues as the screen shows them (race.js: item text, blue dot, button lights)
    const lc = race.phase === 'race' && !p.hop && (p.loopReady || p.loopLate > 0 || p.curReady >= 0 || p.curLate > 0), sc = race.phase === 'race' && !p.hop && p.surf > 0.1 && p.surfT <= 0;
    // b70: with rides automatic (LEAP off since b62) there is no LEAP prompt; a ring marked ready during a Globe Shake (the
    // Shake blocks the ride) was read here as a LEAP prompt and counted an extra ride try with no ride
    if (lc && !leapCue && !AUTO_RIDE) { const kind = p.curReady >= 0 || p.curLate > 0 ? 'ride' : 'loop'; st[kind].cues++; pend.push({ at: t + rt, what: 'leap', kind }); }
    if (sc && !surfCue) { st.surf.cues++; pend.push({ at: t + rt, what: 'surf' }); }
    leapCue = lc; surfCue = sc;
    if (surfAfterGrip && !sc) surfAfterGrip = false;
    else if (surfAfterGrip && holdUntil < 0) { surfAfterGrip = false; st.surf.cues++; pend.push({ at: t + rt, what: 'surf' }); }
    for (let e = 0; e < race.evN; e++) if (race.events[e].type === 'tilt') { /* tilt starts; mittens came handLead before */ }
    if (race.tilt.phase === 'hand' && gripFrom < 0 && holdUntil < 0 && !p.hop && race.phase === 'race') { st.slingshot.cues++; gripFrom = t + rt; }
    // act
    inp.leap = false; inp.surf = false;
    for (let i = pend.length - 1; i >= 0; i--) {
      const a = pend[i]; if (t < a.at) continue; pend.splice(i, 1);
      // a player winding a slingshot does not press LEAP or SURF until he lets go (the cue is not counted as a try)
      if (holdUntil > 0) { if (a.what === 'leap') st[a.kind].cues--; else { st.surf.cues--; surfAfterGrip = true; } continue; }
      if (a.what === 'leap') { st[a.kind].tries++; inp.leap = true; a.done = t; a.watch = true; watchLeap = { kind: a.kind, until: t + 0.15 }; }
      else { st.surf.tries++; inp.surf = true; watchSurf = t + 0.15; }
    }
    // GRIP: hold from the mittens (+ reaction); the fill (wind / windMax, tenths) is watched: let go a reaction time after
    // it shows 3 tenths, or after 3 s
    if (gripFrom >= 0 && t >= gripFrom) { holdUntil = t + 3; gripFrom = -1; st.slingshot.tries++; watchSling = t + 3.5; seenFill = -1; }
    // b64: the screen now says let go when the GRIP button turns green (wound up and facing downhill, race.js facingDown):
    // the learner lets go a reaction after green; with hill speed off (old game) after 3 tenths of fill as before
    const green = p.wind >= G.windMin && !race.shake.phase && p.s <= WALL.sFloor && (race.g[0] * p.f[0] + race.g[1] * p.f[1] + race.g[2] * p.f[2]) / (G.gravity * HILL_SIN) >= DV.letGoFace;
    if (holdUntil > 0 && seenFill < 0 && (G.hillOn ? green : Math.round(p.wind / G.windMax * 10) >= 3)) { seenFill = t; holdUntil = Math.min(holdUntil, t + rt); }
    if (inp.grip) relW = p.wind;
    inp.grip = holdUntil > 0 && t < holdUntil; if (holdUntil > 0 && t >= holdUntil) holdUntil = -1;
    inp.steer = p.hop ? 0 : steer(race, p);
    inp.go = p.hop ? 1 : pace(race, p, rt);
    // b62: a ring first aimed at is one ride try; it works if the ride starts before the ring is 3 s behind
    if (AUTO_RIDE && ringAimed >= 0 && !watchRide && (ringAimed !== lastAim || t > lastEnd + 4)) { st.ride.cues++; st.ride.tries++; watchRide = { c: ringAimed, until: t + 3 + (G.ringTimerOn ? G.ringShutT : 0) }; lastAim = ringAimed; }
    const wasHop = p.hop, wasSurf = p.surfT > 0;
    stepDome(race, inp);
    if (AUTO_RIDE && !wasHop && p.hop && p.hopKind === 2) {
      if (!(watchRide && watchRide.c === p.hopCur)) { st.ride.cues++; st.ride.tries++; if (watchRide) { st.ride.lost = (st.ride.lost || 0) + 1; if (process.env.RDIAG && rt === 0.4) console.log('ride lost', track, seed, race.t.toFixed(1), 'watching ring', watchRide.c, 'rode ring', p.hopCur); } }
      st.ride.ok++; if (st.ride.first < 0) st.ride.first = race.t; watchRide = null; lastAim = p.hopCur; lastEnd = race.t;
    }
    // b64: a Globe Shake swaps the layout, so the ring may be gone: that try ends with no ride
    if (watchRide && !race.route.currents[watchRide.c]) { st.ride.tries--; st.ride.shake++; watchRide = null; ringAimed = -1; lastEnd = race.t; }
    if (watchRide) { const q = race.route.currents[watchRide.c].pts, d = Math.hypot(q[0] - p.p[0], q[1] - p.p[1], q[2] - p.p[2]); if (watchRide.dmin === undefined || d < watchRide.dmin) { watchRide.dmin = d; watchRide.look = ringLook(race.t, watchRide.c); watchRide.grip = !!p.gripIn; watchRide.shake = race.shake.phase; watchRide.open = ringOpenIn(race, watchRide.c) <= 0; watchRide.sp = Math.hypot(...p.vel) / (R.vMaxRef * p.cl.top); } }
    // b64: a try ends at its timeout or once the kart has passed its ring (came within 0.02, now beyond 0.03) with no ride;
    // the same ring starts a new try only 4 s later (one try per pass; pacing made the aim flicker and count extra tries)
    if (watchRide && (race.t > watchRide.until || (watchRide.dmin < 0.02 && Math.hypot(race.route.currents[watchRide.c].pts[0] - p.p[0], race.route.currents[watchRide.c].pts[1] - p.p[1], race.route.currents[watchRide.c].pts[2] - p.p[2]) > 0.03))) {
      if (process.env.RDIAG && rt === 0.4) console.log('ride miss', track, seed, race.t.toFixed(1), 'ring', watchRide.c, watchRide.grip ? 'GRIP held' : watchRide.shake ? 'Globe Shake' : !watchRide.open ? 'ring ' + watchRide.look : 'OPEN RING MISS', 'nearest', watchRide.dmin.toFixed(4));
      // b70: why no ride, from the kart's state where it came nearest the ring. GRIP held (owner b64: "wind up or ride, your
      // choice"), a Globe Shake, or a ring not open (the ring timer, owner b64: misses accepted) are not failures of the ride
      // control; they are counted and printed apart. A miss at an open ring with neither GRIP nor a Shake is a failure.
      if (watchRide.grip) { st.ride.tries--; st.ride.grip++; } else if (watchRide.shake) { st.ride.tries--; st.ride.shake++; }
      else if (!watchRide.open) { st.ride.tries--; st.ride.shut++; } else st.ride.openMiss++;
     
      watchRide = null; ringAimed = -1; lastEnd = race.t;
    }
    if (watchLeap && !wasHop && p.hop) { const c = p.hopKind === 2 ? 'ride' : 'loop'; st[c].ok++; if (st[c].first < 0) st[c].first = race.t; watchLeap = null; }
    if (watchLeap && race.t > watchLeap.until) watchLeap = null;
    if (watchSurf > 0 && !wasSurf && p.surfT > 0) { st.surf.ok++; if (st.surf.first < 0) st.surf.first = race.t; watchSurf = -1; }
    if (watchSurf > 0 && race.t > watchSurf) watchSurf = -1;
    if (p.flings > prevFl) { if (watchSling > 0 && race.t <= watchSling) { st.slingshot.ok++; if (st.slingshot.first < 0) st.slingshot.first = race.t; watchSling = -1; } prevFl = p.flings; }
    if (watchSling > 0 && race.t > watchSling) { watchSling = -1; if (DIAG) DIAG.push({ track, wind: +relW.toFixed(3), tilt: +Math.hypot(race.tilt.x, race.tilt.z).toFixed(1), fx: +Math.hypot(race.tilt.fx, race.tilt.fz).toFixed(1), hop: p.hop, air: p.air, glass: p.n[1] < 0.9, phase: race.tilt.phase }); }
  }
  // b70: a try still open when the race ends never reached its ring: not a try
  if (watchRide) st.ride.tries--;
  if (process.env.RDIAG && rt === 0.4 && st.ride.tries !== st.ride.ok + st.ride.openMiss) console.log('ride books', track, seed, JSON.stringify(st.ride));
  race.phys.destroy();
  return { track, seed, finished: p.finished, place: p.place, time: +race.t.toFixed(1), st };
}
let watchLeap = null, watchSurf = -1, watchSling = -1, relW = 0, watchRide = null, lastAim = -1, lastEnd = -9; const DIAG = process.env.DIAG ? [] : null;

const res = {}, fails = [];
for (const [prof, rt] of Object.entries(PROFILES)) {
  const runs = []; for (const t of TR) for (let s = 1; s <= SEEDS; s++) { watchLeap = null; watchSurf = -1; watchSling = -1; watchRide = null; lastAim = -1; lastEnd = -9; ringSeen = -1; ringAimed = -1; REACT = rt; runs.push(run(t, s * 7919, rt)); }
  res[prof] = runs;
  console.log(`\n${prof} (reaction ${rt} s): ${runs.filter((r) => r.finished).length} of ${runs.length} finished, mean place ${(runs.reduce((a, r) => a + r.place, 0) / runs.length).toFixed(1)}`);
  console.log('control     cues/race  tries  works   rate  first works (median s)  never in a race');
  for (const c of CONTROLS) {
    const tot = runs.reduce((a, r) => ({ cues: a.cues + r.st[c].cues, tries: a.tries + r.st[c].tries, ok: a.ok + r.st[c].ok }), { cues: 0, tries: 0, ok: 0 });
    const firsts = runs.map((r) => r.st[c].first).filter((x) => x >= 0).sort((a, b) => a - b), never = runs.filter((r) => r.st[c].ok === 0).length;
    const rate = tot.tries ? tot.ok / tot.tries : 0, med = firsts.length ? firsts[Math.floor(firsts.length / 2)] : -1;
    console.log(`${c.padEnd(11)} ${(tot.cues / runs.length).toFixed(1).padStart(9)} ${String(tot.tries).padStart(6)} ${String(tot.ok).padStart(6)} ${(100 * rate).toFixed(0).padStart(5)}% ${med.toFixed(1).padStart(23)} ${String(never).padStart(16)}`);
    if (c === 'ride') { const sk = runs.reduce((a, r) => ({ shut: a.shut + r.st.ride.shut, grip: a.grip + r.st.ride.grip, shake: a.shake + r.st.ride.shake, om: a.om + r.st.ride.openMiss }), { shut: 0, grip: 0, shake: 0, om: 0 });
      console.log(`            rides not started, not counted as tries: ring shut ${sk.shut}, GRIP held ${sk.grip}, Globe Shake ${sk.shake}; missed at an open ring ${sk.om}`);
      if (prof === 'comfortable' && sk.om) fails.push(`ride: ${sk.om} passes through an open ring with no GRIP and no Shake did not ride (need 0)`); }
    if (prof === 'comfortable') {
      if (rate < 0.8) fails.push(`${c}: works on ${(100 * rate).toFixed(0)}% of tries at a 0.4 s reaction (need 80%)`);
      for (const t of TR) { const rr = runs.filter((r) => r.track === t), f = rr.map((r) => r.st[c].first); if (f.some((x) => x < 0 || x > 45)) fails.push(`${c} on ${t}: first works at ${f.map((x) => x < 0 ? 'never' : x.toFixed(0) + ' s').join(', ')} (need within 45 s)`); }
    }
  }
}
if (OUT) writeFileSync(OUT, JSON.stringify(res, null, 1));
if (DIAG) { console.log('slingshot misses', DIAG.length); for (const d of DIAG.slice(0, 14)) console.log(JSON.stringify(d)); }
console.log('');
for (const f of fails) console.log('FAIL ' + f);
console.log(`learn controls gate: ${fails.length ? 'FAIL' : 'PASS'} (${fails.length} failing)`);
process.exit(fails.length ? 1 : 0);
