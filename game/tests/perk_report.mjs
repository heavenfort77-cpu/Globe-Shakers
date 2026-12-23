// b93 perk report (owner: "one perk per rider and per vehicle"): is any rider or vehicle clearly ahead? Every globe, 8 rider and
// vehicle pairings turned round, 8 grid orders; all karts drive as the same bot, no rubber band. Mean place per rider and per
// vehicle with perks on and off (4.5 = level). Each perk alone too: how much the place of its owner moves (with minus without).
// Usage (from game/): node tests/perk_report.mjs [N=2] [--gate]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { DOME as G, PERKS, RACE_DRIVERS, RACE_VEHICLES } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const N = Number(process.argv[2]) || 2, D = Object.keys(RACE_DRIVERS), V = Object.keys(RACE_VEHICLES), res = {}; G.rbOn = false; for (const d of D) G.rivalReact[d] = 0.35;
for (const perks of [true, false]) {
  const a = res[perks] = {}; for (const x of [...D, ...V]) a[x] = [0, 0, 0];
  let n = 0; for (const track of Object.keys(BOXES)) for (let o = 0; o < 8; o++) for (let r = 0; r < N; r++) {
    const g = (o * 3 + r * 5 + n) % 8; n++;
    const roster = D.map((_, i) => { const j = (i * (r % 2 ? 3 : 5) + g) % 8; return { driver: D[j], vehicle: V[(j + o) % 8], player: i === 7 }; });
    const race = createDomeRace({ track, layout: 'A', seed: 900 + n, roster, perks, playerSkill: 'rival' }); race.phys = createDomePhysics(J, race, BOXES[track]);
    while (race.finishedN < 8 && race.t < 300) stepDome(race, { auto: true });
    for (const k of race.karts) for (const x of [k.driver, k.vehicle]) { a[x][0]++; a[x][1] += k.place; a[x][2] += k.place * k.place; }
    race.phys.destroy();
  }
}
let worst = 0; const show = (list, name) => { console.log(name); for (const x of list) { const m = res.true[x][1] / res.true[x][0], m0 = res.false[x][1] / res.false[x][0], se = Math.sqrt((res.true[x][2] / res.true[x][0] - m * m) / res.true[x][0]); worst = Math.max(worst, Math.abs(m - 4.5)); console.log(`  ${x.padEnd(9)} place ${m.toFixed(2)} (perks off ${m0.toFixed(2)}, perk moves it ${(m - m0 >= 0 ? '+' : '') + (m - m0).toFixed(2)}; noise ${se.toFixed(2)})`); } };
show(D, 'riders'); show(V, 'vehicles');
console.log(`furthest from level: ${worst.toFixed(2)} places, ${res.true.santa[0]} races each`);
if (process.argv.includes('--gate')) { const ok = worst <= 1.0; console.log(`perk gate: ${ok ? 'PASS' : 'FAIL'} (no rider or vehicle more than 1.0 place from level)`); process.exit(ok ? 0 : 1); }
