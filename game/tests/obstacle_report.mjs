// b50 obstacle report (owner 2026-12-12: "whether props etc too much obstacles"): full races on every track, both
// layouts, rivals plus a novice and a pro player bot, Jolt with the approved prop colliders. Measures, per track:
//  - prop hits and kart bumps per kart per lap (hit episodes, dome_phys.js)
//  - pinch: share of the route where a prop stands within one kart width of the line
//  - view: share of race time the chase camera's line of sight to the player's kart, or to the next gate, passes
//    through a prop box (camera at its target spot, no smoothing); and how often the camera is inside or near a prop
// Usage (from game/): node tests/obstacle_report.mjs [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { mound } from '../track_geom.js';
import { RACE as R } from '../race_config.js';
import { TRACKS } from '../tracks.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const SEEDS = [3, 17], LIMIT = 300, ids = Object.keys(BOXES).filter((t) => !process.env.TRACKS || process.env.TRACKS.split(',').includes(t));

// prop boxes as 3D boxes (same placement as dome_phys.js)
function boxes3(track) { return (BOXES[track] || []).map(([cx, cz, hx, hz, h]) => { const b = mound(Math.hypot(cx, cz)); return [cx - hx, b - 0.002, cz - hz, cx + hx, b + h, cz + hz]; }); }
// does the segment a->b pass through a box (slab test)? a small margin keeps a grazing line from counting
function blocked(B, a, b) {
  for (const x of B) {
    let t0 = 0, t1 = 1, hit = true;
    for (let c = 0; c < 3; c++) {
      const d = b[c] - a[c], lo = x[c], hi = x[c + 3];
      if (Math.abs(d) < 1e-9) { if (a[c] < lo || a[c] > hi) { hit = false; break; } continue; }
      let u = (lo - a[c]) / d, v = (hi - a[c]) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { hit = false; break; }
    }
    if (hit && t1 - t0 > 0.02) return true;
  }
  return false;
}
function pinch(track, rt) {
  const B = BOXES[track] || [], lim = R.kartHalfW * 2; let n = 0;
  for (let i = 0; i < rt.n; i++) {
    const x = rt.pos[i * 3], y = rt.pos[i * 3 + 1], z = rt.pos[i * 3 + 2];
    for (const [cx, cz, hx, hz, h] of B) {
      const b = mound(Math.hypot(cx, cz)); if (y > b + h + 0.004) continue;
      const dx = Math.max(0, Math.abs(x - cx) - hx), dz = Math.max(0, Math.abs(z - cz) - hz);
      if (Math.hypot(dx, dz) < lim) { n++; break; }
    }
  }
  return n / rt.n;
}
const out = {};
for (const track of ids) {
  const B3 = boxes3(track), acc = { props: BOXES[track].length, pinchA: 0, pinchB: 0, races: 0, rivalPropPerLap: 0, rivalKartPerLap: 0, rivalMaxPropPerLap: 0, novicePropPerLap: 0, proPropPerLap: 0, kartHidden: 0, gateHidden: 0, camIn: 0, camNear: 0, samples: 0, noviceFinish: [] };
  for (const layout of ['A', 'B']) for (const seed of SEEDS) for (const skill of ['novice', 'pro']) {
    const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
    const race = createDomeRace({ track, layout, seed, roster, playerSkill: skill }); race.phys = createDomePhysics(J, race, BOXES[track]);
    if (!acc.races) { acc.pinchA = pinch(track, race.routes.A); acc.pinchB = pinch(track, race.routes.B); }
    const cam = [0, 0, 0], tgt = [0, 0, 0];
    while (race.phase !== 'done' && race.t < LIMIT) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race' || race.stepN % 6) continue;
      const p = race.karts[race.player]; if (p.finished || p.air) continue;
      for (let c = 0; c < 3; c++) { cam[c] = p.p[c] - p.f[c] * R.camBack + p.n[c] * R.camUp; tgt[c] = p.p[c] + p.n[c] * R.kartHalfH; }
      acc.samples++; if (blocked(B3, cam, tgt)) acc.kartHidden++;
      // the camera inside a prop box, or within 0.008 of one (the prop then fills much of the screen)
      { let inside = false, near = false; for (const x of B3) { const dx = Math.max(x[0] - cam[0], 0, cam[0] - x[3]), dy = Math.max(x[1] - cam[1], 0, cam[1] - x[4]), dz = Math.max(x[2] - cam[2], 0, cam[2] - x[5]), d = Math.hypot(dx, dy, dz); if (d === 0) inside = true; if (d < 0.008) near = true; } if (inside) acc.camIn++; if (near) acc.camNear++; }
      const rt = race.route, gi = rt.gates[p.gate] * 3; for (let c = 0; c < 3; c++) tgt[c] = rt.pos[gi + c] + rt.nrm[gi + c] * 0.002;
      if (blocked(B3, cam, tgt)) acc.gateHidden++;
    }
    const laps = (k) => Math.max(1, k.lap + (k.finished ? 0 : 0.5));
    const rv = race.karts.filter((k, i) => i !== race.player), p = race.karts[race.player];
    acc.rivalPropPerLap += rv.reduce((a, k) => a + k.propHits / laps(k), 0) / rv.length;
    acc.rivalKartPerLap += rv.reduce((a, k) => a + k.kartHits / laps(k), 0) / rv.length;
    acc.rivalMaxPropPerLap = Math.max(acc.rivalMaxPropPerLap, ...rv.map((k) => k.propHits / laps(k)));
    if (skill === 'novice') { acc.novicePropPerLap += p.propHits / laps(p); acc.noviceFinish.push(p.finished ? p.place : 'dnf'); } else acc.proPropPerLap += p.propHits / laps(p);
    acc.races++;
    race.phys.destroy();
  }
  const n = acc.races, half = n / 2, r2 = (v) => +v.toFixed(2);
  out[track] = { props: acc.props, pinchA: r2(acc.pinchA * 100), pinchB: r2(acc.pinchB * 100), rivalPropPerLap: r2(acc.rivalPropPerLap / n), rivalMaxPropPerLap: r2(acc.rivalMaxPropPerLap), rivalKartPerLap: r2(acc.rivalKartPerLap / n),
    novicePropPerLap: r2(acc.novicePropPerLap / half), proPropPerLap: r2(acc.proPropPerLap / half), kartHiddenPct: r2(acc.kartHidden / acc.samples * 100), gateHiddenPct: r2(acc.gateHidden / acc.samples * 100), camInsidePct: r2(acc.camIn / acc.samples * 100), camNearPct: r2(acc.camNear / acc.samples * 100), noviceFinish: acc.noviceFinish.join(' ') };
  console.log(track.padEnd(10), JSON.stringify(out[track]));
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
