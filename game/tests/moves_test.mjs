// b53 moves gate: the snow-current ride, grip and the slingshot (owner 2026-12-12; b74: dome loops deleted). Logic only, no Jolt
// (the moves are scripted or happen on the glass, away from props). Each check names its kind; --mutate runs the gate
// against three deliberately broken settings and fails unless every one is caught.
// Usage (from game/): node tests/moves_test.mjs [--mutate]
import { createDomeRace, stepDome, stickToSurface, ringOpenIn } from '../dome_sim.js';
import { surfaceAt, meridianTo, WALL, S_TOP } from '../track_geom.js';
import { RACE as R, DOME as G, ROAD_SNOW } from '../race_config.js';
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
  // 2. pro-bot races on village, layout A: rides start by themselves in an open ring
  {
    // b68: rivals halfway (owner 2026-12-14) changed the seed-3 race to one where the autopilot reaches both rings while they
    // are shut (ring timer, by design) every lap. Checked instead: every pass through an OPEN ring starts a ride by itself
    // (openMiss must be 0), and the two rides for the checks below come from seed 3 on
    let ride = null, rides = [], race = null, p = null, seedsRun = 0, openPass = 0, openMiss = 0;
    for (let seed = 3; seed <= 12 && rides.length < 2; seed++) {
    seedsRun++; ride = null; let near = null;
    race = createDomeRace({ track: 'village', layout: 'A', seed, roster: roster() }); p = race.karts[race.player];
    // b62: no press at all, the rides must start by themselves
    while (race.phase !== 'done' && race.t < 200 && rides.length < 2) {
      const was = p.hop;
      stepDome(race, { auto: true });
      if (!was && p.hop) { if (!near) openPass++; near = null; }
      else if (race.phase === 'race' && !p.hop && !p.air && !race.shake.phase && Math.hypot(...p.vel) >= G.curMin * TC.vMax * p.cl.top) {
        const cs = race.route.currents;
        for (let c = 0; c < cs.length; c++) { const q = cs[c].pts; if (Math.hypot(p.p[0] - q[0], p.p[1] - q[1], p.p[2] - q[2]) < G.curEntryR * 0.5 && ringOpenIn(race, c) < -0.1 && !near) { near = { c, t: race.t }; openPass++; } }
      }
      if (near && race.t - near.t > 0.5) { if (!p.hop) openMiss++; near = null; }
      if (!was && p.hop) ride = { t: race.t, to: race.route.currents[p.hopCur].k, below: 0, flakes: 0, T: p.hopT };
      if (p.hop && ride) { surfaceAt(p.p[0], p.p[1], p.p[2], SF); if (SF.dist < -1e-4) ride.below++; ride.flakes = p.flakeMask; }
      if (was && !p.hop) {
        const rt = race.route, i3 = p.ri * 3, off = Math.hypot(p.p[0] - rt.pos[i3], p.p[1] - rt.pos[i3 + 1], p.p[2] - rt.pos[i3 + 2]), air = race.t - ride.t;
        if (ride) { rides.push({ ...ride, air, off, at: p.ri === ride.to }); ride = null; }
      }
    }
    }
    ok(rides.length >= 2, `village: the pro bot rode a snow current with no press (${rides.length} in ${seedsRun} races)`);
    ok(openPass >= 2 && openMiss === 0, `village: every pass through an open ring rode it with no press (${openPass} passes, ${openMiss} missed)`);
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
    for (let i = 0; i < steps; i++) stepDome(race, { steer: 0, go: 1, grip, surf: false });
    out.falls = p.falls; out.wind = p.wind;
    const qx = p.n[1] * p.f[2] - p.n[2] * p.f[1], qy = p.n[2] * p.f[0] - p.n[0] * p.f[2], qz = p.n[0] * p.f[1] - p.n[1] * p.f[0];
    out.side = Math.abs(p.vel[0] * qx + p.vel[1] * qy + p.vel[2] * qz);
    if (grip && !p.air) { const v0 = Math.hypot(...p.vel); stepDome(race, { steer: 0, go: 1, grip: false }); out.jump = (Math.hypot(...p.vel) - v0) / top(p); out.flings = p.flings; }
    return out;
  }
  // b117: these karts stand high on the glass, off every road: the moves are measured without the off-road slow-down
  const far = ROAD_SNOW.far.on; ROAD_SNOW.far.on = false;
  // near the ceiling (where the pull off the glass is nearly full gravity, more than the toy-magic stick alone)
  const sHigh = S_TOP - 0.06;
  const held = place(sHigh, 0.3, 0.3, true, 1.5), loose = place(sHigh, 0.3, 0.3, false, 1.5);
  ok(held.falls === 0 && loose.falls > 0, `grip: a slow kart high on the glass stays on while gripping (falls ${held.falls}) and drops without (falls ${loose.falls})`);
  // the slingshot on the steep wall, where the pull along the glass is strong (near the ceiling it is mostly away from it)
  const wall = place(WALL.sFillet + TC.globeR * 1.2, 0.3, 0.3, true, 1.5);
  ok(wall.wind >= 0.9 * G.windMax, `slingshot: gripping on the wall winds the tyres (${wall.wind.toFixed(2)} of ${G.windMax})`);
  ok(wall.jump >= 0.8 * G.windMax && wall.flings === 1, `slingshot: letting go flings the kart forward (+${wall.jump.toFixed(2)}x top, flings ${wall.flings})`);
  ROAD_SNOW.far.on = far;
  const sideG = place(0.1, 1.0, 0.5, true, 0.3, 0.5), sideF = place(0.1, 1.0, 0.5, false, 0.3, 0.5);
  ok(sideG.side < 0.05 * sideG.side0 && sideF.side > 0.08 * sideF.side0, `grip: sideways slide dies within 0.3 s while gripping (${(sideG.side / sideG.side0).toFixed(3)} left) and not without (${(sideF.side / sideF.side0).toFixed(3)})`);
  const flat = place(0.1, 1.0, 0.5, true, 1.0);
  ok(flat.wind === 0 && flat.flings === 0, `slingshot: no pull on a level floor, no wind (${flat.wind.toFixed(3)}), no fling`);
  // 7. b62 (owner 2026-12-13: "slingshot should be fastest and longer"): a full slingshot against a full SURF on a level
  // floor, no gravity help: the slingshot must be faster at its peak and last longer above top speed
  function boost(kind) {
    const race = createDomeRace({ track: 'village', layout: 'A', seed: 1, roster: roster() }), p = race.karts[race.player];
    race.t = 0.05; race.phase = 'race'; race.tilt.t = 99;
    for (const k of race.karts) if (k !== p) { k.finished = true; k.putT = 1e9; }
    // from s 0.12 on one side straight across the floor through its centre (no ring there: currents off for this run)
    meridianTo(0.12, M4); p.p[0] = M4[0] * Math.cos(1.0); p.p[1] = M4[1]; p.p[2] = M4[0] * Math.sin(1.0);
    p.f[0] = -Math.cos(1.0); p.f[1] = 0; p.f[2] = -Math.sin(1.0); stickToSurface(p);
    for (let a = 0; a < 3; a++) p.vel[a] = p.f[a] * top(p);
    if (kind === 'sling') { p.wind = G.windMax; p.prevGrip = true; p.gripIn = true; } else p.surf = G.surfMax;
    let peak = 0, over = 0, boosted = 0, air = 0; const cur = G.currentOn, sn = ROAD_SNOW.on; G.currentOn = false;
    // b93: no deep snow on this straight (it crosses the b86 banks, which slow a kart on purpose: 0.65x at 0.7 s)
    ROAD_SNOW.on = false; for (const k of race.karts) { k.snow = 1; k.snowH = 0; }
    for (let i = 0; i < Math.round(3 / R.step); i++) {
      stepDome(race, { steer: 0, go: 1, grip: false, surf: kind === 'surf' && i < 3 });
      const v = Math.hypot(...p.vel) / top(p); peak = Math.max(peak, v); if (v > 1.05) over += R.step; if (v > G.carry + 0.01) boosted += R.step; if (p.air) air++;
    }
    G.currentOn = cur; ROAD_SNOW.on = sn;
    return { peak, over, boosted, air };
  }
  const bs = boost('sling'), bu = boost('surf');
  ok(bs.air === 0 && bu.air === 0, `b62 boost runs stay on the floor (air steps ${bs.air}, ${bu.air})`);
  ok(Math.abs(bs.peak - G.slingTop) < 0.02 && bs.over >= G.slingHold, `b62 slingshot: a full wind reaches ${bs.peak.toFixed(2)}x top (want ${G.slingTop}) and stays over 1.05x for ${bs.over.toFixed(2)} s (want ${G.slingHold}+)`);
  ok(bu.peak <= G.surfCap + 0.01 && bu.over > 0.5, `b62 SURF: peaks at ${bu.peak.toFixed(2)}x top (cap ${G.surfCap}), over 1.05x for ${bu.over.toFixed(2)} s`);
  // longer = time above what a kart carries without a boost (G.carry); after either boost the speed drops back to it
  console.log(`boost: sling ${bs.peak.toFixed(2)}x ${bs.boosted.toFixed(2)} s, surf ${bu.peak.toFixed(2)}x ${bu.boosted.toFixed(2)} s`);
  ok(bs.peak > bu.peak + 0.1 && bs.boosted > bu.boosted + 0.3, `b62: the slingshot is faster (${bs.peak.toFixed(2)} vs ${bu.peak.toFixed(2)}x) and longer (${bs.boosted.toFixed(2)} vs ${bu.boosted.toFixed(2)} s over ${G.carry}x) than SURF`);
  return { res, counts };
}

// b62: a short slingshot hold must fail "faster and longer"
const MUT = { hold: { slingHold: 0.3 }, stick: { gripStick: G.stick }, wind: { windMax: 0.0001 } };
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
