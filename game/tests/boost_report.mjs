// b58 boost report and gate (owner 2026-12-12: SURF fills too rarely; slingshot and loop landing boost not felt).
// Full races with the fair player bot on every track: share of race time SURF can be used (meter over 0.1), SURF uses,
// slingshots, loops and how long each loop landing keeps more than top speed. Gates [team]: SURF usable >= 30% of the
// race on every track; slingshots >= 1 a race for rivals on average; a loop landing keeps over 1.2x top for >= 0.6 s.
// Usage (from game/): node tests/boost_report.mjs [tracks] [seeds]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,easter,lny,valentine,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 2);
const fails = [];
for (const track of TR) {
  let tRace = 0, tAvail = 0, uses = 0, rivalFlings = 0, races = 0; const keeps = [];
  for (let s = 1; s <= SEEDS; s++) {
    const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'fair' });
    race.phys = createDomePhysics(J, race, BOXES[track]); const p = race.karts[race.player]; races++;
    let wasT = 0, land = -1, wasHop = false;
    while (race.phase !== 'done' && race.t < 300) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race' || p.finished) continue;
      tRace += R.step; if (p.surf > 0.1) tAvail += R.step; if (p.surfT > 0 && wasT <= 0) uses++; wasT = p.surfT;
      const sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]) / (R.vMaxRef * p.cl.top);
      if (wasHop && !p.hop && p.loops && land < 0) land = race.t;
      if (land >= 0 && (sp <= 1.2 || p.hop)) { keeps.push(race.t - land); land = -1; }
      wasHop = p.hop && p.hopKind === 1;
    }
    for (let i = 0; i < race.karts.length; i++) if (i !== race.player) rivalFlings += race.karts[i].flings;
    race.phys.destroy();
  }
  const share = tAvail / tRace, fl = rivalFlings / races / 7, keep = keeps.length ? keeps.sort((a, b) => a - b)[Math.floor(keeps.length / 2)] : -1;
  console.log(`${track.padEnd(10)} SURF usable ${(100 * share).toFixed(0)}% of race, used ${(uses / races).toFixed(1)} a race; rival slingshots ${fl.toFixed(1)} a race each; loop landings ${keeps.length}, over 1.2x top for ${keep.toFixed(2)} s (median)`);
  if (share < 0.3) fails.push(`${track}: SURF usable ${(100 * share).toFixed(0)}% (need 30%)`);
  if (fl < 1) fails.push(`${track}: rival slingshots ${fl.toFixed(1)} a race (need 1)`);
  // b62: loops off: the landing gate does not apply (said in the report, not silently passed); loops on and none flown fails
  if (G.loopOn && !keeps.length) fails.push(`${track}: no loop landing to measure`);
  if (keeps.length && keep < 0.6) fails.push(`${track}: loop landing over 1.2x for ${keep.toFixed(2)} s (need 0.6)`);
}
for (const f of fails) console.log('FAIL ' + f);
if (!G.loopOn) console.log('loop landing gate: not applicable (b62: loops off); slingshot vs SURF is checked in moves_test');
console.log(`boost gate: ${fails.length ? 'FAIL' : 'PASS'} (${fails.length} failing)`);
process.exit(fails.length ? 1 : 0);
