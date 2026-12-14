// b58 boost report and gate (owner 2026-12-12: SURF fills too rarely; slingshot boost not felt).
// Full races with the fair player bot on every track: share of race time SURF can be used (meter over 0.1), SURF uses,
// and slingshots. Gates [team]: SURF usable >= 30% of the race on every track; slingshots >= 1 a race for rivals on
// average (b74: the loop landing gate is deleted with the loops).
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
  let tRace = 0, tAvail = 0, uses = 0, rivalFlings = 0, races = 0;
  for (let s = 1; s <= SEEDS; s++) {
    const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'fair' });
    race.phys = createDomePhysics(J, race, BOXES[track]); const p = race.karts[race.player]; races++;
    let wasT = 0;
    while (race.phase !== 'done' && race.t < 300) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race' || p.finished) continue;
      tRace += R.step; if (p.surf > 0.1) tAvail += R.step; if (p.surfT > 0 && wasT <= 0) uses++; wasT = p.surfT;
    }
    for (let i = 0; i < race.karts.length; i++) if (i !== race.player) rivalFlings += race.karts[i].flings;
    race.phys.destroy();
  }
  const share = tAvail / tRace, fl = rivalFlings / races / 7;
  console.log(`${track.padEnd(10)} SURF usable ${(100 * share).toFixed(0)}% of race, used ${(uses / races).toFixed(1)} a race; rival slingshots ${fl.toFixed(1)} a race each`);
  if (share < 0.3) fails.push(`${track}: SURF usable ${(100 * share).toFixed(0)}% (need 30%)`);
  if (fl < 1) fails.push(`${track}: rival slingshots ${fl.toFixed(1)} a race (need 1)`);
}
for (const f of fails) console.log('FAIL ' + f);
console.log(`boost gate: ${fails.length ? 'FAIL' : 'PASS'} (${fails.length} failing)`);
process.exit(fails.length ? 1 : 0);
