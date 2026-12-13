// b64 tilt knock report (owner 2026-12-13 15:14: the tilt should knock players and rivals, not drop them). Full bot races,
// all 8 karts, Jolt: per tilt, how far floor karts are pushed sideways while the globe tips (mm, median and p90 over kart
// tilts, karts not gripping), sideways speed as a share of top speed; falls off the glass that start during a tilt
// (not in a Globe Shake) per race. Compare KNOCK=0 (the old tilt) in the same session.
// Usage (from game/): [KNOCK=0] node tests/knock_report.mjs [tracks] [seeds]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { WALL } from '../track_geom.js';
import initJolt from 'jolt-physics/wasm';
if (process.env.KNOCK === '0') G.knockOn = false;
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,lny,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 3);
const pushes = [], vls = []; let shakes = 0, tiltFalls = 0, allFalls = 0, shakeFalls = 0, afterFalls = 0, lastTiltEnd = -9, races = 0, places = { pro: [] };
for (const track of TR) for (let s = 1; s <= SEEDS; s++) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'pro' });
  race.phys = createDomePhysics(J, race, BOXES[track]); races++;
  const side = new Float64Array(8), on = new Uint8Array(8), falls0 = race.karts.map((k) => k.falls);
  while (race.phase !== 'done' && race.t < 300) {
    const was = race.tilt.phase; stepDome(race, { auto: true }); if (race.phase !== 'race') continue;
    const tilting = race.tilt.phase === 'tilt' && !race.shake.phase;
    if (was === 'tilt' && race.tilt.phase !== 'tilt') lastTiltEnd = race.t;
    for (const k of race.karts) {
      const i = k.i;
      if (k.falls > falls0[i]) { const d = k.falls - falls0[i]; allFalls += d; if (race.shake.phase) shakeFalls += d; else if (tilting) tiltFalls += d; else if (race.t - lastTiltEnd < 3) afterFalls += d; falls0[i] = k.falls; }
      if (tilting && !k.air && !k.hop && k.s <= WALL.sFloor && !k.gripIn && !k.finished) {
        const n = k.n, f = k.f, lx = n[1] * f[2] - n[2] * f[1], ly = n[2] * f[0] - n[0] * f[2], lz = n[0] * f[1] - n[1] * f[0];
        const vl = k.vel[0] * lx + k.vel[1] * ly + k.vel[2] * lz; side[i] += Math.abs(vl) * R.step; on[i] = 1; vls.push(Math.abs(vl) / (R.vMaxRef * k.cl.top));
      } else if (on[i] && !tilting) { pushes.push(side[i] * 1000); side[i] = 0; on[i] = 0; }
    }
  }
  places.pro.push(race.karts[race.player].place); shakes += race.shake.used;
  race.phys.destroy();
}
const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length * p)] || 0; };
console.log(`knock ${G.knockOn ? 'on ' + G.knockSpeed + ' x top' : 'off'}: ${pushes.length} kart tilts; sideways push median ${q(pushes, 0.5).toFixed(1)} mm, p90 ${q(pushes, 0.9).toFixed(1)} mm (kart 4.6 mm wide); sideways speed median ${(100 * q(vls, 0.5)).toFixed(1)}% of top, p90 ${(100 * q(vls, 0.9)).toFixed(1)}%`);
console.log(`falls a race (all karts): while the globe tips ${(tiltFalls / races).toFixed(2)}, within 3 s after ${(afterFalls / races).toFixed(2)}, in Globe Shakes ${(shakeFalls / races).toFixed(1)}, other ${((allFalls - tiltFalls - afterFalls - shakeFalls) / races).toFixed(1)}; pro bot places ${places.pro.join(' ')}; Globe Shakes ${(shakes / races).toFixed(1)} a race`);
