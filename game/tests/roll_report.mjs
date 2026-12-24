// b89 rolling-things report (node, Jolt, no browser): how often the rolling set reaches the player, per globe, over several
// seeds. Same rules as roll_test part 1 (first 60 s of race, ball within 30 mm of the player = near; within radius + 3.5 mm
// of any kart = touch), sampled every sim step instead of every drawn frame. Player santa/sleigh on autopilot, roster and
// layout as the page builds them (createDomeRace with the seed only).
// Usage (from game/): node tests/roll_report.mjs [globes] [seeds]   e.g. node tests/roll_report.mjs workshop,easter 1,3,5,7,9
// --gate: seeds 21-50, every globe; FAIL when a globe's mean near or touch share is under half of b84's mean over the same
// 30 seeds (b84 1b0e6b9 = the build the owner approved the rolling sets on). Cause (suite-b86final roll_workshop/easter/
// halloween): roll_test judged one seed (5); a single race ranges 0-20% at every build (b84 30 seeds: min 0% on every
// globe), so an owner change that reshuffles seed 5 flipped it. Exit 1 on any FAIL. --mutate: releaseShare 2 (nothing is
// let go): every reach line must fail.
// Env for comparing options in one session: GAP=s (releaseGap for every set), SHARE=x (releaseShare), DOT=x (releaseDot).
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { ROLL, RACE as R } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const GATE = process.argv.includes('--gate'), MUT = process.argv.includes('--mutate'), ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const GLOBES = ARGS[0] && !GATE ? ARGS[0].split(',') : Object.keys(ROLL.sets);
const SEEDS = ARGS[1] && !GATE ? ARGS[1].split(',').map(Number) : GATE ? Array.from({ length: 30 }, (_, i) => 21 + i) : [1, 3, 5, 7, 9, 11, 13, 17];
// b84 means over seeds 21-50 (near %, touch %), measured 2026-12-21 with this file on 1b0e6b9; the bar is half of each
// village: b117 lets go of far fewer on purpose (owner 2026-12-24 19:48 "the lane is not wide to have so much obstacle"): its means on 0526f98
const B84 = { village: [3.5, 1.1], easter: [1.1, 0.6], workshop: [9.9, 4.1], halloween: [3.0, 0.9] };
let fails = 0, lines = 0;
const env = (k) => (process.env[k] !== undefined ? Number(process.env[k]) : undefined);
const over = MUT ? { releaseShare: 2 } : {}; if (env('GAP') !== undefined) over.releaseGap = env('GAP'); if (env('SHARE') !== undefined) over.releaseShare = env('SHARE'); if (env('DOT') !== undefined) over.releaseDot = env('DOT');
// the page's home vehicles (race.js HOME)
const HOME = { santa: 'sleigh', elf: 'tincar', frost: 'skate', time: 'rocket', lion: 'dragon', cupid: 'choco', bunny: 'egg', jack: 'cauldron' };
const RAD = ROLL.radius, T_END = 60;
function roster() { const out = []; for (const d of Object.keys(HOME)) if (d !== 'santa') out.push({ driver: d, vehicle: HOME[d] }); out.push({ driver: 'santa', vehicle: 'sleigh', player: true }); return out; }
for (const track of GLOBES) {
  const rows = [];
  for (const seed of SEEDS) {
    const race = createDomeRace({ track, seed, roster: roster() });
    race.phys = createDomePhysics(J, race, BOXES[track], { cfg: ROLL, set: { ...ROLL.sets[track], ...over } });
    let f = 0, near = 0, touch = 0; const LA = { A: [0, 0], B: [0, 0] };
    while (race.phase !== 'done' && race.t < T_END + 30) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race' || race.t >= T_END) { if (race.t >= T_END && race.phase === 'race') break; continue; }
      const ro = race.roll, me = race.karts[race.player]; f++; let n = false, t = false;
      for (let i = 0; i < ro.n; i++) { if (!ro.on[i]) continue;
        if (Math.hypot(ro.x[i] - me.p[0], ro.z[i] - me.p[2]) < 0.03) n = true;
        for (const k of race.karts) if (Math.hypot(ro.x[i] - k.p[0], ro.z[i] - k.p[2]) < RAD + 0.0035) t = true; }
      if (n) near++; if (t) touch++; LA[race.layout][0]++; if (n) LA[race.layout][1]++;
    }
    const ro = race.roll; rows.push({ seed, layout: race.layout, near: 100 * near / Math.max(1, f), touch: 100 * touch / Math.max(1, f), rel: ro.released, src: ro.src.length, LA });
    race.phys.destroy();
  }
  const mean = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length, min = (k) => Math.min(...rows.map((r) => r[k]));
  console.log(`${track}: near mean ${mean('near').toFixed(1)}% min ${min('near').toFixed(1)}%, touch mean ${mean('touch').toFixed(1)}% min ${min('touch').toFixed(1)}%, released mean ${mean('rel').toFixed(1)}, sources ${rows[0].src}`);
  const sA = rows.reduce((a, r) => [a[0] + r.LA.A[0], a[1] + r.LA.A[1]], [0, 0]), sB = rows.reduce((a, r) => [a[0] + r.LA.B[0], a[1] + r.LA.B[1]], [0, 0]);
  console.log(`  by layout: A ${(100 * sA[0] / (sA[0] + sB[0])).toFixed(0)}% of race, near ${(100 * sA[1] / Math.max(1, sA[0])).toFixed(1)}%; B near ${(100 * sB[1] / Math.max(1, sB[0])).toFixed(1)}%`);
  console.log('  ' + rows.map((r) => `s${r.seed}${r.layout} ${r.near.toFixed(1)}/${r.touch.toFixed(1)}`).join('  '));
  if (GATE && B84[track]) for (const [k, j] of [['near', 0], ['touch', 1]]) { const bar = B84[track][j] / 2, ok = mean(k) >= bar; lines++; if (!ok) fails++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${track}: mean ${k} share ${mean(k).toFixed(2)}% >= ${bar.toFixed(2)}% (half of the base's ${B84[track][j]}%)`); }
}
if (GATE && MUT) { console.log(`roll reach mutation: ${fails === lines ? 'PASS' : 'FAIL'} (${fails} of ${lines} lines fail with nothing let go)`); process.exit(fails === lines ? 0 : 1); }
if (GATE) { console.log(`roll reach: ${fails ? 'FAIL' : 'PASS'} (${lines - fails} of ${lines})`); process.exit(fails ? 1 : 0); }
void R;
