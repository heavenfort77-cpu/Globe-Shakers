// b124: a race's physics gives back all the memory it took (69-154 KB a race stayed behind; the puddles check ran out after 480 races).
// Usage (from game/): node tests/phys_leak_test.mjs [--mutate]   --mutate keeps one Jolt value a race: the test must fail
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { ROLL } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const MUT = process.argv.includes('--mutate'), J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'].map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 }));
const free = () => J.JoltInterface.prototype.sGetFreeMemory();
let bad = 0;
for (const track of ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']) {
  const one = () => { const r = createDomeRace({ track, layout: 'A', seed: 1, roster: ROSTER }), set = ROLL.sets && ROLL.sets[track];
    r.phys = createDomePhysics(J, r, BOXES[track], set ? { cfg: ROLL, set } : undefined); for (let i = 0; i < 30; i++) stepDome(r, { auto: true }); r.phys.destroy(); if (MUT) new J.Vec3(0, 0, 0); };
  for (let i = 0; i < 10; i++) one();
  const a = free(); for (let i = 0; i < 100; i++) one(); const left = (a - free()) / 100;
  if (left > 8) bad++; console.log(`${left > 8 ? 'FAIL' : 'PASS'} ${track}: ${left.toFixed(1)} bytes left behind a race (100 races)`);
}
console.log(`physics memory: ${bad ? 'FAIL' : 'PASS'} (${8 - bad} of 8)`); process.exit(bad ? 1 : 0);
