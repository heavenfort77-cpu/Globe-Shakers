// b53 moves gate: the dome loop, the snow-current ride, grip and the slingshot (owner 2026-12-12). Logic only, no Jolt
// (the moves are scripted or happen on the glass, away from props). Each check names its kind; --mutate runs the gate
// against three deliberately broken settings and fails unless every one is caught.
// Usage (from game/): node tests/moves_test.mjs [--mutate]
import { createDomeRace, stepDome, stickToSurface } from '../dome_sim.js';
import { surfaceAt, meridianTo, WALL, S_TOP } from '../track_geom.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from '../tracks.js';

const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const roster = () => ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
const SF = {}, M4 = [0, 0, 0, 0], top = (k) => TC.vMax * k.cl.top;
const keep = { ...G };

function gate() {
  const res = []; const ok = (c, msg) => res.push([!!c, msg]);
  // 1. currents: placed on the sample track, inside the glass, above the surface, the span within limits
  let counts = [];
  for (const t of TRACKS) for (const lay of ['A', 'B']) {
    const race = createDomeRace({ track: t.id, layout: lay, seed: 1, roster: roster() }), rt = race.route;
    counts.push(`${t.id}/${lay} ${rt.currents.length}`);
    for (const c of rt.currents) {
      let bad = 0;
      for (let q = 3; q < G.curSamples - 2; q++) { const a = q * 3; surfaceAt(c.pts[a], c.pts[a + 1], c.pts[a + 2], SF); if (SF.dist < 0.004 || Math.hypot(c.pts[a], c.pts[a + 1] - TC.domeLift, c.pts[a + 2]) > TC.globeR - 0.01) bad++; }
      ok(bad === 0 && c.D >= G.curDMin - rt.step && c.D <= G.curDMax + rt.step, `current ${t.id}/${lay}@${c.i}: inside the glass, above the surface, span ${c.D.toFixed(3)} (bad samples ${bad})`);
    }
    if (t.id === 'village') ok(rt.currents.length >= 1, `village/${lay} has a snow current (${rt.currents.length})`);
  }
  // 2 and 3. a pro-bot race on village, layout A: force a loop and a ride as soon as each is ready
  {
    const race = createDomeRace({ track: 'village', layout: 'A', seed: 3, roster: roster() }), p = race.karts[race.player];
    let loop = null, ride = null, loops = [], rides = [];
    while (race.phase !== 'done' && race.t < 200 && (loops.length < 2 || rides.length < 2)) {
      if (!p.hop && (p.loopReady || p.curReady >= 0)) p.leapForce = true;
      const was = p.hop;
      stepDome(race, { auto: true });
      if (!was && p.hop) {
        if (p.hopKind === 1) loop = { t: race.t, from: p.hopFrom, to: p.hopI, minNy: 1, maxY: -1, top: top(p), T: p.hopT, place0: p.place, placeMax: p.place };
        if (p.hopKind === 2) ride = { t: race.t, to: race.route.currents[p.hopCur].k, below: 0, flakes: 0, T: p.hopT };
      }
      if (p.hop && loop && p.hopKind === 1) { loop.minNy = Math.min(loop.minNy, p.n[1]); loop.maxY = Math.max(loop.maxY, p.p[1]); loop.placeMax = Math.max(loop.placeMax, p.place); }
      if (p.hop && ride && p.hopKind === 2) { surfaceAt(p.p[0], p.p[1], p.p[2], SF); if (SF.dist < -1e-4) ride.below++; ride.flakes = p.flakeMask; }
      if (was && !p.hop) {
        const rt = race.route, i3 = p.ri * 3, off = Math.hypot(p.p[0] - rt.pos[i3], p.p[1] - rt.pos[i3 + 1], p.p[2] - rt.pos[i3 + 2]), air = race.t - (loop || ride).t;
        if (loop) { loops.push({ ...loop, air, off, gain: ((p.ri - loop.from + rt.n) % rt.n) * rt.step, sp: Math.hypot(...p.vel) / loop.top, at: p.ri === loop.to }); loop = null; }
        else if (ride) { rides.push({ ...ride, air, off, at: p.ri === ride.to }); ride = null; }
      }
    }
    ok(loops.length >= 2, `village: the pro bot looped (${loops.length})`);
    for (const l of loops) {
      ok(l.minNy < -0.7, `loop t=${l.t.toFixed(1)}: upside down on the ceiling (lowest normal y ${l.minNy.toFixed(2)}, want under -0.7)`);
      ok(l.maxY > TC.domeLift + TC.globeR * 0.85, `loop t=${l.t.toFixed(1)}: reaches the ceiling (top y ${l.maxY.toFixed(3)})`);
      ok(l.at && l.off < 1e-4 && l.gain > 0 && l.gain <= G.loopDMax + 0.01, `loop t=${l.t.toFixed(1)}: lands on its spot ${l.gain.toFixed(3)} ahead (off ${l.off.toFixed(5)})`);
      ok(l.air <= G.loopTMax + 2 * R.step, `loop t=${l.t.toFixed(1)}: ${l.air.toFixed(2)} s long (max ${G.loopTMax})`);
      // the place shown keeps counting the route flown (b53 stills: 2nd showed 8th on the ceiling)
      ok(l.placeMax - l.place0 <= 2, `loop t=${l.t.toFixed(1)}: place holds during the loop (${l.place0} to worst ${l.placeMax})`);
      ok(Math.abs(l.sp - R.boostCap) < 0.02, `loop t=${l.t.toFixed(1)}: leaves at the boost cap (${l.sp.toFixed(2)}x top)`);
    }
    ok(rides.length >= 2, `village: the pro bot rode a snow current (${rides.length})`);
    for (const r of rides) {
      ok(r.below === 0, `ride t=${r.t.toFixed(1)}: stays above the surface (${r.below} steps below)`);
      ok(r.at && r.off < 1e-4, `ride t=${r.t.toFixed(1)}: lands at the ribbon's end (off ${r.off.toFixed(5)})`);
      ok(r.air <= G.curTMax / (1 - G.curEdgeSlow) + 2 * R.step, `ride t=${r.t.toFixed(1)}: ${r.air.toFixed(2)} s long`);
      ok(r.flakes > 0, `ride t=${r.t.toFixed(1)}: the pro bot caught a snowflake (mask ${r.flakes})`);
    }
  }
  // 4 to 6. one kart placed on the glass or floor, no tilt, rivals parked out of the way
  function place(s, th, spShare, grip, secs, sideShare = 0) {
    const race = createDomeRace({ track: 'village', layout: 'A', seed: 1, roster: roster() }), p = race.karts[race.player];
    race.t = 0.05; race.phase = 'race'; race.tilt.t = 99;
    for (const k of race.karts) if (k !== p) { k.finished = true; k.putT = 1e9; }
    meridianTo(s, M4); p.p[0] = M4[0] * Math.cos(th); p.p[1] = M4[1]; p.p[2] = M4[0] * Math.sin(th);
    p.f[0] = -Math.sin(th); p.f[1] = 0; p.f[2] = Math.cos(th); stickToSurface(p);
    const lx = p.n[1] * p.f[2] - p.n[2] * p.f[1], ly = p.n[2] * p.f[0] - p.n[0] * p.f[2], lz = p.n[0] * p.f[1] - p.n[1] * p.f[0];
    for (let a = 0; a < 3; a++) p.vel[a] = p.f[a] * spShare * top(p) + [lx, ly, lz][a] * sideShare * top(p);
    const out = { falls: 0, wind: 0, side0: sideShare * top(p), side: 0, jump: 0, flings: 0 };
    const steps = Math.round(secs / R.step);
    for (let i = 0; i < steps; i++) stepDome(race, { steer: 0, go: 1, grip, leap: false, surf: false });
    out.falls = p.falls; out.wind = p.wind;
    const qx = p.n[1] * p.f[2] - p.n[2] * p.f[1], qy = p.n[2] * p.f[0] - p.n[0] * p.f[2], qz = p.n[0] * p.f[1] - p.n[1] * p.f[0];
    out.side = Math.abs(p.vel[0] * qx + p.vel[1] * qy + p.vel[2] * qz);
    if (grip && !p.air) { const v0 = Math.hypot(...p.vel); stepDome(race, { steer: 0, go: 1, grip: false }); out.jump = (Math.hypot(...p.vel) - v0) / top(p); out.flings = p.flings; }
    return out;
  }
  // near the ceiling (where the pull off the glass is nearly full gravity, more than the toy-magic stick alone)
  const sHigh = S_TOP - 0.06;
  const held = place(sHigh, 0.3, 0.3, true, 1.5), loose = place(sHigh, 0.3, 0.3, false, 1.5);
  ok(held.falls === 0 && loose.falls > 0, `grip: a slow kart high on the glass stays on while gripping (falls ${held.falls}) and drops without (falls ${loose.falls})`);
  // the slingshot on the steep wall, where the pull along the glass is strong (near the ceiling it is mostly away from it)
  const wall = place(WALL.sFillet + TC.globeR * 1.2, 0.3, 0.3, true, 1.5);
  ok(wall.wind >= 0.9 * G.windMax, `slingshot: gripping on the wall winds the tyres (${wall.wind.toFixed(2)} of ${G.windMax})`);
  ok(wall.jump >= 0.8 * G.windMax && wall.flings === 1, `slingshot: letting go flings the kart forward (+${wall.jump.toFixed(2)}x top, flings ${wall.flings})`);
  const sideG = place(0.1, 1.0, 0.5, true, 0.3, 0.5), sideF = place(0.1, 1.0, 0.5, false, 0.3, 0.5);
  ok(sideG.side < 0.05 * sideG.side0 && sideF.side > 0.08 * sideF.side0, `grip: sideways slide dies within 0.3 s while gripping (${(sideG.side / sideG.side0).toFixed(3)} left) and not without (${(sideF.side / sideF.side0).toFixed(3)})`);
  const flat = place(0.1, 1.0, 0.5, true, 1.0);
  ok(flat.wind === 0 && flat.flings === 0, `slingshot: no pull on a level floor, no wind (${flat.wind.toFixed(3)}), no fling`);
  return { res, counts };
}

const MUT = { pole: { loopPole: 0.6 }, stick: { gripStick: G.stick }, wind: { windMax: 0.0001 } };
if (process.argv.includes('--mutate')) {
  let caught = 0;
  for (const [name, set] of Object.entries(MUT)) {
    Object.assign(G, set); const { res } = gate(); Object.assign(G, keep);
    const f = res.filter((r) => !r[0]).length; console.log(`mutation ${name}: ${f ? 'caught' : 'NOT caught'} (${f} checks fail)`); if (f) caught++;
  }
  console.log(`moves mutation: ${caught === Object.keys(MUT).length ? 'PASS' : 'FAIL'} (${caught} of ${Object.keys(MUT).length} caught)`);
} else {
  const { res, counts } = gate(), fails = res.filter((r) => !r[0]);
  for (const r of fails) console.log('FAIL ' + r[1]);
  console.log('currents per layout: ' + counts.join(', '));
  console.log(`moves gate: ${fails.length ? 'FAIL' : 'PASS'} (${res.length - fails.length} of ${res.length})`);
}
